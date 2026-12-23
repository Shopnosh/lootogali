import { useState } from 'react';
import { Coffee, Gift, Globe2, Lock, Smartphone, UtensilsCrossed, X } from 'lucide-react';
import { CURRENCY_META, formatFromPkr, STORE_ITEMS } from '../constants';
import type { CurrencyCode, Language, PayoutNetwork, PlayerProfile, StoreItem } from '../types';

interface StoreViewProps {
  lang: Language;
  profile: PlayerProfile | null;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onRedeemVoucher: (item: StoreItem) => Promise<string>;
  onSubmitPayout: (item: StoreItem, network: PayoutNetwork, recipientRef: string) => Promise<void>;
}

const NETWORKS: PayoutNetwork[] = [
  'Jazz',
  'Zong',
  'Telenor',
  'Ufone',
  'EasyPaisa',
  'JazzCash',
  'International Gift Card',
];

export function StoreView({
  lang,
  profile,
  isSignedIn,
  onRequireSignIn,
  onRedeemVoucher,
  onSubmitPayout,
}: StoreViewProps) {
  const [filter, setFilter] = useState<'all' | StoreItem['category']>('all');
  const [currency, setCurrency] = useState<CurrencyCode>('PKR');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payoutItem, setPayoutItem] = useState<StoreItem | null>(null);
  const [network, setNetwork] = useState<PayoutNetwork>('Jazz');
  const [recipientRef, setRecipientRef] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const coins = profile?.coins ?? 0;
  const stage = profile?.stage ?? 1;

  const filtered = filter === 'all' ? STORE_ITEMS : STORE_ITEMS.filter((i) => i.category === filter);

  const getIcon = (cat: StoreItem['category']) => {
    if (cat === 'cafe') return Coffee;
    if (cat === 'food') return UtensilsCrossed;
    if (cat === 'mobile') return Smartphone;
    return Gift;
  };

  const handleAction = async (item: StoreItem) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setFeedback(null);
    if (item.isPayout) {
      setPayoutItem(item);
      return;
    }
    setBusyId(item.id);
    try {
      const code = await onRedeemVoucher(item);
      setFeedback({
        type: 'ok',
        text:
          lang === 'ur'
            ? `Voucher code ban gaya: ${code} — Profile Wallet mein dekhein.`
            : `Single-use voucher issued: ${code} — saved in your Profile Wallet.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Redemption failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handlePayoutConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutItem) return;
    setBusyId(payoutItem.id);
    setFeedback(null);
    try {
      await onSubmitPayout(payoutItem, network, recipientRef);
      setFeedback({
        type: 'ok',
        text:
          lang === 'ur'
            ? 'Payout request submit ho gayi! Admin verify kar ke send karein ge.'
            : 'Payout request submitted to admin fulfillment queue.',
      });
      setPayoutItem(null);
      setRecipientRef('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to submit request.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F4F1EA]">
            {lang === 'ur' ? 'Free Store (Rs. 0 Inaam)' : 'Free Reward Store'}
          </h2>
          <p className="text-sm text-[#94A8AD]">
            {lang === 'ur'
              ? 'Apne jama kiye hue coins se free chai, burger, aur mobile load claim karein.'
              : 'Trade collected coins for single-use merchant vouchers and mobile top-ups.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Multi-Currency Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#122126] border border-white/10 rounded-xl">
            <Globe2 className="w-3.5 h-3.5 text-[#F0B429] ml-1.5 mr-0.5 shrink-0" />
            {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setCurrency(code)}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded-lg whitespace-nowrap transition-colors ${
                  currency === code
                    ? 'bg-emerald-500 text-[#0B1518]'
                    : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#122126] border border-white/10 rounded-xl overflow-x-auto max-w-full">
            {([
              ['all', lang === 'ur' ? 'Sab' : 'All'],
              ['cafe', lang === 'ur' ? 'Chai' : 'Cafe'],
              ['food', lang === 'ur' ? 'Food' : 'Food'],
              ['mobile', lang === 'ur' ? 'Load' : 'Load'],
              ['vip', 'VIP'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  filter === key
                    ? 'bg-[#F0B429] text-[#0B1518]'
                    : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {currency !== 'PKR' && (
        <div className="text-[11px] text-[#94A8AD]">
          {lang === 'ur'
            ? `Currency conversion (${currency}) taqreebi rate par hai (1 USD ≈ 278 PKR, 1 AED ≈ 76 PKR, 1 GBP ≈ 352 PKR).`
            : `Displayed ${currency} values are approximate equivalents (base settlement in PKR).`}
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
              : 'bg-red-500/12 border-red-400/30 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => {
          const Icon = getIcon(item.category);
          const stageLocked = stage < item.minStage;
          const canAfford = coins >= item.coinCost;
          const isBusy = busyId === item.id;

          return (
            <div
              key={item.id}
              className="rounded-2xl bg-[#122126] border border-white/10 p-5 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#F0B429]/12 text-[#F0B429] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-[#F0B429] tabular-nums">{item.coinCost} Coins</div>
                  <div className="text-[11px] text-emerald-300 font-mono tabular-nums">
                    Value ≈ {formatFromPkr(item.settlementPkr, currency)}
                  </div>
                </div>
              </div>

              <div className="space-y-1 flex-1">
                <div className="text-xs text-[#94A8AD]">{item.partnerShop}</div>
                <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
                  {lang === 'ur' ? item.titleUr : item.titleEn}
                </h3>
                <p className="text-xs text-[#94A8AD] leading-relaxed">
                  {lang === 'ur' ? item.descriptionUr : item.descriptionEn}
                </p>
              </div>

              <button
                type="button"
                disabled={isBusy || (isSignedIn && (stageLocked || !canAfford))}
                onClick={() => void handleAction(item)}
                className={`h-11 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  stageLocked && isSignedIn
                    ? 'bg-white/6 text-[#94A8AD] cursor-not-allowed'
                    : canAfford || !isSignedIn
                      ? 'bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518]'
                      : 'bg-white/8 text-[#94A8AD] cursor-not-allowed'
                }`}
              >
                {stageLocked && isSignedIn ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    Stage {item.minStage}+ Required
                  </>
                ) : isBusy ? (
                  lang === 'ur' ? 'Code ban raha hai...' : 'Issuing...'
                ) : !isSignedIn ? (
                  lang === 'ur' ? 'Claim ke liye Sign In' : 'Sign In to Redeem'
                ) : !canAfford ? (
                  lang === 'ur'
                    ? `${item.coinCost - coins} mazeed Coins chahiye`
                    : `Need ${item.coinCost - coins} more Coins`
                ) : item.isPayout ? (
                  lang === 'ur' ? 'Request Load / Cashout' : 'Request Payout'
                ) : (
                  lang === 'ur' ? 'Free Voucher Code Lein' : 'Generate Voucher Code'
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Payout Modal */}
      {payoutItem && (
        <div className="fixed inset-0 z-[1000] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handlePayoutConfirm}
            className="w-full sm:max-w-md bg-[#122126] border border-white/12 rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F4F1EA]">
                  {lang === 'ur' ? payoutItem.titleUr : payoutItem.titleEn}
                </h3>
                <div className="text-xs font-mono text-emerald-300">
                  Est. payout: {formatFromPkr(payoutItem.settlementPkr, currency)}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPayoutItem(null)}
                className="w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#94A8AD]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#94A8AD]">
                {lang === 'ur' ? 'Network / Wallet' : 'Carrier or Payout Method'}
              </label>
              <select
                value={network}
                onChange={(e) => setNetwork(e.target.value as PayoutNetwork)}
                className="w-full h-11 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA]"
              >
                {NETWORKS.map((n) => (
                  <option key={n} value={n} className="bg-[#0B1518]">
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#94A8AD]">
                {lang === 'ur' ? 'Mobile Number ya Wallet ID' : 'Mobile Number or Gift Card Email'}
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={64}
                value={recipientRef}
                onChange={(e) => setRecipientRef(e.target.value)}
                placeholder="03001234567"
                className="w-full h-11 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-sm text-[#F4F1EA] font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={busyId === payoutItem.id}
              className="w-full h-11 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm"
            >
              {busyId === payoutItem.id
                ? 'Submitting...'
                : lang === 'ur'
                  ? `${payoutItem.coinCost} Coins se Request Bhejein`
                  : `Submit Payout (${payoutItem.coinCost} Coins)`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
