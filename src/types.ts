export type Language = 'ur' | 'en';

export type NavTab = 'map' | 'missions' | 'store' | 'leaderboard' | 'profile';

export type AdminSubTab = 'boxes' | 'payouts' | 'alerts' | 'merchants';

export type BoxTier = 'bronze' | 'golden' | 'vip';

export type RoundType = 'warmup' | 'riddle' | 'boss';

export type UserRole = 'player' | 'merchant' | 'admin';

export type CurrencyCode = 'PKR' | 'AED' | 'USD' | 'GBP';

export type MapStyle = 'dark' | 'light' | 'satellite';

export interface CityPreset {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  currencyLabel: string;
  landmarks: [string, string, string, string, string, string];
}

export interface StageDefinition {
  stage: number;
  nameUr: string;
  nameEn: string;
  radarMeters: number;
  coinMultiplier: number;
  reqBoxes: number;
  reqInvites: number;
  reqDistanceKm: number;
  reqBossWins: number;
  perkUr: string;
  perkEn: string;
  requirementUr: string;
  requirementEn: string;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  city: string;
  role: UserRole;
  coins: number;
  cashPkr: number;
  energy: number;
  stepsToday: number;
  distanceKm: number;
  boxesOpened: number;
  riddlesSolved: number;
  bossWins: number;
  invitesCount: number;
  stage: number;
  referralCode: string;
  lastHash: string;
  isLocked: boolean;
  securityFlags: number;
  lastClaimAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  city: string;
  stage: number;
  boxesOpened: number;
  coins: number;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id?: string;
  ownerId: string;
  eventType:
    | 'BOX_CLAIM'
    | 'RIDDLE_BONUS'
    | 'BOSS_WIN'
    | 'VOUCHER_REDEEM'
    | 'PAYOUT_REQUEST'
    | 'ADMIN_ADJUST'
    | 'DAILY_STEP_BONUS'
    | 'STREAK_BONUS';
  deltaCoins: number;
  balanceAfter: number;
  referenceId: string;
  prevHash: string;
  entryHash: string;
  algorithm: 'SHA-512-HMAC-CHAIN';
  gpsVerified: boolean;
  createdAt?: unknown;
}

export interface BoxClaim {
  id?: string;
  ownerId: string;
  boxId: string;
  coinsEarned: number;
  distanceMeters: number;
  entryHash: string;
  claimedAt?: unknown;
}

export interface TreasureBox {
  id: string;
  title: string;
  description: string;
  city: string;
  tier: BoxTier;
  roundType: RoundType;
  lat: number;
  lng: number;
  coinReward: number;
  sponsorName: string;
  voucherBonus: string;
  unlockStage: number;
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
  isLocalPreview?: boolean;
  areaName?: string;
}

export interface DailyStreakRecord {
  ownerId: string;
  streakDays: number;
  lastCheckInDay: string; // YYYY-MM-DD
  totalCheckIns: number;
  updatedAt?: unknown;
}

export interface ClanSquad {
  id: string;
  name: string;
  city: string;
  leaderUid: string;
  leaderName: string;
  memberCount: number;
  weeklyScore: number;
  bossDamage: number;
  bossTarget: number;
  createdAt?: unknown;
}

export interface ClanMessage {
  id: string;
  clanId: string;
  senderUid: string;
  senderName: string;
  text: string;
  createdAt?: unknown;
}

export interface Voucher {
  id: string;
  ownerId: string;
  ownerName: string;
  code: string;
  itemId: string;
  itemTitle: string;
  partnerShop: string;
  coinCost: number;
  settlementPkr: number;
  status: 'active' | 'redeemed' | 'expired';
  securitySeal: string;
  verifiedByUid?: string;
  redeemedAt?: unknown;
  createdAt?: unknown;
}

export type PayoutNetwork =
  | 'Jazz'
  | 'Zong'
  | 'Telenor'
  | 'Ufone'
  | 'EasyPaisa'
  | 'JazzCash'
  | 'International Gift Card';

export interface PayoutRequest {
  id: string;
  ownerId: string;
  ownerName: string;
  network: PayoutNetwork;
  recipientRef: string;
  amountPkr: number;
  coinCost: number;
  status: 'pending' | 'sent' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AlertType =
  | 'GPS_TELEPORT'
  | 'LOW_ACCURACY_SPOOF'
  | 'BOT_TAP_ANOMALY'
  | 'HASH_CHAIN_MISMATCH'
  | 'DUPLICATE_CLAIM'
  | 'MERCHANT_INVALID_CODE'
  | 'SECURITY_DRILL';

export interface SecurityAlert {
  id: string;
  ownerId: string;
  severity: 'info' | 'warning' | 'critical';
  alertType: AlertType;
  summary: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
}

export interface MerchantRecord {
  uid: string;
  shopName: string;
  pinHash: string;
  active: boolean;
  createdAt?: unknown;
}

export interface StoreItem {
  id: string;
  titleUr: string;
  titleEn: string;
  partnerShop: string;
  category: 'cafe' | 'food' | 'mobile' | 'vip';
  coinCost: number;
  settlementPkr: number;
  minStage: number;
  isPayout?: boolean;
  descriptionUr: string;
  descriptionEn: string;
}

export interface RiddleItem {
  id: string;
  questionUr: string;
  questionEn: string;
  optionsUr: string[];
  optionsEn: string[];
  answerIndex: number;
  bonusCoins: number;
}

export interface GeoCoord {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: number;
  isSimulated: boolean;
}
