/**
 * streak_tracker.js
 * Ambag+ — Daily Streak Tracker
 * Path: app/utils/streak_tracker.js
 *
 * OVERVIEW:
 *   Tracks a user's daily contribution streak. A streak increments once per
 *   calendar day (UTC) when the user performs any qualifying interaction:
 *     • Creating a regular post (contribution)
 *     • Completing a daily task (task post)
 *     • Joining or creating a story trend
 *     • Submitting a challenge entry
 *
 *   Non-qualifying interactions (browsing, reacting, commenting, boosting,
 *   sharing) do NOT increment the streak.
 *
 * ANTI-SPAM:
 *   The last streak date is stored in Firestore as `lastStreakDate` (UTC date
 *   string "YYYY-MM-DD"). Before incrementing, we compare today's UTC date
 *   against `lastStreakDate`. If they match, the call is a no-op and returns
 *   { incremented: false }. A short in-memory deduplication map (TTL 5 s)
 *   also prevents React StrictMode double-invokes.
 *
 * STREAK STAGES:
 *   Stage 1  —   0–3 days   — /assets/streaks/stage_one.png
 *   Stage 2  —  4–15 days   — /assets/streaks/stage_two.png
 *   Stage 3  — 16–50 days   — /assets/streaks/stage_three.png
 *   Stage 4  — 51–120 days  — /assets/streaks/stage_four.png
 *   Stage 5  — 121–365 days — /assets/streaks/stage_five.png
 *   (Streak resets to 0 after 365 days or if the user misses a day.)
 *
 * BREAK DETECTION:
 *   On every qualifying interaction we also check whether the user missed
 *   yesterday. If `lastStreakDate` is older than yesterday (UTC), the streak
 *   is reset to 1 (today counts as day 1) before updating Firestore.
 *
 * STORED FIELDS (written on every increment):
 *   streaks         — current streak day count
 *   lastStreakDate  — "YYYY-MM-DD" UTC string of the last streak increment
 *   streakStage     — 1–5 numeric stage derived from streaks
 *   streakStageSrc  — resolved asset path for the stage image
 *
 * EXPORTS:
 *   STREAK_STAGES          — array of stage metadata objects
 *   getStreakStage(days)   — returns the stage object for a given day count
 *   incrementStreak(uid)   — main call; resolves after Firestore write
 *   getStreakInfo(uid)     — reads current streak info without modifying it
 */

import { db }                             from '@/app/lib/firebase';
import { doc, getDoc, updateDoc }         from 'firebase/firestore';

// ─── Stage definitions ────────────────────────────────────────────────────────

/**
 * @typedef {Object} StreakStage
 * @property {number} stage        - 1-indexed stage number
 * @property {string} label        - Human-readable stage name
 * @property {string} src          - Asset path for the badge image
 * @property {number} minDays      - Minimum days (inclusive) to reach this stage
 * @property {number} maxDays      - Maximum days (inclusive) for this stage
 * @property {string} description  - Short motivational description
 * @property {string} accentColor  - Hex colour used in UI accents for this stage
 */

/** @type {StreakStage[]} */
export const STREAK_STAGES = [
  {
    stage:       1,
    label:       'Spark',
    src:         '/assets/streaks/stage_one.png',
    minDays:     0,
    maxDays:     3,
    description: 'You\'re just getting started — keep it up!',
    accentColor: '#94a3b8',
  },
  {
    stage:       2,
    label:       'Flame',
    src:         '/assets/streaks/stage_two.png',
    minDays:     4,
    maxDays:     15,
    description: 'A steady flame — your habits are forming.',
    accentColor: '#f97316',
  },
  {
    stage:       3,
    label:       'Blaze',
    src:         '/assets/streaks/stage_three.png',
    minDays:     16,
    maxDays:     50,
    description: 'A roaring blaze — you\'re on fire!',
    accentColor: '#ef4444',
  },
  {
    stage:       4,
    label:       'Inferno',
    src:         '/assets/streaks/stage_four.png',
    minDays:     51,
    maxDays:     120,
    description: 'An unstoppable inferno — legendary consistency.',
    accentColor: '#a855f7',
  },
  {
    stage:       5,
    label:       'Solar',
    src:         '/assets/streaks/stage_five.png',
    minDays:     121,
    maxDays:     365,
    description: 'Solar-powered dedication — you inspire everyone.',
    accentColor: '#eab308',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns today's date as a "YYYY-MM-DD" UTC string.
 * @returns {string}
 */
function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns yesterday's date as a "YYYY-MM-DD" UTC string.
 * @returns {string}
 */
function yesterdayUTC() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Returns the StreakStage object for a given streak day count.
 * @param {number} days
 * @returns {StreakStage}
 */
export function getStreakStage(days) {
  // Iterate in reverse so we match the highest applicable stage first.
  for (let i = STREAK_STAGES.length - 1; i >= 0; i--) {
    if (days >= STREAK_STAGES[i].minDays) return STREAK_STAGES[i];
  }
  return STREAK_STAGES[0];
}

// ─── In-memory deduplication guard ───────────────────────────────────────────

const _recentIncrements = new Map();
const DEDUPE_TTL_MS     = 5_000;

function isDuplicate(uid) {
  const last = _recentIncrements.get(uid);
  if (last && Date.now() - last < DEDUPE_TTL_MS) return true;
  _recentIncrements.set(uid, Date.now());
  // Prune stale entries
  for (const [k, t] of _recentIncrements) {
    if (Date.now() - t > DEDUPE_TTL_MS * 10) _recentIncrements.delete(k);
  }
  return false;
}

// ─── Main export: incrementStreak ────────────────────────────────────────────

/**
 * Attempts to increment the user's daily streak.
 *
 * Call this from any qualifying user interaction:
 *   • Post / task submission   → after addDoc succeeds
 *   • Story trend join/create  → after the story is saved to Firestore
 *   • Challenge entry submit   → after submitChallengeEntry resolves ok
 *
 * @param {string} uid - Firestore user document ID
 * @returns {Promise<{
 *   ok:          boolean,
 *   incremented: boolean,          // false if already incremented today
 *   streaks:     number,           // new streak count
 *   wasReset:    boolean,          // true if a missed-day reset occurred
 *   stage:       StreakStage,      // current stage after update
 *   stagedUp:    boolean,          // true if stage increased this call
 *   error?:      string,
 * }>}
 */
export async function incrementStreak(uid) {
  if (!uid) {
    return { ok: false, incremented: false, streaks: 0, wasReset: false, stage: STREAK_STAGES[0], stagedUp: false, error: 'No uid provided' };
  }

  // In-memory dedup (catches StrictMode double-invokes)
  if (isDuplicate(uid)) {
    return { ok: false, incremented: false, streaks: 0, wasReset: false, stage: STREAK_STAGES[0], stagedUp: false, error: 'Deduplicated' };
  }

  try {
    const userRef  = doc(db, 'users', uid);
    const snap     = await getDoc(userRef);

    if (!snap.exists()) {
      return { ok: false, incremented: false, streaks: 0, wasReset: false, stage: STREAK_STAGES[0], stagedUp: false, error: 'User doc not found' };
    }

    const data           = snap.data();
    const today          = todayUTC();
    const yesterday      = yesterdayUTC();
    const lastDate       = data.lastStreakDate ?? null;
    const currentStreaks = data.streaks        ?? 0;
    const currentStage   = getStreakStage(currentStreaks);

    // ── Already incremented today → no-op ─────────────────────────────────
    if (lastDate === today) {
      return {
        ok:          true,
        incremented: false,
        streaks:     currentStreaks,
        wasReset:    false,
        stage:       currentStage,
        stagedUp:    false,
      };
    }

    // ── Determine new streak count ─────────────────────────────────────────
    let newStreaks;
    let wasReset = false;

    if (!lastDate) {
      // First ever streak interaction
      newStreaks = 1;
    } else if (lastDate === yesterday) {
      // Consecutive day — increment
      const raw = currentStreaks + 1;
      // Annual reset: streak resets after 365 days
      newStreaks = raw > 365 ? 1 : raw;
      wasReset   = raw > 365;
    } else {
      // Missed at least one day — reset to 1
      newStreaks = 1;
      wasReset   = true;
    }

    const newStage  = getStreakStage(newStreaks);
    const stagedUp  = newStage.stage > currentStage.stage;

    // ── Write to Firestore ─────────────────────────────────────────────────
    await updateDoc(userRef, {
      streaks:        newStreaks,
      lastStreakDate: today,
      streakStage:    newStage.stage,
      streakStageSrc: newStage.src,
    });

    return {
      ok:          true,
      incremented: true,
      streaks:     newStreaks,
      wasReset,
      stage:       newStage,
      stagedUp,
    };

  } catch (err) {
    console.error('[incrementStreak] Firestore write failed:', err.message);
    return {
      ok:          false,
      incremented: false,
      streaks:     0,
      wasReset:    false,
      stage:       STREAK_STAGES[0],
      stagedUp:    false,
      error:       err.message,
    };
  }
}

// ─── Read-only helper ─────────────────────────────────────────────────────────

/**
 * Reads the user's current streak data from Firestore without modifying it.
 * Useful for rendering streak UI without triggering an increment.
 *
 * @param {string} uid
 * @returns {Promise<{
 *   streaks:        number,
 *   lastStreakDate: string | null,
 *   stage:          StreakStage,
 *   isActiveToday:  boolean,
 * }>}
 */
export async function getStreakInfo(uid) {
  const fallback = { streaks: 0, lastStreakDate: null, stage: STREAK_STAGES[0], isActiveToday: false };
  if (!uid) return fallback;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return fallback;

    const data    = snap.data();
    const streaks = data.streaks        ?? 0;
    const lastDate= data.lastStreakDate ?? null;

    return {
      streaks,
      lastStreakDate: lastDate,
      stage:          getStreakStage(streaks),
      isActiveToday:  lastDate === todayUTC(),
    };
  } catch (err) {
    console.error('[getStreakInfo] read failed:', err.message);
    return fallback;
  }
}