import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Plus,
  ShieldAlert,
  Sparkles,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  createTreasureBoxAdmin,
  deleteTreasureBoxAdmin,
  fetchAllMerchantsAdmin,
  fetchAllPayoutsAdmin,
  fetchAllSecurityAlertsAdmin,
  fetchAllTreasureBoxesAdmin,
  resolveSecurityAlertAdmin,
  seedCityBoxesAdmin,
  updatePayoutStatusAdmin,
  upsertMerchantAdmin,
} from '../lib/firestoreService';
import type {
  AdminSubTab,
  BoxTier,
  CityPreset,
  Language,
  MerchantRecord,
  PayoutRequest,
  RoundType,
  SecurityAlert,
  TreasureBox,
} from '../types';
import { ChestImage } from './ChestImage';

interface AdminPanelModalProps {
  lang: Language;
  adminUid: string;
  city: CityPreset;
  pendingDropCoord: { lat: number; lng: number } | null;
  adDurationSeconds: number;
  onChangeAdDuration: (secs: number) => void;
  onClearDropCoord: () => void;
  onStartMapDropMode: () => void;
  onBoxesMutated: () => Promise<void>;
  onClose: () => void;
}

export function AdminPanelModal({
  lang,
  adminUid,
  city,
  pendingDropCoord,
  adDurationSeconds,
  onChangeAdDuration,
  onClearDropCoord,
  onStartMapDropMode,
  onBoxesMutated,
  onClose,
}: AdminPanelModalProps) {
  const [tab, setTab] = useState<AdminSubTab>('boxes');
  const [boxes, setBoxes] = useState<TreasureBox[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [merchants, setMerchants] = useState<MerchantRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Box form
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('Partner treasure box dropped from Admin Panel.');
  const [tier, setTier] = useState<BoxTier>('vip');
  const [roundType, setRoundType] = useState<RoundType>('riddle');
  const [coinReward, setCoinReward] = useState(200);
  const [sponsorName, setSponsorName] = useState('Partner Cafe');
  const [voucherBonus, setVoucherBonus] = useState('Free Chai Voucher');
  const [lat, setLat] = useState(pendingDropCoord?.lat ?? city.lat);
  const [lng, setLng] = useState(pendingDropCoord?.lng ?? city.lng);

  // Merchant form
  const [merchantUid, setMerchantUid] = useState('');
  const [shopName, setShopName] = useState('');
  const [merchantPin, setMerchantPin] = useState('');

  useEffect(() => {
    if (pendingDropCoord) {
      setLat(pendingDropCoord.lat);
      setLng(pendingDropCoord.lng);
      setTab('boxes');
    }
  }, [pendingDropCoord]);

  const loadAll = async () => {
    try {
      const [b, p, a, m] = await Promise.all([
        fetchAllTreasureBoxesAdmin(),
        fetchAllPayoutsAdmin(),
        fetchAllSecurityAlertsAdmin(),
        fetchAllMerchantsAdmin(),
      ]);
      setBoxes(b);
      setPayouts(p);
      setAlerts(a);
      setMerchants(m);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to load admin records.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSeed = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await seedCityBoxesAdmin(city, adminUid);
      await loadAll();
      await onBoxesMutated();
      setStatusMsg(`Seeded 6 starter treasure boxes in ${city.name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Seeding failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await createTreasureBoxAdmin({
        adminUid,
        title,
        description: desc,
        city: city.name,
        tier,
        roundType,
        lat,
        lng,
        coinReward,
        sponsorName,
        voucherBonus,
        unlockStage: 1,
      });
      setTitle('');
      onClearDropCoord();
      await loadAll();
      await onBoxesMutated();
      setStatusMsg('Treasure box dropped onto live map.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not create box.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBox = async (boxId: string) => {
    setBusy(true);
    try {
      await deleteTreasureBoxAdmin(boxId);
      setBoxes((prev) => prev.filter((b) => b.id !== boxId));
      await onBoxesMutated();
    } finally {
      setBusy(false);
    }
  };

  const handlePayoutUpdate = async (reqId: string, status: 'sent' | 'rejected') => {
    await updatePayoutStatusAdmin(reqId, status);
    setPayouts((prev) => prev.map((p) => (p.id === reqId ? { ...p, status } : p)));
  };

  const handleResolveAlert = async (alertId: string) => {
    await resolveSecurityAlertAdmin(alertId);
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: 'resolved' } : a)));
  };

  const handleAddMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchantUid.trim() || !shopName.trim() || merchantPin.length < 4) return;
    setBusy(true);
    try {
      const m = await upsertMerchantAdmin({
        uid: merchantUid.trim(),
        shopName: shopName.trim(),
        pin: merchantPin.trim(),
      });
      setMerchants((prev) => [m, ...prev.filter((x) => x.uid !== m.uid)]);
      setMerchantUid('');
      setShopName('');
      setMerchantPin('');
      setStatusMsg(`Merchant ${m.shopName} authorized with SHA-512 hashed PIN.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not authorize merchant.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1050] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#122126] border border-white/12 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F4F1EA]">
              {lang === 'ur' ? 'LootoGali Admin Control Panel' : 'Admin Control Panel'}
            </h2>
            <p className="text-xs text-[#94A8AD]">
              {city.name} · {boxes.length} boxes · {payouts.filter((p) => p.status === 'pending').length} pending payouts · {alerts.filter((a) => a.status === 'open').length} open alerts
            </p>
          </div>
          <button
            type="button"
            aria-label="Close admin panel"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#94A8AD]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-white/8 overflow-x-auto">
          {([
            ['boxes', 'Boxes', MapPin],
            ['payouts', 'Payouts', Wallet],
            ['alerts', 'Security Alerts', ShieldAlert],
            ['merchants', 'Merchants', Store],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === key
                  ? 'border-[#F0B429] text-[#F0B429]'
                  : 'border-transparent text-[#94A8AD] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {statusMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {tab === 'boxes' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSeed()}
                    className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1518] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Seed 6 Starter Boxes ({city.name})
                  </button>
                  <button
                    type="button"
                    onClick={onStartMapDropMode}
                    className="h-10 px-4 rounded-xl bg-[#1A333B] hover:bg-[#23434E] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#F0B429]" />
                    Pick Location on Map
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#94A8AD]">
                  <span>Post-Win Ad:</span>
                  <select
                    aria-label="Post-win ad duration"
                    value={adDurationSeconds}
                    onChange={(e) => onChangeAdDuration(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-lg bg-[#0B1518] border border-white/12 text-xs font-mono text-[#F0B429]"
                  >
                    <option value={10}>10s</option>
                    <option value={15}>15s</option>
                    <option value={20}>20s</option>
                    <option value={30}>30s</option>
                  </select>
                </div>
              </div>

              <form onSubmit={handleCreateBox} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#0B1518] border border-white/8">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Box Title (e.g. Cafe Corner VIP)"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                />
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as BoxTier)}
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                >
                  <option value="bronze">Bronze Box</option>
                  <option value="golden">Golden Box</option>
                  <option value="vip">Sponsor VIP Box</option>
                </select>
                <select
                  value={roundType}
                  onChange={(e) => setRoundType(e.target.value as RoundType)}
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                >
                  <option value="warmup">Round 1 (Warmup)</option>
                  <option value="riddle">Round 2 (Riddle)</option>
                  <option value="boss">Round 3 (Mega Boss)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={coinReward}
                  onChange={(e) => setCoinReward(Number(e.target.value))}
                  placeholder="Coins"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs font-mono text-[#F4F1EA]"
                />
                <input
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="Sponsor / Shop Name"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                />
                <input
                  value={voucherBonus}
                  onChange={(e) => setVoucherBonus(e.target.value)}
                  placeholder="Bonus Voucher (optional)"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                />
                <input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                  placeholder="Latitude"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs font-mono text-[#F4F1EA]"
                />
                <input
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(Number(e.target.value))}
                  placeholder="Longitude"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs font-mono text-[#F4F1EA]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-lg bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Treasure Box
                </button>
              </form>

              <div className="divide-y divide-white/8 rounded-2xl border border-white/8 bg-[#0B1518] max-h-64 overflow-y-auto">
                {boxes.length === 0 ? (
                  <div className="p-5 text-xs text-[#94A8AD] text-center">No boxes stored in Firestore yet.</div>
                ) : (
                  boxes.map((b) => (
                    <div key={b.id} className="p-3 flex items-center gap-3">
                      <ChestImage tier={b.tier} className="w-10 h-10" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#F4F1EA] truncate">{b.title}</div>
                        <div className="text-xs text-[#94A8AD] font-mono">
                          {b.city} · {b.tier} · {b.coinReward}c · {b.lat.toFixed(4)}, {b.lng.toFixed(4)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBox(b.id)}
                        aria-label={`Delete ${b.title}`}
                        className="w-9 h-9 rounded-lg hover:bg-red-500/15 text-[#94A8AD] hover:text-red-300 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'payouts' && (
            <div className="divide-y divide-white/8 rounded-2xl border border-white/8 bg-[#0B1518]">
              {payouts.length === 0 ? (
                <div className="p-6 text-xs text-[#94A8AD] text-center">No mobile load / payout requests yet.</div>
              ) : (
                payouts.map((p) => (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#F4F1EA]">
                        {p.ownerName} · {p.network} · Rs. {p.amountPkr}
                      </div>
                      <div className="text-xs font-mono text-[#94A8AD]">
                        {p.recipientRef} · {p.coinCost} Coins · {p.status}
                      </div>
                    </div>
                    {p.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handlePayoutUpdate(p.id, 'sent')}
                          className="h-9 px-3 rounded-lg bg-emerald-500 text-[#0B1518] text-xs font-bold"
                        >
                          Mark Sent
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePayoutUpdate(p.id, 'rejected')}
                          className="h-9 px-3 rounded-lg bg-red-500/20 text-red-200 text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="divide-y divide-white/8 rounded-2xl border border-white/8 bg-[#0B1518]">
              {alerts.length === 0 ? (
                <div className="p-6 text-xs text-emerald-300 text-center">No security alerts triggered.</div>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 max-w-xl">
                      <div className="text-xs font-mono font-bold text-[#F0B429]">
                        {a.alertType} · {a.severity.toUpperCase()} · {a.status}
                      </div>
                      <div className="text-sm text-[#F4F1EA]">{a.summary}</div>
                    </div>
                    {a.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => void handleResolveAlert(a.id)}
                        className="h-9 px-3 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'merchants' && (
            <div className="space-y-4">
              <form onSubmit={handleAddMerchant} className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#0B1518] border border-white/8">
                <input
                  required
                  value={merchantUid}
                  onChange={(e) => setMerchantUid(e.target.value)}
                  placeholder="Merchant Firebase UID"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs font-mono text-[#F4F1EA]"
                />
                <input
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Shop / Cafe Name"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs text-[#F4F1EA]"
                />
                <input
                  required
                  minLength={4}
                  type="password"
                  value={merchantPin}
                  onChange={(e) => setMerchantPin(e.target.value)}
                  placeholder="4-6 Digit Secret PIN"
                  className="h-10 px-3 rounded-lg bg-[#122126] border border-white/10 text-xs font-mono text-[#F4F1EA]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-lg bg-[#F0B429] text-[#0B1518] text-xs font-bold"
                >
                  Authorize Shopkeeper
                </button>
              </form>

              <div className="divide-y divide-white/8 rounded-2xl border border-white/8 bg-[#0B1518]">
                {merchants.length === 0 ? (
                  <div className="p-5 text-xs text-[#94A8AD] text-center">No extra merchants added yet. Admin account can verify vouchers directly.</div>
                ) : (
                  merchants.map((m) => (
                    <div key={m.uid} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-[#F4F1EA]">{m.shopName}</div>
                        <div className="font-mono text-[#94A8AD]">{m.uid}</div>
                      </div>
                      <span className="text-emerald-400 font-semibold">SHA-512 PIN Active</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
