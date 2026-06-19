/**
 * upload_rate_limiter.js
 * app/lib/upload_rate_limiter.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * Tracks per-user daily upload counts in Firestore via the Admin SDK.
 * Limits reset automatically at midnight (UTC date string as doc ID).
 *
 * Firestore structure:
 *   uploadLimits/
 *     {uid}/
 *       daily/
 *         {YYYY-MM-DD}/
 *           images: number
 *           videos: number
 *           updatedAt: Timestamp
 *
 * Daily limits:
 *   Images : 5
 *   Videos : 3
 *
 * NOTE: Firebase Admin SDK uses method-style API on the db instance,
 * NOT the modular named-function style of the client SDK.
 * e.g.  db.doc(path).get()   NOT  getDoc(doc(db, path))
 */

import { getAdminApp } from '@/app/lib/firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

// ── Limits ────────────────────────────────────────────────────────────────────
export const DAILY_LIMITS = {
  images: 5,
  videos: 3,
};

// ── ⚠️ TESTING FLAG ───────────────────────────────────────────────────────────
// Set to true to disable rate limiting during development/testing.
// Flip back to false before deploying to production.
const RATE_LIMITING_DISABLED = true;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns today's date as a UTC string — used as the Firestore doc ID. */
function todayUTC() {
  return new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'
}

/** Returns the Admin Firestore instance. */
function getDB() {
  return getFirestore(getAdminApp());
}

/**
 * Returns the Firestore DocumentReference for a user's quota today.
 * Uses the Admin SDK method-style API: db.collection().doc()
 */
function quotaRef(uid) {
  return getDB()
    .collection('uploadLimits')
    .doc(uid)
    .collection('daily')
    .doc(todayUTC());
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Checks whether a user is within their daily upload limit.
 *
 * @param {string}            uid
 * @param {'images'|'videos'} mediaType
 * @returns {Promise<{ allowed: boolean, used: number, limit: number, remaining: number }>}
 */
export async function checkUploadLimit(uid, mediaType) {
  if (RATE_LIMITING_DISABLED) {
    console.warn(`[upload_rate_limiter] ⚠️ Rate limiting DISABLED — allowing ${mediaType} upload for uid=${uid}`);
    return { allowed: true, used: 0, limit: DAILY_LIMITS[mediaType], remaining: DAILY_LIMITS[mediaType] };
  }

  const limit = DAILY_LIMITS[mediaType];
  const snap  = await quotaRef(uid).get();
  const used  = snap.exists ? (snap.data()[mediaType] ?? 0) : 0;

  return {
    allowed:   used < limit,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

/**
 * Increments the upload counter after a confirmed successful upload.
 * Only call this once Cloudinary has confirmed the asset is in content/.
 *
 * @param {string}            uid
 * @param {'images'|'videos'} mediaType
 */
export async function incrementUploadCount(uid, mediaType) {
  if (RATE_LIMITING_DISABLED) {
    console.warn(`[upload_rate_limiter] ⚠️ Rate limiting DISABLED — skipping increment for ${mediaType}, uid=${uid}`);
    return;
  }

  const ref  = quotaRef(uid);
  const snap = await ref.get();

  if (snap.exists) {
    await ref.update({
      [mediaType]: FieldValue.increment(1),
      updatedAt:   FieldValue.serverTimestamp(),
    });
  } else {
    // First upload of the day — create the document
    await ref.set({
      images:    mediaType === 'images' ? 1 : 0,
      videos:    mediaType === 'videos' ? 1 : 0,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
}

/**
 * Returns the full quota snapshot for a user today.
 * Used to send remaining counts back to the client UI.
 *
 * @param {string} uid
 * @returns {Promise<{
 *   images: { used: number, limit: number, remaining: number },
 *   videos: { used: number, limit: number, remaining: number },
 * }>}
 */
export async function getUserQuota(uid) {
  if (RATE_LIMITING_DISABLED) {
    return {
      images: { used: 0, limit: DAILY_LIMITS.images, remaining: DAILY_LIMITS.images },
      videos: { used: 0, limit: DAILY_LIMITS.videos, remaining: DAILY_LIMITS.videos },
    };
  }

  const snap = await quotaRef(uid).get();
  const data = snap.exists ? snap.data() : {};

  return {
    images: {
      used:      data.images ?? 0,
      limit:     DAILY_LIMITS.images,
      remaining: Math.max(0, DAILY_LIMITS.images - (data.images ?? 0)),
    },
    videos: {
      used:      data.videos ?? 0,
      limit:     DAILY_LIMITS.videos,
      remaining: Math.max(0, DAILY_LIMITS.videos - (data.videos ?? 0)),
    },
  };
}