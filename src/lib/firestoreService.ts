import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  buildCityStarterBoxes,
  GENESIS_HASH,
  getStageForStats,
  STREAK_REWARDS,
} from '../constants';
import type {
  AlertType,
  CityPreset,
  ClanMessage,
  ClanSquad,
  DailyStreakRecord,
  LeaderboardEntry,
  LedgerEntry,
  MerchantRecord,
  PayoutNetwork,
  PayoutRequest,
  PlayerProfile,
  SecurityAlert,
  StoreItem,
  TreasureBox,
  Voucher,
} from '../types';
import {
  computeLedgerHash,
  computeVoucherSeal,
  generateReferralCode,
  generateSafeDocId,
  generateVoucherCode,
  sha512Hex,
} from './cryptoShield';
import { db, handleFirestoreError, OperationType, sanitizeId } from './firebase';

export async function ensurePlayerProfile(
  uid: string,
  displayName: string,
  cityName: string,
): Promise<PlayerProfile> {
  const safeUid = sanitizeId(uid);
  const path = `players/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'players', safeUid));
    if (snap.exists()) {
      return snap.data() as PlayerProfile;
    }

    const cleanName = (displayName || 'Explorer').trim().slice(0, 60) || 'Explorer';
    const cleanCity = (cityName || 'Karachi').trim().slice(0, 48) || 'Karachi';
    const refCode = generateReferralCode(safeUid);

    const profilePayload = {
      uid: safeUid,
      displayName: cleanName,
      city: cleanCity,
      role: 'player' as const,
      coins: 0,
      cashPkr: 0,
      energy: 100,
      stepsToday: 0,
      distanceKm: 0,
      boxesOpened: 0,
      riddlesSolved: 0,
      bossWins: 0,
      invitesCount: 0,
      stage: 1,
      referralCode: refCode,
      lastHash: GENESIS_HASH,
      isLocked: false,
      securityFlags: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const leaderboardPayload = {
      uid: safeUid,
      displayName: cleanName,
      city: cleanCity,
      stage: 1,
      boxesOpened: 0,
      coins: 0,
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'players', safeUid), profilePayload);
    batch.set(doc(db, 'leaderboard', safeUid), leaderboardPayload);
    await batch.commit();

    return {
      ...profilePayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePlayerProfileMeta(
  uid: string,
  displayName: string,
  city: string,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const cleanName = displayName.trim().slice(0, 60) || 'Explorer';
  const cleanCity = city.trim().slice(0, 48) || 'Karachi';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'players', safeUid), {
      displayName: cleanName,
      city: cleanCity,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', safeUid), {
      displayName: cleanName,
      city: cleanCity,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${safeUid}`);
  }
}

export async function syncWalkProgress(
  profile: PlayerProfile,
  deltaSteps: number,
  deltaKm: number,
): Promise<{ stepsToday: number; distanceKm: number; energy: number }> {
  const safeUid = sanitizeId(profile.uid);
  const boundedSteps = Math.max(0, Math.min(5000, Math.round(deltaSteps)));
  const boundedKm = Math.max(0, Math.min(5, Math.round(deltaKm * 1000) / 1000));
  const nextSteps = Math.min(200000, profile.stepsToday + boundedSteps);
  const nextKm = Math.min(50000, Math.round((profile.distanceKm + boundedKm) * 1000) / 1000);
  const nextEnergy = Math.max(0, Math.min(100, profile.energy + (boundedSteps >= 50 ? 1 : 0)));

  try {
    await updateDoc(doc(db, 'players', safeUid), {
      stepsToday: nextSteps,
      distanceKm: nextKm,
      energy: nextEnergy,
      updatedAt: serverTimestamp(),
    });
    return { stepsToday: nextSteps, distanceKm: nextKm, energy: nextEnergy };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `players/${safeUid}`);
  }
}

export async function fetchActiveTreasureBoxes(): Promise<TreasureBox[]> {
  try {
    const q = query(
      collection(db, 'treasure_boxes'),
      where('active', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TreasureBox, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'treasure_boxes');
  }
}

export async function fetchAllTreasureBoxesAdmin(): Promise<TreasureBox[]> {
  try {
    const q = query(collection(db, 'treasure_boxes'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TreasureBox, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'treasure_boxes');
  }
}

export async function fetchClaimedBoxIds(uid: string): Promise<string[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'players', safeUid, 'claims'),
      where('ownerId', '==', safeUid),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `players/${safeUid}/claims`);
  }
}

export async function fetchPlayerLedger(uid: string): Promise<LedgerEntry[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'players', safeUid, 'ledger'),
      where('ownerId', '==', safeUid),
      limit(100),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) }));
    const toMs = (v: unknown): number => {
      if (!v) return 0;
      if (typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
        return (v as { toMillis: () => number }).toMillis();
      }
      if (typeof v === 'string' || typeof v === 'number') {
        const parsed = new Date(v).getTime();
        return Number.isNaN(parsed) ? 0 : parsed;
      }
      return 0;
    };
    return rows.sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `players/${safeUid}/ledger`);
  }
}

export async function claimTreasureBoxAtomic(params: {
  profile: PlayerProfile;
  box: TreasureBox;
  baseCoins: number;
  riddleBonus: number;
  isBossWin: boolean;
  distanceMeters: number;
  gpsVerified: boolean;
}): Promise<{
  coinsEarned: number;
  newBalance: number;
  newStage: number;
  entryHash: string;
  bonusVoucher?: Voucher;
}> {
  const safeUid = sanitizeId(params.profile.uid);
  const safeBoxId = sanitizeId(params.box.id);
  const currentStageDef = getStageForStats(
    params.profile.boxesOpened,
    params.profile.invitesCount,
    params.profile.distanceKm,
    params.profile.bossWins,
  );
  const rawTotal = Math.round((params.baseCoins + params.riddleBonus) * currentStageDef.coinMultiplier);
  const coinsEarned = Math.max(1, Math.min(500, rawTotal));
  const newBalance = params.profile.coins + coinsEarned;
  const newBoxes = params.profile.boxesOpened + 1;
  const newRiddles = params.profile.riddlesSolved + (params.riddleBonus > 0 ? 1 : 0);
  const newBossWins = params.profile.bossWins + (params.isBossWin ? 1 : 0);
  const nextStageDef = getStageForStats(newBoxes, params.profile.invitesCount, params.profile.distanceKm, newBossWins);
  const newStage = Math.max(params.profile.stage, Math.min(params.profile.stage + 1, nextStageDef.stage));
  const nextEnergy = Math.max(0, params.profile.energy - 4);
  const eventType = params.isBossWin
    ? 'BOSS_WIN'
    : params.riddleBonus > 0
      ? 'RIDDLE_BONUS'
      : 'BOX_CLAIM';

  const entryHash = await computeLedgerHash({
    ownerId: safeUid,
    eventType,
    deltaCoins: coinsEarned,
    balanceAfter: newBalance,
    referenceId: safeBoxId,
    prevHash: params.profile.lastHash || GENESIS_HASH,
  });

  const ledgerId = generateSafeDocId('ldg');
  const batch = writeBatch(db);

  batch.update(doc(db, 'players', safeUid), {
    coins: newBalance,
    boxesOpened: newBoxes,
    riddlesSolved: newRiddles,
    bossWins: newBossWins,
    stage: newStage,
    energy: nextEnergy,
    lastHash: entryHash,
    lastClaimAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'players', safeUid, 'ledger', ledgerId), {
    ownerId: safeUid,
    eventType,
    deltaCoins: coinsEarned,
    balanceAfter: newBalance,
    referenceId: safeBoxId,
    prevHash: params.profile.lastHash || GENESIS_HASH,
    entryHash,
    algorithm: 'SHA-512-HMAC-CHAIN',
    gpsVerified: params.gpsVerified,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'players', safeUid, 'claims', safeBoxId), {
    ownerId: safeUid,
    boxId: safeBoxId,
    coinsEarned,
    distanceMeters: Math.round(params.distanceMeters * 10) / 10,
    entryHash,
    claimedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'leaderboard', safeUid), {
    uid: safeUid,
    displayName: params.profile.displayName,
    city: params.profile.city,
    stage: newStage,
    boxesOpened: newBoxes,
    coins: newBalance,
    updatedAt: serverTimestamp(),
  });

  let bonusVoucher: Voucher | undefined;
  if (params.box.voucherBonus && params.box.voucherBonus.trim().length >= 2) {
    const code = generateVoucherCode();
    const vId = generateSafeDocId('vch');
    const securitySeal = await computeVoucherSeal({
      ownerId: safeUid,
      code,
      itemId: safeBoxId,
      coinCost: 10,
    });
    const vPayload = {
      ownerId: safeUid,
      ownerName: params.profile.displayName,
      code,
      itemId: safeBoxId.slice(0, 48),
      itemTitle: params.box.voucherBonus.slice(0, 80),
      partnerShop: (params.box.sponsorName || 'LootoGali Partner').slice(0, 80),
      coinCost: 10,
      settlementPkr: 100,
      status: 'active' as const,
      securitySeal,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'vouchers', vId), vPayload);
    bonusVoucher = { id: vId, ...vPayload, createdAt: new Date().toISOString() };
  }

  try {
    await batch.commit();
    return { coinsEarned, newBalance, newStage, entryHash, bonusVoucher };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players/${safeUid}/claims/${safeBoxId}`);
  }
}

export async function redeemStoreVoucher(profile: PlayerProfile, item: StoreItem): Promise<{ voucher: Voucher; newBalance: number; entryHash: string }> {
  const safeUid = sanitizeId(profile.uid);
  if (profile.coins < item.coinCost) {
    throw new Error('Insufficient coins for this reward.');
  }
  const newBalance = profile.coins - item.coinCost;
  const code = generateVoucherCode();
  const voucherId = generateSafeDocId('vch');
  const ledgerId = generateSafeDocId('ldg');
  const securitySeal = await computeVoucherSeal({
    ownerId: safeUid,
    code,
    itemId: item.id,
    coinCost: item.coinCost,
  });
  const entryHash = await computeLedgerHash({
    ownerId: safeUid,
    eventType: 'VOUCHER_REDEEM',
    deltaCoins: -item.coinCost,
    balanceAfter: newBalance,
    referenceId: voucherId,
    prevHash: profile.lastHash || GENESIS_HASH,
  });

  const voucherPayload = {
    ownerId: safeUid,
    ownerName: profile.displayName,
    code,
    itemId: item.id,
    itemTitle: item.titleEn.slice(0, 80),
    partnerShop: item.partnerShop.slice(0, 80),
    coinCost: item.coinCost,
    settlementPkr: item.settlementPkr,
    status: 'active' as const,
    securitySeal,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'players', safeUid), {
      coins: newBalance,
      lastHash: entryHash,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'players', safeUid, 'ledger', ledgerId), {
      ownerId: safeUid,
      eventType: 'VOUCHER_REDEEM',
      deltaCoins: -item.coinCost,
      balanceAfter: newBalance,
      referenceId: voucherId,
      prevHash: profile.lastHash || GENESIS_HASH,
      entryHash,
      algorithm: 'SHA-512-HMAC-CHAIN',
      gpsVerified: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'vouchers', voucherId), voucherPayload);
    batch.set(doc(db, 'leaderboard', safeUid), {
      uid: safeUid,
      displayName: profile.displayName,
      city: profile.city,
      stage: profile.stage,
      boxesOpened: profile.boxesOpened,
      coins: newBalance,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      voucher: { id: voucherId, ...voucherPayload, createdAt: new Date().toISOString() },
      newBalance,
      entryHash,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vouchers/${voucherId}`);
  }
}

export async function submitPayoutRequest(params: {
  profile: PlayerProfile;
  item: StoreItem;
  network: PayoutNetwork;
  recipientRef: string;
}): Promise<{ request: PayoutRequest; newBalance: number; entryHash: string }> {
  const safeUid = sanitizeId(params.profile.uid);
  if (params.profile.coins < params.item.coinCost) {
    throw new Error('Insufficient coins for this payout.');
  }
  const cleanRef = params.recipientRef.trim().slice(0, 64);
  if (cleanRef.length < 5) {
    throw new Error('Enter a valid phone number or wallet ID.');
  }
  const newBalance = params.profile.coins - params.item.coinCost;
  const reqId = generateSafeDocId('pay');
  const ledgerId = generateSafeDocId('ldg');
  const entryHash = await computeLedgerHash({
    ownerId: safeUid,
    eventType: 'PAYOUT_REQUEST',
    deltaCoins: -params.item.coinCost,
    balanceAfter: newBalance,
    referenceId: reqId,
    prevHash: params.profile.lastHash || GENESIS_HASH,
  });

  const payload = {
    ownerId: safeUid,
    ownerName: params.profile.displayName,
    network: params.network,
    recipientRef: cleanRef,
    amountPkr: params.item.settlementPkr,
    coinCost: params.item.coinCost,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'players', safeUid), {
      coins: newBalance,
      lastHash: entryHash,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'players', safeUid, 'ledger', ledgerId), {
      ownerId: safeUid,
      eventType: 'PAYOUT_REQUEST',
      deltaCoins: -params.item.coinCost,
      balanceAfter: newBalance,
      referenceId: reqId,
      prevHash: params.profile.lastHash || GENESIS_HASH,
      entryHash,
      algorithm: 'SHA-512-HMAC-CHAIN',
      gpsVerified: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'payout_requests', reqId), payload);
    batch.set(doc(db, 'leaderboard', safeUid), {
      uid: safeUid,
      displayName: params.profile.displayName,
      city: params.profile.city,
      stage: params.profile.stage,
      boxesOpened: params.profile.boxesOpened,
      coins: newBalance,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      request: { id: reqId, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      newBalance,
      entryHash,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payout_requests/${reqId}`);
  }
}

export async function fetchMyVouchers(uid: string): Promise<Voucher[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'vouchers'),
      where('ownerId', '==', safeUid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Voucher, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vouchers');
  }
}

export async function fetchMyPayouts(uid: string): Promise<PayoutRequest[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'payout_requests'),
      where('ownerId', '==', safeUid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payout_requests');
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      orderBy('coins', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

export async function recordSecurityAlert(params: {
  uid: string;
  currentFlags: number;
  severity: 'info' | 'warning' | 'critical';
  alertType: AlertType;
  summary: string;
  incrementFlag?: boolean;
}): Promise<SecurityAlert> {
  const safeUid = sanitizeId(params.uid);
  const alertId = generateSafeDocId('alt');
  const payload = {
    ownerId: safeUid,
    severity: params.severity,
    alertType: params.alertType,
    summary: params.summary.slice(0, 240),
    status: 'open' as const,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'security_alerts', alertId), payload);
    if (params.incrementFlag) {
      batch.update(doc(db, 'players', safeUid), {
        securityFlags: params.currentFlags + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { id: alertId, ...payload, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `security_alerts/${alertId}`);
  }
}

export async function fetchMySecurityAlerts(uid: string): Promise<SecurityAlert[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'security_alerts'),
      where('ownerId', '==', safeUid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityAlert, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'security_alerts');
  }
}

// --- Admin & Merchant Functions ---

export async function seedCityBoxesAdmin(city: CityPreset, adminUid: string): Promise<TreasureBox[]> {
  const safeUid = sanitizeId(adminUid);
  const boxes = buildCityStarterBoxes(city, safeUid, false);
  try {
    const batch = writeBatch(db);
    for (const box of boxes) {
      const boxId = sanitizeId(box.id);
      batch.set(doc(db, 'treasure_boxes', boxId), {
        title: box.title,
        description: box.description,
        city: box.city,
        tier: box.tier,
        roundType: box.roundType,
        lat: box.lat,
        lng: box.lng,
        coinReward: box.coinReward,
        sponsorName: box.sponsorName,
        voucherBonus: box.voucherBonus,
        unlockStage: box.unlockStage,
        active: true,
        createdBy: safeUid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return boxes;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'treasure_boxes');
  }
}

export async function createTreasureBoxAdmin(params: {
  adminUid: string;
  title: string;
  description: string;
  city: string;
  tier: 'bronze' | 'golden' | 'vip';
  roundType: 'warmup' | 'riddle' | 'boss';
  lat: number;
  lng: number;
  coinReward: number;
  sponsorName: string;
  voucherBonus: string;
  unlockStage: number;
}): Promise<TreasureBox> {
  const boxId = generateSafeDocId('box');
  const safeUid = sanitizeId(params.adminUid);
  const payload = {
    title: params.title.trim().slice(0, 80),
    description: params.description.trim().slice(0, 240) || 'Community treasure drop.',
    city: params.city.trim().slice(0, 48),
    tier: params.tier,
    roundType: params.roundType,
    lat: Number(params.lat.toFixed(6)),
    lng: Number(params.lng.toFixed(6)),
    coinReward: Math.max(1, Math.min(500, Math.round(params.coinReward))),
    sponsorName: params.sponsorName.trim().slice(0, 80),
    voucherBonus: params.voucherBonus.trim().slice(0, 80),
    unlockStage: Math.max(1, Math.min(5, Math.round(params.unlockStage))),
    active: true,
    createdBy: safeUid,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'treasure_boxes', boxId), payload);
    return { id: boxId, ...payload, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `treasure_boxes/${boxId}`);
  }
}

export async function deleteTreasureBoxAdmin(boxId: string): Promise<void> {
  const safeId = sanitizeId(boxId);
  try {
    await deleteDoc(doc(db, 'treasure_boxes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `treasure_boxes/${safeId}`);
  }
}

export async function fetchAllPayoutsAdmin(): Promise<PayoutRequest[]> {
  try {
    const q = query(collection(db, 'payout_requests'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payout_requests');
  }
}

export async function updatePayoutStatusAdmin(reqId: string, status: 'sent' | 'rejected'): Promise<void> {
  const safeId = sanitizeId(reqId);
  try {
    await updateDoc(doc(db, 'payout_requests', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payout_requests/${safeId}`);
  }
}

export async function fetchAllSecurityAlertsAdmin(): Promise<SecurityAlert[]> {
  try {
    const q = query(collection(db, 'security_alerts'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityAlert, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'security_alerts');
  }
}

export async function resolveSecurityAlertAdmin(alertId: string): Promise<void> {
  const safeId = sanitizeId(alertId);
  try {
    await updateDoc(doc(db, 'security_alerts', safeId), { status: 'resolved' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `security_alerts/${safeId}`);
  }
}

export async function fetchMerchantRecord(uid: string): Promise<MerchantRecord | null> {
  const safeUid = sanitizeId(uid);
  try {
    const snap = await getDoc(doc(db, 'merchants', safeUid));
    return snap.exists() ? (snap.data() as MerchantRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `merchants/${safeUid}`);
  }
}

export async function fetchAllMerchantsAdmin(): Promise<MerchantRecord[]> {
  try {
    const q = query(collection(db, 'merchants'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MerchantRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'merchants');
  }
}

export async function upsertMerchantAdmin(params: { uid: string; shopName: string; pin: string }): Promise<MerchantRecord> {
  const safeUid = sanitizeId(params.uid);
  const pinHash = await sha512Hex(`LOOTOGALI_PIN:${safeUid}:${params.pin.trim()}`);
  const payload = {
    uid: safeUid,
    shopName: params.shopName.trim().slice(0, 80),
    pinHash,
    active: true,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'merchants', safeUid), payload);
    return { ...payload, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `merchants/${safeUid}`);
  }
}

export async function verifyAndRedeemVoucherMerchant(params: {
  code: string;
  verifierUid: string;
  pin?: string;
  isAdmin: boolean;
}): Promise<{ voucher: Voucher }> {
  const cleanCode = params.code.trim().toUpperCase();
  if (!/^LG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleanCode)) {
    throw new Error('Invalid code format. Expected LG-XXXX-XXXX.');
  }

  if (!params.isAdmin && params.pin) {
    const merchant = await fetchMerchantRecord(params.verifierUid);
    if (!merchant || !merchant.active) {
      throw new Error('Merchant account is not authorized.');
    }
    const candidateHash = await sha512Hex(`LOOTOGALI_PIN:${sanitizeId(params.verifierUid)}:${params.pin.trim()}`);
    if (candidateHash !== merchant.pinHash) {
      throw new Error('Incorrect merchant PIN.');
    }
  }

  try {
    const q = query(collection(db, 'vouchers'), where('code', '==', cleanCode), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('Voucher code not found.');
    }
    const vDoc = snap.docs[0];
    const data = vDoc.data() as Omit<Voucher, 'id'>;
    if (data.status === 'redeemed') {
      throw new Error('This voucher has already been redeemed (single-use lock).');
    }
    if (data.status !== 'active') {
      throw new Error('This voucher is expired or inactive.');
    }
    await updateDoc(doc(db, 'vouchers', vDoc.id), {
      status: 'redeemed',
      verifiedByUid: sanitizeId(params.verifierUid),
      redeemedAt: serverTimestamp(),
    });
    return {
      voucher: {
        id: vDoc.id,
        ...data,
        status: 'redeemed',
        verifiedByUid: sanitizeId(params.verifierUid),
        redeemedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('already been redeemed') ||
      error.message.includes('not found') ||
      error.message.includes('expired')
    )) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'vouchers');
  }
}

export async function fetchAllVouchersMerchant(): Promise<Voucher[]> {
  try {
    const q = query(collection(db, 'vouchers'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Voucher, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vouchers');
  }
}

// --- 7-Day Daily Check-In Streak ---

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function fetchDailyStreak(uid: string): Promise<DailyStreakRecord | null> {
  const safeUid = sanitizeId(uid);
  try {
    const snap = await getDoc(doc(db, 'players', safeUid, 'meta', 'streak'));
    return snap.exists() ? (snap.data() as DailyStreakRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${safeUid}/meta/streak`);
  }
}

export async function claimDailyStreakBonus(
  profile: PlayerProfile,
  current: DailyStreakRecord | null,
): Promise<{
  record: DailyStreakRecord;
  coinsEarned: number;
  newBalance: number;
  entryHash: string;
}> {
  const safeUid = sanitizeId(profile.uid);
  const today = getTodayIsoDate();
  if (current && current.lastCheckInDay === today) {
    throw new Error('Daily check-in already claimed today.');
  }

  const continued = current && current.lastCheckInDay === getYesterdayIsoDate();
  const nextStreakDay = continued ? (current.streakDays >= 7 ? 1 : current.streakDays + 1) : 1;
  const nextTotal = (current?.totalCheckIns ?? 0) + 1;
  const rewardDef = STREAK_REWARDS.find((r) => r.day === nextStreakDay) || STREAK_REWARDS[0];
  const coinsEarned = rewardDef.coins;
  const newBalance = profile.coins + coinsEarned;

  const entryHash = await computeLedgerHash({
    ownerId: safeUid,
    eventType: 'STREAK_BONUS',
    deltaCoins: coinsEarned,
    balanceAfter: newBalance,
    referenceId: `streak-${today}`,
    prevHash: profile.lastHash || GENESIS_HASH,
  });

  const ledgerId = generateSafeDocId('ldg');
  const streakPayload = {
    ownerId: safeUid,
    streakDays: nextStreakDay,
    lastCheckInDay: today,
    totalCheckIns: nextTotal,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'players', safeUid, 'meta', 'streak'), streakPayload);
    batch.update(doc(db, 'players', safeUid), {
      coins: newBalance,
      lastHash: entryHash,
      lastClaimAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'players', safeUid, 'ledger', ledgerId), {
      ownerId: safeUid,
      eventType: 'STREAK_BONUS',
      deltaCoins: coinsEarned,
      balanceAfter: newBalance,
      referenceId: `streak-${today}`,
      prevHash: profile.lastHash || GENESIS_HASH,
      entryHash,
      algorithm: 'SHA-512-HMAC-CHAIN',
      gpsVerified: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', safeUid), {
      uid: safeUid,
      displayName: profile.displayName,
      city: profile.city,
      stage: profile.stage,
      boxesOpened: profile.boxesOpened,
      coins: newBalance,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      record: {
        ownerId: safeUid,
        streakDays: nextStreakDay,
        lastCheckInDay: today,
        totalCheckIns: nextTotal,
        updatedAt: new Date().toISOString(),
      },
      coinsEarned,
      newBalance,
      entryHash,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players/${safeUid}/meta/streak`);
  }
}

// --- Clan Squads & Live Chat ---

export async function fetchClanSquads(): Promise<ClanSquad[]> {
  try {
    const q = query(collection(db, 'clans'), limit(25));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClanSquad, 'id'>) }));
    return list.sort((a, b) => b.weeklyScore - a.weeklyScore);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clans');
  }
}

export async function createClanSquad(params: {
  leader: PlayerProfile;
  name: string;
  city: string;
}): Promise<ClanSquad> {
  const clanId = generateSafeDocId('cln');
  const safeUid = sanitizeId(params.leader.uid);
  const cleanName = params.name.trim().slice(0, 48);
  if (cleanName.length < 2) {
    throw new Error('Clan name must be at least 2 characters.');
  }
  const payload = {
    name: cleanName,
    city: params.city.trim().slice(0, 48) || 'Karachi',
    leaderUid: safeUid,
    leaderName: params.leader.displayName.slice(0, 60),
    memberCount: 1,
    weeklyScore: 0,
    bossDamage: 0,
    bossTarget: 2500,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'clans', clanId), payload);
    return { id: clanId, ...payload, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clans/${clanId}`);
  }
}

export async function joinClanSquad(clanId: string, currentMembers: number): Promise<void> {
  const safeId = sanitizeId(clanId);
  try {
    await updateDoc(doc(db, 'clans', safeId), {
      memberCount: Math.min(500, currentMembers + 1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clans/${safeId}`);
  }
}

export async function contributeClanRaidDamage(
  clan: ClanSquad,
  damage: number,
): Promise<{ weeklyScore: number; bossDamage: number }> {
  const safeId = sanitizeId(clan.id);
  const bounded = Math.max(1, Math.min(500, Math.round(damage)));
  const nextScore = clan.weeklyScore + bounded;
  const nextDamage = Math.min(clan.bossTarget, clan.bossDamage + bounded);
  try {
    await updateDoc(doc(db, 'clans', safeId), {
      weeklyScore: nextScore,
      bossDamage: nextDamage,
    });
    return { weeklyScore: nextScore, bossDamage: nextDamage };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clans/${safeId}`);
  }
}

export function subscribeClanMessages(
  clanId: string,
  onMessages: (msgs: ClanMessage[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const safeId = sanitizeId(clanId);
  const q = query(
    collection(db, 'clans', safeId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClanMessage, 'id'>),
      }));
      onMessages(msgs);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export async function sendClanMessage(params: {
  clanId: string;
  profile: PlayerProfile;
  text: string;
}): Promise<void> {
  const safeClanId = sanitizeId(params.clanId);
  const safeUid = sanitizeId(params.profile.uid);
  const cleanText = params.text.trim().slice(0, 280);
  if (!cleanText) return;
  const msgId = generateSafeDocId('msg');
  try {
    await setDoc(doc(db, 'clans', safeClanId, 'messages', msgId), {
      clanId: safeClanId,
      senderUid: safeUid,
      senderName: params.profile.displayName.slice(0, 60),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clans/${safeClanId}/messages/${msgId}`);
  }
}

