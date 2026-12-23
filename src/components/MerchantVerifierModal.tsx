import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, ShieldAlert, Store, X } from 'lucide-react';
import { sfx } from '../lib/audioFx';
import { fetchAllVouchersMerchant, verifyAndRedeemVoucherMerchant } from '../lib/firestoreService';
import type { Language, Voucher } from '../types';

interface MerchantVerifierModalProps {
  lang: Language;
  verifierUid: string;
  isAdmin: boolean;
  onClose: () => void;
}

export function MerchantVerifierModal({
  lang,
  verifierUid,
  isAdmin,
  onClose,
}: MerchantVerifierModalProps) {
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [history, setHistory] = useState<Voucher[]>([]);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  const loadHistory = async () => {
    try {
      const list = await fetchAllVouchersMerchant();
      setHistory(list);
    } catch {
      // ignore list errors for restricted roles
    }
  };

  useEffect(() => {
    void loadHistory();
    return () => {
      stopCamera();
    };
  }, []);

  const extractVoucherCode = (raw: string): string | null => {
    const upper = raw.trim().toUpperCase();
    const match = upper.match(/LG-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    return match ? match[0] : null;
  };

  const startCameraScan = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        lang === 'ur'
          ? 'Is browser mein camera scanner available nahi. Manual code type karein.'
          : 'Camera unavailable in this browser. Enter voucher code manually.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height);
            if (decoded?.data) {
              const found = extractVoucherCode(decoded.data);
              if (found) {
                sfx.verify();
                setCode(found);
                setResult({
                  ok: true,
                  text: `QR scanned: ${found}. Press Verify & Redeem to lock voucher.`,
                });
                stopCamera();
                return;
              }
            }
          }
        }
        rafRef.current = window.requestAnimationFrame(scanFrame);
      };

      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().then(() => {
            rafRef.current = window.requestAnimationFrame(scanFrame);
          });
        }
      }, 60);
    } catch {
      stopCamera();
      setCameraError(
        lang === 'ur'
          ? 'Camera permission allow nahi hui. Phone browser mein HTTPS site par camera allow karein.'
          : 'Camera permission denied. Allow camera access or type code manually.',
      );
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const { voucher } = await verifyAndRedeemVoucherMerchant({
        code,
        verifierUid,
        pin: isAdmin ? undefined : pin,
        isAdmin,
      });
      sfx.verify();
      setResult({
        ok: true,
        text: `VERIFIED & LOCKED: ${voucher.itemTitle} (${voucher.code}) · Payable Rs. ${voucher.settlementPkr}`,
      });
      setCode('');
      await loadHistory();
    } catch (err) {
      sfx.alert();
      setResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const redeemedTotal = history
    .filter((v) => v.status === 'redeemed')
    .reduce((sum, v) => sum + v.settlementPkr, 0);

  return (
    <div className="fixed inset-0 z-[1050] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#122126] border border-white/12 rounded-3xl shadow-2xl">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between sticky top-0 bg-[#122126] z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#F4F1EA]">
                {lang === 'ur' ? 'Dukandar QR Verifier' : 'Merchant QR Verifier'}
              </h2>
              <p className="text-[11px] text-[#94A8AD]">
                Single-use terminal lock · Settlement Rs. {redeemedTotal.toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close verifier"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#94A8AD]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Mobile QR Camera Scanner */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#D6E0E3]">
                {lang === 'ur' ? 'Mobile Camera QR Scan' : 'Camera QR Scanner'}
              </span>
              <button
                type="button"
                onClick={() => (scanning ? stopCamera() : void startCameraScan())}
                className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  scanning
                    ? 'bg-red-500/20 text-red-200 border border-red-400/30'
                    : 'bg-[#F0B429] text-[#0B1518] hover:bg-[#F5C54E]'
                }`}
              >
                {scanning ? (
                  <>
                    <CameraOff className="w-3.5 h-3.5" />
                    Stop Camera
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    {lang === 'ur' ? 'QR Scan Karein' : 'Scan Player QR'}
                  </>
                )}
              </button>
            </div>

            {scanning && (
              <div className="relative rounded-2xl overflow-hidden bg-black border border-[#F0B429]/50 aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 rounded-2xl border-2 border-[#F0B429] shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
                </div>
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            {cameraError && (
              <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200">
                {cameraError}
              </div>
            )}
          </div>

          <form onSubmit={handleVerify} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-[#94A8AD]">
                {lang === 'ur' ? 'Player Voucher Code' : 'Player Voucher Code'}
              </label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="LG-8492-A7KQ"
                maxLength={12}
                className="w-full h-12 px-4 rounded-xl bg-[#0B1518] border border-white/12 font-mono text-lg font-bold tracking-widest text-[#F0B429] uppercase"
              />
            </div>

            {!isAdmin && (
              <div className="space-y-1">
                <label className="text-xs text-[#94A8AD]">Shopkeeper Secret PIN</label>
                <input
                  required
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter your PIN"
                  className="w-full h-11 px-4 rounded-xl bg-[#0B1518] border border-white/12 font-mono text-sm text-[#F4F1EA]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1518] font-bold text-sm"
            >
              {busy ? 'Verifying...' : lang === 'ur' ? 'Code Verify & Lock Karein' : 'Verify & Redeem Code'}
            </button>
          </form>

          {result && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                result.ok
                  ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
                  : 'bg-red-500/12 border-red-400/30 text-red-200'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{result.text}</span>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[#94A8AD]">
              {lang === 'ur' ? 'Haaliya Vouchers & Settlements' : 'Recent Vouchers'}
            </h4>
            <div className="divide-y divide-white/8 rounded-xl bg-[#0B1518] border border-white/8 max-h-44 overflow-y-auto text-xs">
              {history.length === 0 ? (
                <div className="p-4 text-[#94A8AD] text-center">No vouchers issued yet.</div>
              ) : (
                history.map((v) => (
                  <div key={v.id} className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#F4F1EA]">{v.code}</div>
                      <div className="text-[#94A8AD] truncate">{v.itemTitle}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={v.status === 'redeemed' ? 'text-emerald-400 font-semibold' : 'text-[#F0B429]'}>
                        {v.status}
                      </div>
                      <div className="font-mono text-[#94A8AD]">Rs. {v.settlementPkr}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
