# LootoGali Security Specification & Dirty Dozen Payloads

## Data Invariants
1. A player cannot create a profile with pre-minted coins, cash, elevated role, or unlocked Stage 5 privileges.
2. No player may set their own `role` or `isLocked` flag, nor decrement their own `securityFlags` count.
3. Coin ledger entries (`/players/{uid}/ledger/{entryId}`) and box claim receipts (`/players/{uid}/claims/{boxId}`) are strictly append-only (`update` and `delete` denied).
4. A single treasure box cannot be claimed twice by the same player (`!exists` gate on `claims/{boxId}`).
5. Vouchers (`LG-XXXX-XXXX`) enforce terminal state locking: once `status` transitions from `active` to `redeemed` by a verified merchant or admin, it cannot revert.
6. Public leaderboard documents never store PII (email, phone, recipient references, or security hashes).
7. Admin email bootstrapping strictly requires `request.auth.token.email_verified == true`.
8. Every write validates server time (`request.time`), strict key allowlists (`hasAll` + `hasOnly`), string `.size()` limits, and `isValidId()` on single-document path IDs.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Coin Mint on Register**: `POST /players/{uid}` with `{ coins: 999999, stage: 5 }`.
2. **Self-Admin Escalation**: `POST /players/{uid}` with `{ role: "admin" }`.
3. **Shadow Ghost Field**: `POST /players/{uid}` with `{ isVerified: true, bonusMultiplier: 100 }`.
4. **Infinite Coin Update**: `PATCH /players/{uid}` increasing `coins` by `+50000` in one write.
5. **Clear Security Flags**: `PATCH /players/{uid}` lowering `securityFlags` from `3` to `0`.
6. **Spoofed Unverified Admin Email**: Auth token `{ email: "luxeverse77@gmail.com", email_verified: false }` creating a `/treasure_boxes/{id}` doc.
7. **Ledger Erasure / Tamper**: `DELETE /players/{uid}/ledger/{entryId}` by the owning player.
8. **Duplicate Box Claim**: `POST /players/{uid}/claims/{existingBoxId}` claiming the same box twice.
9. **Voucher Reactivation**: `PATCH /vouchers/{id}` setting `status: "active"` after `status == "redeemed"`.
10. **Payout Self-Approval**: Player running `PATCH /payout_requests/{id}` setting `status: "sent"`.
11. **Malformed Voucher / Oversized ID**: `POST /vouchers/{1500_char_id}` or `code: "FAKE"`.
12. **Blanket Query Scraping**: Non-admin running `LIST /players` or `LIST /payout_requests` without `ownerId == request.auth.uid`.
