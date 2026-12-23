import crypto from 'node:crypto';

interface VerifyRequestBody {
  uid: string;
  boxId: string;
  boxLat: number;
  boxLng: number;
  playerLat: number;
  playerLng: number;
  prevLat?: number;
  prevLng?: number;
  prevTimestampMs?: number;
  timestampMs: number;
  coinsRequested: number;
}

const MAX_CLAIM_RADIUS_METERS = 35;
const MAX_SPEED_KMH = 65;
const MAX_CLOCK_SKEW_MS = 120_000;

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function handler(event: { httpMethod: string; body?: string | null }) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ ok: false, error: 'Method not allowed' }),
    };
  }

  let body: VerifyRequestBody;
  try {
    body = JSON.parse(event.body || '{}') as VerifyRequestBody;
  } catch {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ ok: false, error: 'Invalid JSON payload' }),
    };
  }

  const validCoords =
    Number.isFinite(body.boxLat) &&
    Number.isFinite(body.boxLng) &&
    Number.isFinite(body.playerLat) &&
    Number.isFinite(body.playerLng) &&
    Math.abs(body.boxLat) <= 90 &&
    Math.abs(body.playerLat) <= 90 &&
    Math.abs(body.boxLng) <= 180 &&
    Math.abs(body.playerLng) <= 180;

  if (!body.uid || !body.boxId || !validCoords) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ ok: false, error: 'Missing or invalid claim fields' }),
    };
  }

  const now = Date.now();
  if (!Number.isFinite(body.timestampMs) || Math.abs(now - body.timestampMs) > MAX_CLOCK_SKEW_MS) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ ok: false, code: 'CLOCK_SKEW', error: 'Claim timestamp expired' }),
    };
  }

  const distanceMeters = haversineMeters(
    body.playerLat,
    body.playerLng,
    body.boxLat,
    body.boxLng,
  );

  if (distanceMeters > MAX_CLAIM_RADIUS_METERS) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({
        ok: false,
        code: 'OUT_OF_RANGE',
        distanceMeters: Math.round(distanceMeters),
        error: 'Player is outside the 35m GPS claim lock.',
      }),
    };
  }

  if (
    Number.isFinite(body.prevLat) &&
    Number.isFinite(body.prevLng) &&
    Number.isFinite(body.prevTimestampMs) &&
    body.timestampMs > (body.prevTimestampMs as number)
  ) {
    const movedMeters = haversineMeters(
      body.prevLat as number,
      body.prevLng as number,
      body.playerLat,
      body.playerLng,
    );
    const hours = (body.timestampMs - (body.prevTimestampMs as number)) / 3_600_000;
    const speedKmh = hours > 0 ? movedMeters / 1000 / hours : 0;
    if (movedMeters > 100 && speedKmh > MAX_SPEED_KMH) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({
          ok: false,
          code: 'GPS_TELEPORT',
          speedKmh: Math.round(speedKmh),
          error: 'Impossible travel speed detected by server anti-cheat.',
        }),
      };
    }
  }

  const coins = Math.max(1, Math.min(500, Math.round(Number(body.coinsRequested) || 0)));
  const secret = process.env.VERIFY_HMAC_SECRET || crypto.randomBytes(32).toString('hex');
  const ephemeral = !process.env.VERIFY_HMAC_SECRET;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payloadStr = `${body.uid}|${body.boxId}|${coins}|${Math.round(distanceMeters)}|${now}|${nonce}`;
  const signature = crypto.createHmac('sha512', secret).update(payloadStr).digest('hex');

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      ok: true,
      distanceMeters: Math.round(distanceMeters * 10) / 10,
      coinsApproved: coins,
      verifiedAt: new Date(now).toISOString(),
      nonce,
      signature,
      ephemeralKeyWarning: ephemeral,
    }),
  };
}
