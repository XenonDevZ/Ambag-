/**
 * firebase_points.js
 * Ambag+ — Contribution Points (CP) writer
 * Path: app/lib/firebase_points.js   ← canonical location
 *
 * HOW IT WORKS:
 *   1. Reads current points before the write (for tier-up / tier-down detection)
 *   2. Uses increment() to atomically add or subtract points — no race condition
 *   3. Computes tier + sub-rank fields from the known new total and writes them
 *
 * WHY NOT runTransaction:
 *   Transactions use optimistic locking (currentDocument.updateTime). If anything
 *   else writes to the user doc between the transaction's read and write — including
 *   Firestore's own onSnapshot listeners triggering re-renders — the precondition
 *   fails and the SDK retries endlessly, causing an exponential point loop.
 *
 * DEDUPLICATION:
 *   A short-lived in-memory map prevents the same uid+action from firing twice
 *   within 2 seconds. This catches React StrictMode double-invokes and any
 *   accidental double-calls from re-renders.
 *   Awards and deductions use separate key prefixes ("award:" vs "deduct:") so
 *   a deletion immediately after a post never gets blocked by the creation award.
 *
 * POST DELETION DEDUCTION:
 *   When a user deletes their own post, deductPostCreationPoints() reverses the
 *   exact CP that was awarded at creation time. Points are floored at 0 so a user
 *   can never go negative. This removes the incentive to spam-post for CP.
 *
 * BADGE PERSISTENCE:
 *   markBadgeShownInFirestore(uid, badgeId) appends a badge/tier id to the user's
 *   `shownBadgeIds` array in Firestore using arrayUnion. This is the permanent,
 *   cross-session, cross-device record that a badge was already shown. The feed
 *   page checks this before ever displaying a badge modal.
 *
 * STORED FIELDS (written on every award / deduction):
 *   points        — running CP total (incremented/decremented atomically)
 *   tier          — current major StatusTier object
 *   nextTier      — next major StatusTier object (null if at max)
 *   tierIndex     — 0-based index into STATUS_TIERS
 *   subRank       — current SubRank object (label, tierId, minPoints, etc.)
 *   tierProgress  — 0–100 progress within the current *sub-rank* range
 *   pointsToNext  — CP needed to reach the next *sub-rank* (0 if at max)
 *
 * Usage:
 *   import { awardPoints, awardPostCreationPoints,
 *            deductPoints, deductPostCreationPoints,
 *            markBadgeShownInFirestore } from '@/app/lib/firebase_points';
 *
 *   // Award on post create:
 *   const result = await awardPostCreationPoints(uid, mediaItems);
 *   if (result.tieredUp)    showBadgeModal(result.newTier);
 *   if (result.subRankedUp) showSubRankToast(result.newSubRank);
 *
 *   // Deduct on post delete (call after deleteDoc succeeds):
 *   await deductPostCreationPoints(uid, mediaItems);
 *
 *   // Mark a badge as permanently shown (call before displaying the modal):
 *   await markBadgeShownInFirestore(uid, 'spark');
 */

import { db } from '@/app/lib/firebase';
import { doc, updateDoc, increment, getDoc, arrayUnion } from 'firebase/firestore';
import {
  ACTION_POINTS,
  getCurrentTierIndex,
  STATUS_TIERS,
  checkTierUp,
  checkSubRankUp,
  getCurrentSubRank,
  getSubRankProgressPercent,
  getPointsToNextSubRank,
} from '@/app/utils/pointing_system';

// ─── Deduplication guard ──────────────────────────────────────────────────────
const _recentAwards = new Map();
const DEDUPE_TTL_MS = 2000;

function isDuplicate(uid, key) {
  const mapKey = `${uid}:${key}`;
  const last   = _recentAwards.get(mapKey);
  if (last && Date.now() - last < DEDUPE_TTL_MS) return true;
  _recentAwards.set(mapKey, Date.now());
  for (const [k, t] of _recentAwards) {
    if (Date.now() - t > DEDUPE_TTL_MS * 10) _recentAwards.delete(k);
  }
  return false;
}

// ─── Badge persistence ────────────────────────────────────────────────────────

/**
 * Permanently records that a badge has been shown to a user by appending its
 * id to `shownBadgeIds` in Firestore using arrayUnion (idempotent — safe to
 * call multiple times). This persists across sessions, devices, and re-logins.
 *
 * Call this BEFORE displaying the modal so that even if the user force-closes
 * the app before dismissing, the badge is never re-shown.
 *
 * @param {string} uid     - Firestore user document ID
 * @param {string} badgeId - The tier/badge id (e.g. 'spark', 'ember', 'blaze')
 * @returns {Promise<void>}
 */
export async function markBadgeShownInFirestore(uid, badgeId) {
  if (!uid || !badgeId) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      shownBadgeIds: arrayUnion(badgeId),
    });
  } catch (err) {
    // Non-fatal — log but don't rethrow. The in-memory session guard in
    // feed_page still prevents double-showing within the current session.
    console.error('[markBadgeShownInFirestore] Failed to persist badge:', err.message);
  }
}

// ─── Shared metadata writer ───────────────────────────────────────────────────

async function _writeTierMetadata(userRef, rawPointsAfter) {
  const pointsAfter  = Math.max(0, rawPointsAfter);
  const tierIndex    = getCurrentTierIndex(pointsAfter);
  const tier         = STATUS_TIERS[tierIndex];
  const nextTier     = STATUS_TIERS[tierIndex + 1] ?? null;
  const subRank      = getCurrentSubRank(pointsAfter);
  const tierProgress = getSubRankProgressPercent(pointsAfter);
  const pointsToNext = getPointsToNextSubRank(pointsAfter);

  await updateDoc(userRef, {
    tier,
    nextTier,
    tierIndex,
    subRank,
    tierProgress,
    pointsToNext,
  });
}

// ─── Core award writer ────────────────────────────────────────────────────────

/**
 * Awards points to a user for a named action and updates their tier + sub-rank fields.
 *
 * @param {string}  uid         - Firestore user document ID
 * @param {string}  action      - Key from ACTION_POINTS (e.g. 'LIKE', 'COMMENT', 'TEXT_POST')
 * @param {number}  [customPts] - Override the default point value (optional)
 * @returns {Promise<{
 *   ok:          boolean,
 *   awarded:     number,
 *   newPoints:   number,
 *   tieredUp:    boolean,
 *   newTier:     import('@/app/utils/status_tiers').StatusTier | null,
 *   subRankedUp: boolean,
 *   newSubRank:  import('@/app/utils/status_tiers').SubRank | null,
 *   error?:      string,
 * }>}
 */
export async function awardPoints(uid, action, customPts) {
  if (!uid) {
    return { ok: false, awarded: 0, newPoints: 0, tieredUp: false, newTier: null, subRankedUp: false, newSubRank: null, error: 'No uid provided' };
  }

  const pts = customPts ?? ACTION_POINTS[action?.toUpperCase()];
  if (pts === undefined) {
    console.warn(`[awardPoints] Unknown action: "${action}"`);
    return { ok: false, awarded: 0, newPoints: 0, tieredUp: false, newTier: null, subRankedUp: false, newSubRank: null, error: `Unknown action: ${action}` };
  }

  if (isDuplicate(uid, `award:${action}`)) {
    console.warn(`[awardPoints] Deduplicated "${action}" for ${uid} — skipping.`);
    return { ok: false, awarded: 0, newPoints: 0, tieredUp: false, newTier: null, subRankedUp: false, newSubRank: null, error: 'Deduplicated' };
  }

  try {
    const userRef = doc(db, 'users', uid);

    const snapshotBefore = await getDoc(userRef);
    if (!snapshotBefore.exists()) {
      return { ok: false, awarded: 0, newPoints: 0, tieredUp: false, newTier: null, subRankedUp: false, newSubRank: null, error: 'User doc not found' };
    }
    const pointsBefore = snapshotBefore.data().points ?? 0;
    const pointsAfter  = pointsBefore + pts;

    await updateDoc(userRef, { points: increment(pts) });
    await _writeTierMetadata(userRef, pointsAfter);

    const tieredUp    = checkTierUp(pointsBefore, pointsAfter);
    const subRankedUp = checkSubRankUp(pointsBefore, pointsAfter);

    return {
      ok:          true,
      awarded:     pts,
      newPoints:   pointsAfter,
      tieredUp:    !!tieredUp,
      newTier:     tieredUp    ?? null,
      subRankedUp: !!subRankedUp,
      newSubRank:  subRankedUp ?? null,
    };

  } catch (err) {
    console.error('[awardPoints] Firestore write failed:', err.message);
    return {
      ok:          false,
      awarded:     0,
      newPoints:   0,
      tieredUp:    false,
      newTier:     null,
      subRankedUp: false,
      newSubRank:  null,
      error:       err.message,
    };
  }
}

/**
 * Awards points for post creation based on the media content of the post.
 *
 * @param {string}   uid        - Firestore user document ID
 * @param {object[]} mediaItems - Post's mediaItems array (may be empty)
 * @returns {Promise<ReturnType<typeof awardPoints>>}
 */
export async function awardPostCreationPoints(uid, mediaItems = []) {
  const hasVideo = mediaItems.some(m => (m.mimeType ?? '').startsWith('video/'));
  const hasImage = mediaItems.some(m => (m.mimeType ?? '').startsWith('image/'));

  const action = hasVideo ? 'VIDEO_POST' : hasImage ? 'PHOTO_POST' : 'TEXT_POST';
  return awardPoints(uid, action);
}

// ─── Core deduct writer ───────────────────────────────────────────────────────

/**
 * Deducts points from a user for a named action. Points are floored at 0.
 *
 * @param {string}  uid         - Firestore user document ID
 * @param {string}  action      - Key from ACTION_POINTS
 * @param {number}  [customPts] - Override the default point value (optional)
 * @returns {Promise<{
 *   ok:            boolean,
 *   deducted:      number,
 *   newPoints:     number,
 *   tieredDown:    boolean,
 *   newTier:       import('@/app/utils/status_tiers').StatusTier | null,
 *   subRankedDown: boolean,
 *   newSubRank:    import('@/app/utils/status_tiers').SubRank | null,
 *   error?:        string,
 * }>}
 */
export async function deductPoints(uid, action, customPts) {
  if (!uid) {
    return { ok: false, deducted: 0, newPoints: 0, tieredDown: false, newTier: null, subRankedDown: false, newSubRank: null, error: 'No uid provided' };
  }

  const pts = customPts ?? ACTION_POINTS[action?.toUpperCase()];
  if (pts === undefined) {
    console.warn(`[deductPoints] Unknown action: "${action}"`);
    return { ok: false, deducted: 0, newPoints: 0, tieredDown: false, newTier: null, subRankedDown: false, newSubRank: null, error: `Unknown action: ${action}` };
  }

  if (isDuplicate(uid, `deduct:${action}`)) {
    console.warn(`[deductPoints] Deduplicated deduction "${action}" for ${uid} — skipping.`);
    return { ok: false, deducted: 0, newPoints: 0, tieredDown: false, newTier: null, subRankedDown: false, newSubRank: null, error: 'Deduplicated' };
  }

  try {
    const userRef = doc(db, 'users', uid);

    const snapshotBefore = await getDoc(userRef);
    if (!snapshotBefore.exists()) {
      return { ok: false, deducted: 0, newPoints: 0, tieredDown: false, newTier: null, subRankedDown: false, newSubRank: null, error: 'User doc not found' };
    }
    const pointsBefore    = snapshotBefore.data().points ?? 0;
    const actualDeduction = Math.min(pts, pointsBefore);
    const pointsAfter     = pointsBefore - actualDeduction;

    await updateDoc(userRef, { points: increment(-actualDeduction) });
    await _writeTierMetadata(userRef, pointsAfter);

    const tierIndexBefore = getCurrentTierIndex(pointsBefore);
    const tierIndexAfter  = getCurrentTierIndex(pointsAfter);
    const tieredDown      = tierIndexAfter < tierIndexBefore;
    const newTier         = tieredDown ? STATUS_TIERS[tierIndexAfter] : null;

    const subRankBefore   = getCurrentSubRank(pointsBefore);
    const subRankAfter    = getCurrentSubRank(pointsAfter);
    const subRankedDown   = subRankAfter.minPoints !== subRankBefore.minPoints;
    const newSubRank      = subRankedDown ? subRankAfter : null;

    return {
      ok:            true,
      deducted:      actualDeduction,
      newPoints:     pointsAfter,
      tieredDown,
      newTier,
      subRankedDown,
      newSubRank,
    };

  } catch (err) {
    console.error('[deductPoints] Firestore write failed:', err.message);
    return {
      ok:            false,
      deducted:      0,
      newPoints:     0,
      tieredDown:    false,
      newTier:       null,
      subRankedDown: false,
      newSubRank:    null,
      error:         err.message,
    };
  }
}

/**
 * Deducts the points originally awarded for creating a post.
 * Call this immediately AFTER the post document is successfully deleted.
 *
 * @param {string}   uid        - Firestore user document ID (must be the post author)
 * @param {object[]} mediaItems - Post's mediaItems array (same array used at creation)
 * @returns {Promise<ReturnType<typeof deductPoints>>}
 */
export async function deductPostCreationPoints(uid, mediaItems = []) {
  const hasVideo = mediaItems.some(m => (m.mimeType ?? '').startsWith('video/'));
  const hasImage = mediaItems.some(m => (m.mimeType ?? '').startsWith('image/'));

  const action = hasVideo ? 'VIDEO_POST' : hasImage ? 'PHOTO_POST' : 'TEXT_POST';
  return deductPoints(uid, action);
}