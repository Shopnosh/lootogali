import { useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Store,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { ASSETS, STAGES } from '../constants';
import { verifyLedgerChain } from '../lib/cryptoShield';
import type {
  Language,
  LedgerEntry,
  PayoutRequest,
  PlayerProfile,
  SecurityAlert,
  Voucher,
} from '../types';
import { QrVoucherGraphic } from './QrVoucherGraphic';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileWalletViewProps {
  lang: Language;
  profile: PlayerProfile | null;
  userEmail: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  isMerchant: boolean;
  vouchers: Voucher[];
  payouts: PayoutRequest[];
  ledger: LedgerEntry[];
  alerts: SecurityAlert[];
  muted: boolean;
  onToggleMute: () => void;
  onSignIn: () => void;
  onSwitchAccount: () => void;
  onSendVerificationEmail: () => Promise<void>;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onOpenMerchant: () => void;
  onRunSecurityDrill: () => Promise<void>;
  onUpdateDisplayName: (name: string) => Promise<void>;
}

export function ProfileWalletView({
  lang,
  profile,
  userEmail,
  emailVerified,
  isAdmin,
  isMerchant,
  vouchers,
  payouts,
  ledger,
  alerts,
  muted,
  onToggleMute,
  onSignIn,
  onSwitchAccount,
  onSendVerificationEmail,
  onSignOut,
  onOpenAdmin,
  onOpenMerchant,
  onRunSecurityDrill,
  onUpdateDisplayName,
}: ProfileWalletViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<{
    verified: boolean;
    checkedCount: number;
    brokenAtId?: string;
    headHash: string;
  } | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [drillBusy, setDrillBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile?.displayName || '');

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAudit = async () => {
    setAuditing(true);
    try {
      const res = await verifyLedgerChain(ledger);
      setAuditResult(res);
    } finally {
      setAuditing(false);
    }
  };

  const handleSaveName = async () => {
    if (!draftName.trim()) return;
    await onUpdateDisplayName(draftName.trim());
    setEditingName(false);
  };

  const handleDrill = async () => {
    setDrillBusy(true);
    try {
      await onRunSecurityDrill();
    } finally {
      setDrillBusy(false);
    }
  };

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="rounded-2xl bg-[#122126] border border-white/10 p-7 text-center space-y-5">
          <img
            src={ASSETS.securityVault}
            alt="Post-quantum security vault"
            referrerPolicy="no-referrer"
            className="w-24 h-24 rounded-2xl mx-auto object-cover border border-white/10"
          />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#F4F1EA]">
              {lang === 'ur' ? 'Secure Player Login' : 'Secure Player Login'}
            </h2>
            <p className="text-sm text-[#94A8AD] leading-relaxed">
              {lang === 'ur'
                ? 'Coins, cashout requests aur voucher codes ko Firebase + SHA-512 hash-chain ke sath mehfooz rakhne ke liye Google se sign in karein.'
                : 'Sign in with Google to protect your coins, vouchers, and payouts with Firebase security rules and SHA-512 hash chaining.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full h-12 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm"
          >
            {lang === 'ur' ? 'Google Se Safe Login Karein' : 'Continue with Google'}
          </button>
        </div>
      </div>
    );
  }

  const stageDef = STAGES.find((s) => s.stage === profile.stage) || STAGES[0];
  const referralUrl = `${window.location.origin}/?ref=${profile.referralCode}`;

  return (
    <div className="space-y-6 pb-10">
      {/* Top Account Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#122126] border border-white/10 p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                {editingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={60}
                      className="h-9 px-3 rounded-lg bg-[#0B1518] border border-white/15 text-sm text-[#F4F1EA]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveName()}
                      className="h-9 px-3 rounded-lg bg-[#F0B429] text-[#0B1518] text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(profile.displayName);
                      setEditingName(true);
                    }}
                    className="font-display text-xl font-bold text-[#F4F1EA] hover:text-[#F0B429] text-left truncate"
                  >
                    {profile.displayName}
                  </button>
                )}
                <div className="text-xs text-[#94A8AD] mt-0.5 truncate">
                  Stage {profile.stage} · {lang === 'ur' ? stageDef.nameUr : stageDef.nameEn} · {profile.city}
                </div>
                {userEmail && (
                  <div className="text-[11px] text-[#94A8AD]/80 flex flex-wrap items-center gap-2 mt-0.5">
                    <span className="truncate">{userEmail}</span>
                    {!emailVerified && (
                      <button
                        type="button"
                        onClick={() => void onSendVerificationEmail()}
                        className="text-[#F0B429] hover:underline font-medium whitespace-nowrap"
                      >
                        {lang === 'ur' ? 'Email Verify Karein' : 'Verify email'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label="Toggle sound effects"
                onClick={onToggleMute}
                className="h-10 w-10 rounded-xl bg-white/6 hover:bg-white/10 flex items-center justify-center text-[#F4F1EA]"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onSwitchAccount}
                className="h-10 px-3 rounded-xl bg-[#1A333B] hover:bg-[#23434E] text-xs font-semibold text-[#F4F1EA] whitespace-nowrap"
              >
                {lang === 'ur' ? 'Switch Account' : 'Switch Account'}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-3 rounded-xl bg-white/6 hover:bg-white/10 text-xs font-semibold text-[#F4F1EA] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {lang === 'ur' ? 'Sign Out' : 'Sign Out'}
              </button>
            </div>
          </div>

          {/* Numeric Wallet Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/8">
            <div>
              <div className="text-[11px] text-[#94A8AD]">Gold Coins</div>
              <div className="font-mono text-xl font-bold text-[#F0B429] tabular-nums">
                {profile.coins.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#94A8AD]">{lang === 'ur' ? 'Boxes Khole' : 'Boxes Opened'}</div>
              <div className="font-mono text-xl font-bold text-[#F4F1EA] tabular-nums">{profile.boxesOpened}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#94A8AD]">{lang === 'ur' ? 'Aaj Ke Qadam' : 'Steps Today'}</div>
              <div className="font-mono text-xl font-bold text-[#F4F1EA] tabular-nums">{profile.stepsToday}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#94A8AD]">{lang === 'ur' ? 'Security Flags' : 'Flags'}</div>
              <div className={`font-mono text-xl font-bold tabular-nums ${profile.securityFlags > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {profile.securityFlags}
              </div>
            </div>
          </div>

          {/* Referral Link */}
          <div className="pt-3 border-t border-white/8 space-y-2">
            <div className="text-xs text-[#94A8AD]">
              {lang === 'ur'
                ? `Doston ko invite karein (Code: ${profile.referralCode})`
                : `Referral Invite Link (${profile.referralCode})`}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={referralUrl}
                className="flex-1 h-10 px-3 rounded-xl bg-[#0B1518] border border-white/10 text-xs font-mono text-[#D6E0E3] truncate"
              />
              <button
                type="button"
                onClick={() => copyText('ref', referralUrl)}
                className="h-10 px-3 rounded-xl bg-[#1A333B] hover:bg-[#23434E] text-xs font-semibold text-[#F4F1EA] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedKey === 'ref' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'ref' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* PWA Install & Authorized Portals */}
          <div className="pt-3 border-t border-white/8 flex flex-wrap gap-2">
            <PWAInstallButton lang={lang} />
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="h-10 px-4 rounded-xl bg-[#F0B429] text-[#0B1518] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                Admin Control Panel
              </button>
            )}
            {(isMerchant || isAdmin) && (
              <button
                type="button"
                onClick={onOpenMerchant}
                className="h-10 px-4 rounded-xl bg-emerald-500/18 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/25 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5" />
                Shopkeeper QR Verifier
              </button>
            )}
          </div>
        </div>

        {/* Post-Quantum Security Shield Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#122126] border border-white/10 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <img
              src={ASSETS.securityVault}
              alt="Cryptographic security shield"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-white/10 shrink-0"
            />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                SHA-512 Hash-Chained Vault
              </div>
              <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
                {lang === 'ur' ? 'Quantum-Resistant Protection' : 'Security & Integrity Shield'}
              </h3>
              <p className="text-xs text-[#94A8AD] leading-relaxed">
                {lang === 'ur'
                  ? 'Har coin SHA-512 (256-bit post-quantum security margin), CSPRNG vouchers, GPS speed guard aur append-only rules se mehfooz hai. Production scale par ML-KEM / ML-DSA server signing ke liye tayyar.'
                  : 'Protected with SHA-512 HMAC chaining (~256-bit Grover resistance), CSPRNG voucher codes, GPS teleport guard, and append-only database rules — architected for ML-KEM / ML-DSA server upgrades.'}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0B1518] border border-white/8 text-[11px] font-mono text-[#94A8AD] break-all">
            HEAD: {profile.lastHash.slice(0, 52)}...
          </div>

          {auditResult && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                auditResult.verified
                  ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
                  : 'bg-red-500/12 border-red-400/30 text-red-200'
              }`}
            >
              {auditResult.verified
                ? `Integrity verified: ${auditResult.checkedCount} ledger blocks match SHA-512 chain.`
                : `Mismatch detected at block ${auditResult.brokenAtId}. Account alert recommended.`}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={auditing}
              onClick={() => void handleAudit()}
              className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1518] font-bold text-xs whitespace-nowrap"
            >
              {auditing ? 'Auditing...' : lang === 'ur' ? 'Chain Verify Karein' : 'Audit Ledger'}
            </button>
            <button
              type="button"
              disabled={drillBusy}
              onClick={() => void handleDrill()}
              className="h-10 rounded-xl bg-[#1A333B] hover:bg-[#23434E] text-[#F4F1EA] font-semibold text-xs whitespace-nowrap"
            >
              {drillBusy ? 'Logging...' : lang === 'ur' ? 'Test Security Alert' : 'Test Alert'}
            </button>
          </div>
        </div>
      </div>

      {/* My Vouchers */}
      <section className="rounded-2xl bg-[#122126] border border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
            {lang === 'ur' ? 'Jeete Hue Voucher Codes' : 'My Reward Vouchers'}
          </h3>
          <span className="text-xs font-mono text-[#94A8AD] tabular-nums">{vouchers.length}</span>
        </div>

        {vouchers.length === 0 ? (
          <p className="text-sm text-[#94A8AD]">
            {lang === 'ur'
              ? 'Abhi koi voucher redeem nahi hua. Free Store mein coins istemal karein.'
              : 'No vouchers redeemed yet. Visit the Free Store to claim a single-use code.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className="p-4 rounded-xl bg-[#0B1518] border border-white/8 flex items-center gap-4"
              >
                <QrVoucherGraphic code={v.code} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs text-[#94A8AD] flex items-center gap-1.5">
                    <span className={v.status === 'active' ? 'text-emerald-400 font-semibold' : 'text-[#94A8AD]'}>
                      {v.status === 'active' ? 'Active' : 'Redeemed'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{v.partnerShop}</span>
                  </div>
                  <div className="font-semibold text-sm text-[#F4F1EA] truncate">{v.itemTitle}</div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#F0B429] tracking-wider">
                      {v.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(v.id, v.code)}
                      className="text-xs text-[#94A8AD] hover:text-[#F4F1EA]"
                      aria-label="Copy voucher code"
                    >
                      {copiedKey === v.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Payout Requests & Security Alerts Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-[#122126] border border-white/10 p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
            {lang === 'ur' ? 'Mobile Load / Cashout Status' : 'Payout Requests'}
          </h3>
          {payouts.length === 0 ? (
            <p className="text-xs text-[#94A8AD]">
              {lang === 'ur' ? 'Koi payout request abhi mojood nahi.' : 'No mobile load or payout requests submitted yet.'}
            </p>
          ) : (
            <div className="divide-y divide-white/8 text-sm">
              {payouts.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#F4F1EA] truncate">
                      {p.network} · Rs. {p.amountPkr}
                    </div>
                    <div className="text-xs font-mono text-[#94A8AD] truncate">{p.recipientRef}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold capitalize shrink-0 ${
                      p.status === 'sent'
                        ? 'text-emerald-400'
                        : p.status === 'rejected'
                          ? 'text-red-400'
                          : 'text-[#F0B429]'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-[#122126] border border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-[#F4F1EA] inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F0B429]" />
              {lang === 'ur' ? 'Security Alerts Log' : 'Security Alerts'}
            </h3>
            <span className="text-xs font-mono text-[#94A8AD] tabular-nums">{alerts.length}</span>
          </div>
          {alerts.length === 0 ? (
            <p className="text-xs text-emerald-300/90">
              {lang === 'ur'
                ? 'Koi attack ya suspicious harkat detect nahi hui.'
                : 'No anomalies recorded. Your account ledger is clean.'}
            </p>
          ) : (
            <div className="divide-y divide-white/8 text-xs max-h-60 overflow-y-auto pr-1">
              {alerts.map((a) => (
                <div key={a.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono font-semibold ${
                        a.severity === 'critical'
                          ? 'text-red-400'
                          : a.severity === 'warning'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {a.alertType}
                    </span>
                    <span className="text-[#94A8AD] capitalize">{a.status}</span>
                  </div>
                  <p className="text-[#D6E0E3]">{a.summary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
