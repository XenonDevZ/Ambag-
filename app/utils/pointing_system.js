/**
 * pointing_system.js
 * Ambag+ — Contribution Points (CP) definitions and helpers
 * Source: Platform Document §03 Pointing System, §04 Status Tiers, §06 Phase 2 Features
 *
 * This file is the SINGLE SOURCE OF TRUTH for all point values and status tier
 * thresholds. All components and utilities must import from here — never hardcode
 * these values elsewhere.
 */

// ─────────────────────────────────────────────
// STATUS TIERS & TIER HELPERS
// Source of truth lives in app/utils/status_tiers.js.
// Re-exported here so any file importing from pointing_system keeps working.
// ─────────────────────────────────────────────
export {
  // Data
  STATUS_TIERS,
  SUB_RANKS,
  // Major-tier helpers
  getCurrentTierIndex,
  getCurrentTier,
  getNextTier,
  getTierProgressPercent,
  getPointsToNextTier,
  checkTierUp,
  // Sub-rank helpers
  getCurrentSubRank,
  getNextSubRank,
  isTierPromotion,
  getSubRankProgressPercent,
  getPointsToNextSubRank,
  checkSubRankUp,
} from '@/app/utils/status_tiers';

// ─────────────────────────────────────────────
// CONTENT CREATION POINTS
// ─────────────────────────────────────────────
export const CONTENT_POINTS = Object.freeze({
  TEXT_POST:    10,  // Stories, reflections, or thoughts related to an SDG
  STORY_UPDATE:  8,  
  PHOTO_POST:   15,  // Image with caption
  VIDEO_POST:   20,  // Short-form video or TikTok-style clip
});

// ─────────────────────────────────────────────
// TASK COMPLETION POINTS
// ─────────────────────────────────────────────
export const TASK_POINTS = Object.freeze({
  EASY: Object.freeze({
    MIN:     10,
    MAX:     15,
    DEFAULT: 15,   // as surfaced in Phase 2 feed
  }),
  MEDIUM: Object.freeze({
    MIN:     20,
    MAX:     40,
    DEFAULT: 40,
  }),
  VERIFIED: Object.freeze({
    MIN:      50,
    MAX:     150,
    DEFAULT: 100,  // midpoint; set per task in Firestore
  }),
});

/**
 * Returns the default point award for a task difficulty level.
 * @param {"EASY"|"MEDIUM"|"VERIFIED"} difficulty
 * @returns {number}
 */
export function getTaskPoints(difficulty) {
  const tier = TASK_POINTS[difficulty?.toUpperCase()];
  if (!tier) throw new Error(`Unknown task difficulty: "${difficulty}"`);
  return tier.DEFAULT;
}

/**
 * Clamps a custom point value within the allowed range for a difficulty.
 * @param {"EASY"|"MEDIUM"|"VERIFIED"} difficulty
 * @param {number} value
 * @returns {number}
 */
export function clampTaskPoints(difficulty, value) {
  const tier = TASK_POINTS[difficulty?.toUpperCase()];
  if (!tier) throw new Error(`Unknown task difficulty: "${difficulty}"`);
  return Math.min(Math.max(value, tier.MIN), tier.MAX);
}

// ─────────────────────────────────────────────
// ENGAGEMENT / SOCIAL INTERACTION POINTS
// ─────────────────────────────────────────────
export const ENGAGEMENT_POINTS = Object.freeze({
  LIKE:         1,
  COMMENT:      3,
  SHARE:        5,
  BOOST:        3,   // Boosting someone else's post
  DO_THIS_TOO: 10,  // Replication / "Do This Too" action
});

// ─────────────────────────────────────────────
// BONUS POINTS
// ─────────────────────────────────────────────
export const BONUS_POINTS = Object.freeze({
  EXTERNAL_SHARE: Object.freeze({
    MIN:     10,
    MAX:     15,
    DEFAULT: 10,
  }),
  DAILY_STREAK:  5,
  WEEKLY_BONUS:  null,  // Variable — set dynamically per period
  MONTHLY_BONUS: null,  // Variable — set dynamically per period
});

// ─────────────────────────────────────────────
// UNIFIED ACTION → POINTS MAP
// Convenience lookup for a single award() call.
// ─────────────────────────────────────────────
export const ACTION_POINTS = Object.freeze({
  // Content
  TEXT_POST:      CONTENT_POINTS.TEXT_POST,
  STORY_UPDATE:   CONTENT_POINTS.STORY_UPDATE,
  PHOTO_POST:     CONTENT_POINTS.PHOTO_POST,
  VIDEO_POST:     CONTENT_POINTS.VIDEO_POST,
  // Engagement
  LIKE:           ENGAGEMENT_POINTS.LIKE,
  COMMENT:        ENGAGEMENT_POINTS.COMMENT,
  SHARE:          ENGAGEMENT_POINTS.SHARE,
  BOOST:          ENGAGEMENT_POINTS.BOOST,
  DO_THIS_TOO:    ENGAGEMENT_POINTS.DO_THIS_TOO,
  // Bonus
  EXTERNAL_SHARE: BONUS_POINTS.EXTERNAL_SHARE.DEFAULT,
  DAILY_STREAK:   BONUS_POINTS.DAILY_STREAK,
  // Tasks (defaults)
  TASK_EASY:      TASK_POINTS.EASY.DEFAULT,
  TASK_MEDIUM:    TASK_POINTS.MEDIUM.DEFAULT,
  TASK_VERIFIED:  TASK_POINTS.VERIFIED.DEFAULT,
  // Challenges — value is always overridden by customPts (admin-set per challenge);
  // 0 here just satisfies the unknown-action guard in awardPoints.
  CHALLENGE_SUBMISSION: 0,
});

/**
 * Returns the point value for a named action.
 * For variable-range actions (e.g. TASK_VERIFIED), returns the default.
 * @param {keyof typeof ACTION_POINTS} action
 * @returns {number}
 */
export function getPointsForAction(action) {
  const pts = ACTION_POINTS[action?.toUpperCase()];
  if (pts === undefined) throw new Error(`Unknown action: "${action}"`);
  return pts;
}

/**
 * Calculates total points earned from a batch of actions.
 * @param {Array<{action: string, count?: number, customPoints?: number}>} actions
 * @returns {number}
 */
export function calculateTotalPoints(actions = []) {
  return actions.reduce((total, { action, count = 1, customPoints }) => {
    const base = customPoints ?? getPointsForAction(action);
    return total + base * count;
  }, 0);
}