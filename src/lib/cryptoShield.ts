import type { LedgerEntry } from '../types';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(buffer: ArrayBuffer | Uint8Array): string {
  const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Quantum-resistant 512-bit cryptographic digest via Web Crypto SHA-512.
 * Under Grover's quantum search algorithm, SHA-512 preserves ~256 bits of pre-image resistance.
 */
export async function sha512Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-512', data);
  return bytesToHex(digest);
}

/**
 * HMAC-SHA512 integrity seal for tamper-evident ledger chaining and vouchers.
 */
export async function computeLedgerHash(payload: {
  ownerId: string;
  eventType: string;
  deltaCoins: number;
  balanceAfter: number;
  referenceId: string;
  prevHash: string;
}): Promise<string> {
  const canonical = [
    payload.ownerId,
    payload.eventType,
    String(payload.deltaCoins),
    String(payload.balanceAfter),
    payload.referenceId,
    payload.prevHash,
    'LOOTOGALI_PQC_V1',
  ].join('|');

  const keyMaterial = new TextEncoder().encode(`lg-chain-seal:${payload.ownerId}:${payload.prevHash.slice(0, 32)}`);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(canonical));
  return bytesToHex(sig);
}

/**
 * Generates a CSPRNG single-use voucher code matching ^LG-[A-Z0-9]{4}-[A-Z0-9]{4}$.
 */
export function generateVoucherCode(): string {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  const part1 = Array.from(buf.slice(0, 4))
    .map((b) => ALPHABET[b % ALPHABET.length])
    .join('');
  const part2 = Array.from(buf.slice(4, 8))
    .map((b) => ALPHABET[b % ALPHABET.length])
    .join('');
  return `LG-${part1}-${part2}`;
}

/**
 * Generates a player referral code matching ^LG-[A-Z0-9]{4,12}$.
 */
export function generateReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
  const buf = new Uint8Array(2);
  crypto.getRandomValues(buf);
  const suffix = Array.from(buf)
    .map((b) => ALPHABET[b % ALPHABET.length])
    .join('');
  const body = (clean + suffix).slice(0, 8).padEnd(6, '7');
  return `LG-${body}`;
}

/**
 * Computes a cryptographic voucher integrity seal (SHA-512 hex).
 */
export async function computeVoucherSeal(params: {
  ownerId: string;
  code: string;
  itemId: string;
  coinCost: number;
}): Promise<string> {
  const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  return sha512Hex(`${params.ownerId}|${params.code}|${params.itemId}|${params.coinCost}|${nonce}`);
}

/**
 * Generates a random valid Firestore document ID safe for isValidId().
 */
export function generateSafeDocId(prefix: string): string {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  return `${prefix}_${bytesToHex(buf)}`;
}

/**
 * Audits an ordered (oldest -> newest) chain of ledger entries by recomputing every HMAC-SHA512 link.
 */
export async function verifyLedgerChain(entries: LedgerEntry[]): Promise<{
  verified: boolean;
  checkedCount: number;
  brokenAtId?: string;
  headHash: string;
}> {
  if (entries.length === 0) {
    return { verified: true, checkedCount: 0, headHash: 'GENESIS_LOOTOGALI_SHA512' };
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (i > 0 && entry.prevHash !== entries[i - 1].entryHash) {
      return {
        verified: false,
        checkedCount: i + 1,
        brokenAtId: entry.id || entry.referenceId,
        headHash: entry.entryHash,
      };
    }
    const recomputed = await computeLedgerHash({
      ownerId: entry.ownerId,
      eventType: entry.eventType,
      deltaCoins: entry.deltaCoins,
      balanceAfter: entry.balanceAfter,
      referenceId: entry.referenceId,
      prevHash: entry.prevHash,
    });
    if (recomputed !== entry.entryHash) {
      return {
        verified: false,
        checkedCount: i + 1,
        brokenAtId: entry.id || entry.referenceId,
        headHash: entry.entryHash,
      };
    }
  }

  return {
    verified: true,
    checkedCount: entries.length,
    headHash: entries[entries.length - 1].entryHash,
  };
}
