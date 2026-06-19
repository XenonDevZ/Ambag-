/**
 * status_tiers.js
 * Ambag+ — Status Tier definitions and helpers
 * Source: Platform Document §04 Status Tiers + Appendix C (Sub-Ranks)
 *
 * Major tier thresholds (badge boundaries):
 *   Spark        0   – 100
 *   Rising Star  101 – 400
 *   Contributor  401 – 1,300
 *   Advocate     1,301 – 3,500
 *   Ambassador   3,501 – 8,000
 *   Catalyst     8,001+
 *
 * Sub-ranks follow Appendix C.1 Full Tier Table.
 * This file is the SINGLE SOURCE OF TRUTH for all status tier data.
 */

// ─────────────────────────────────────────────
// SUB-RANKS
// ─────────────────────────────────────────────

/**
 * @typedef  {Object} SubRank
 * @property {string} tierId      - Parent tier id
 * @property {number} subLevel    - 1-based sub-rank index (I, II, III, IV)
 * @property {string} label       - e.g. "Spark I"
 * @property {number} minPoints   - Minimum CP required
 * @property {number|null} maxPoints - Upper CP bound (null = no cap)
 * @property {string} notes       - Unlock notes from Appendix C.1
 */
export const SUB_RANKS = Object.freeze([
  // ── Spark ──
  { tierId: 'spark',       subLevel: 1, label: 'Spark I',       minPoints: 0,     maxPoints: 25,    notes: 'Entry. Default avatar, no frame.' },
  { tierId: 'spark',       subLevel: 2, label: 'Spark II',      minPoints: 26,    maxPoints: 50,    notes: 'Unlock: Trailblazer badge eligibility.' },
  { tierId: 'spark',       subLevel: 3, label: 'Spark III',     minPoints: 51,    maxPoints: 75,    notes: 'Unlock: Spark Frame.' },
  { tierId: 'spark',       subLevel: 4, label: 'Spark IV',      minPoints: 76,    maxPoints: 100,   notes: 'Promotion to Rising Star I on next CP gain.' },
  // ── Rising Star ──
  { tierId: 'rising_star', subLevel: 1, label: 'Rising Star I',   minPoints: 101,   maxPoints: 175,   notes: 'Founding Member badge if Season 1. Shimmer frame.' },
  { tierId: 'rising_star', subLevel: 2, label: 'Rising Star II',  minPoints: 176,   maxPoints: 250,   notes: 'Streak tracking begins showing on profile.' },
  { tierId: 'rising_star', subLevel: 3, label: 'Rising Star III', minPoints: 251,   maxPoints: 325,   notes: 'Unlock: Glow Teal aura eligibility.' },
  { tierId: 'rising_star', subLevel: 4, label: 'Rising Star IV',  minPoints: 326,   maxPoints: 400,   notes: 'Promotion to Contributor I.' },
  // ── Contributor ──
  { tierId: 'contributor', subLevel: 1, label: 'Contributor I',   minPoints: 401,   maxPoints: 625,   notes: 'Contributor Frame unlocked. Badge: Impact Starter.' },
  { tierId: 'contributor', subLevel: 2, label: 'Contributor II',  minPoints: 626,   maxPoints: 850,   notes: 'SDG interest dashboard visible to campus leaderboard.' },
  { tierId: 'contributor', subLevel: 3, label: 'Contributor III', minPoints: 851,   maxPoints: 1075,  notes: 'Eligible for online course coupon reward (partner TBD).' },
  { tierId: 'contributor', subLevel: 4, label: 'Contributor IV',  minPoints: 1076,  maxPoints: 1300,  notes: 'Promotion to Advocate I. Consistency Actor Badge.' },
  // ── Advocate ──
  { tierId: 'advocate',    subLevel: 1, label: 'Advocate I',      minPoints: 1301,  maxPoints: 1800,  notes: 'Verified badge request unlocked. Community Catalyst Badge.' },
  { tierId: 'advocate',    subLevel: 2, label: 'Advocate II',     minPoints: 1801,  maxPoints: 2300,  notes: 'Eligible for NU event ticket reward.' },
  { tierId: 'advocate',    subLevel: 3, label: 'Advocate III',    minPoints: 2301,  maxPoints: 2800,  notes: 'Glow Gold aura eligibility.' },
  { tierId: 'advocate',    subLevel: 4, label: 'Advocate IV',     minPoints: 2801,  maxPoints: 3500,  notes: 'Promotion to Ambassador I. Purple frame glow.' },
  // ── Ambassador ──
  { tierId: 'ambassador',  subLevel: 1, label: 'Ambassador I',    minPoints: 3501,  maxPoints: 4250,  notes: 'Verified Impact Badge. Seasonal Ambassador Frame S[X].' },
  { tierId: 'ambassador',  subLevel: 2, label: 'Ambassador II',   minPoints: 4251,  maxPoints: 5500,  notes: 'Eligible: SM discount / GCash prize pool entry.' },
  { tierId: 'ambassador',  subLevel: 3, label: 'Ambassador III',  minPoints: 5501,  maxPoints: 6750,  notes: 'Partner reward eligibility opens (merch, vouchers).' },
  { tierId: 'ambassador',  subLevel: 4, label: 'Ambassador IV',   minPoints: 6751,  maxPoints: 8000,  notes: 'Promotion to Catalyst I. Certification pathway opens.' },
  // ── Catalyst ──
  { tierId: 'catalyst',    subLevel: 1, label: 'Catalyst I',      minPoints: 8001,  maxPoints: 10500, notes: 'Global Visionary Badge. Campus Leaderboard Feed featured.' },
  { tierId: 'catalyst',    subLevel: 2, label: 'Catalyst II',     minPoints: 10501, maxPoints: 13000, notes: 'Catalyst Fire Aura unlocked. NFT badge minting (future).' },
  { tierId: 'catalyst',    subLevel: 3, label: 'Catalyst III',    minPoints: 13001, maxPoints: 16500, notes: 'Campus vs Campus trophy eligibility.' },
  { tierId: 'catalyst',    subLevel: 4, label: 'Catalyst IV',     minPoints: 16501, maxPoints: null,  notes: 'Prestige / no ceiling. Campus Legend Aura if #1 ranked.' },
]);

// ─────────────────────────────────────────────
// STATUS TIERS  (the 6 badge tiers — unchanged)
// ─────────────────────────────────────────────

/**
 * Ordered array of status tiers (ascending by minPoints).
 *
 * @typedef  {Object} StatusTier
 * @property {string}      id            - Stable machine identifier
 * @property {string}      label         - Human-readable tier name
 * @property {string}      src           - Badge image path
 * @property {number}      minPoints     - Minimum CP required to reach this tier (= first sub-rank min)
 * @property {number|null} maxPoints     - Upper CP bound (null = no cap)
 * @property {string}      etcNotes      - Estimated time / eligibility notes
 * @property {string[]}    unlocks       - Perks / badges unlocked at this tier
 * @property {string}      description   - Short motivational copy shown in UI (badge strip)
 * @property {string}      achievement   - Full achievement message shown in the modal overlay
 * @property {string}      tierColor     - CSS color value for tier accent
 */
export const STATUS_TIERS = Object.freeze([
  {
    id:          'spark',
    label:       'Spark',
    src:         '/assets/badges/spark.png',
    minPoints:   0,
    maxPoints:   100,
    etcNotes:    'Awarded on join',
    unlocks:     ['Founding Member Badge', 'Profile Borders', 'Impact Dashboard'],
    description: 'Every great impact begins here.',
    achievement: 'Awarded for taking the very first step—joining the movement. Every great impact begins with a single decision, and this marks the start of your journey.',
    tierColor:   '#F59E0B',
  },
  {
    id:          'rising_star',
    label:       'Rising Star',
    src:         '/assets/badges/rising_star.png',
    minPoints:   101,
    maxPoints:   400,
    etcNotes:    '1–2 weeks',
    unlocks:     ['Founding Member Badge', 'Profile Borders', 'Impact Dashboard'],
    description: 'Welcome to Ambag+!',
    achievement: 'Granted to those who quickly show promise through active participation, engagement, and a growing presence within the community.',
    tierColor:   '#4DB89A',
  },
  {
    id:          'contributor',
    label:       'Contributor',
    src:         '/assets/badges/contributor.png',
    minPoints:   401,
    maxPoints:   1300,
    etcNotes:    '5–8 weeks',
    unlocks:     ['Consistency Actor Badge', 'Themed Profile Frames'],
    description: 'Keep contributing!',
    achievement: 'Earned by consistently creating meaningful content and actively supporting SDG initiatives, helping shape a stronger, more informed community.',
    tierColor:   '#3B82F6',
  },
  {
    id:          'advocate',
    label:       'Advocate',
    src:         '/assets/badges/advocate.png',
    minPoints:   1301,
    maxPoints:   3500,
    etcNotes:    'Verified accounts',
    unlocks:     ['Community Catalyst Badge'],
    description: 'Making a difference.',
    achievement: 'Reserved for voices that rise above—championing causes, spreading awareness, and inspiring others to care, act, and participate.',
    tierColor:   '#8B5CF6',
  },
  {
    id:          'ambassador',
    label:       'Ambassador',
    src:         '/assets/badges/ambassador.png',
    minPoints:   3501,
    maxPoints:   8000,
    etcNotes:    'Top 10% of users',
    unlocks:     ['Verified Impact Badge', 'Certifications', 'Partnership Perks'],
    description: 'An SDG champion!',
    achievement: 'A mark of leadership and influence. Awarded to individuals who embody the mission, uplift others, and represent the platform with purpose and integrity.',
    tierColor:   '#EC4899',
  },
  {
    id:          'catalyst',
    label:       'Catalyst',
    src:         '/assets/badges/catalyst.png',
    minPoints:   8001,
    maxPoints:   null,
    etcNotes:    'Prestige / no cap',
    unlocks:     ['Global Visionary Badge', 'Campus Leaderboard Feed'],
    description: 'True SDG legend!',
    achievement: 'The pinnacle of impact. Given to those who don\'t just participate—but ignite change, mobilize others, and turn ideas into lasting, real-world action.',
    tierColor:   '#F97316',
  },
]);

// ─────────────────────────────────────────────
// SUB-RANK HELPERS
// ─────────────────────────────────────────────

/**
 * Returns the current SubRank object for the given points.
 * @param {number} points
 * @returns {SubRank}
 */
export function getCurrentSubRank(points) {
  let current = SUB_RANKS[0];
  for (const sr of SUB_RANKS) {
    if (points >= sr.minPoints) current = sr;
  }
  return current;
}

/**
 * Returns the next SubRank object, or null if at max.
 * @param {number} points
 * @returns {SubRank|null}
 */
export function getNextSubRank(points) {
  const current = getCurrentSubRank(points);
  const idx     = SUB_RANKS.indexOf(current);
  return SUB_RANKS[idx + 1] ?? null;
}

/**
 * Returns true if advancing from currentSubRank to nextSubRank crosses
 * a major tier boundary (i.e. the next sub-rank belongs to a different tier).
 * @param {SubRank} current
 * @param {SubRank} next
 * @returns {boolean}
 */
export function isTierPromotion(current, next) {
  if (!current || !next) return false;
  return current.tierId !== next.tierId;
}

/**
 * Returns progress (0–100) within the current sub-rank range.
 * Returns 100 if at max sub-rank.
 * @param {number} points
 * @returns {number}
 */
export function getSubRankProgressPercent(points) {
  const current = getCurrentSubRank(points);
  const next    = getNextSubRank(points);
  if (!next) return 100;
  const range  = next.minPoints - current.minPoints;
  const earned = points - current.minPoints;
  return Math.min(Math.round((earned / range) * 100), 100);
}

/**
 * Returns how many points are needed to reach the next sub-rank.
 * Returns 0 if at max sub-rank.
 * @param {number} points
 * @returns {number}
 */
export function getPointsToNextSubRank(points) {
  const next = getNextSubRank(points);
  if (!next) return 0;
  return Math.max(next.minPoints - points, 0);
}

// ─────────────────────────────────────────────
// STATUS TIER HELPERS  (major-tier level)
// ─────────────────────────────────────────────

/**
 * Returns the index (0-based) of the highest major tier the user has reached.
 * @param {number} points
 * @returns {number}
 */
export function getCurrentTierIndex(points) {
  let idx = 0;
  for (let i = 0; i < STATUS_TIERS.length; i++) {
    if (points >= STATUS_TIERS[i].minPoints) idx = i;
  }
  return idx;
}

/**
 * Returns the full StatusTier object for the user's current major tier.
 * @param {number} points
 * @returns {StatusTier}
 */
export function getCurrentTier(points) {
  return STATUS_TIERS[getCurrentTierIndex(points)];
}

/**
 * Returns the next major StatusTier object, or null if at max tier.
 * @param {number} points
 * @returns {StatusTier|null}
 */
export function getNextTier(points) {
  const nextIdx = getCurrentTierIndex(points) + 1;
  return STATUS_TIERS[nextIdx] ?? null;
}

/**
 * Calculates progress (0–100) towards the next MAJOR tier.
 * Returns 100 if the user is already at the highest tier.
 * @param {number} points
 * @returns {number}
 */
export function getTierProgressPercent(points) {
  const cur  = getCurrentTier(points);
  const next = getNextTier(points);
  if (!next) return 100;
  const range  = next.minPoints - cur.minPoints;
  const earned = points - cur.minPoints;
  return Math.min(Math.round((earned / range) * 100), 100);
}

/**
 * Returns how many points the user still needs to reach the next MAJOR tier.
 * Returns 0 if already at max tier.
 * @param {number} points
 * @returns {number}
 */
export function getPointsToNextTier(points) {
  const next = getNextTier(points);
  if (!next) return 0;
  return Math.max(next.minPoints - points, 0);
}

/**
 * Checks whether a point increment crosses a MAJOR tier boundary.
 * Returns the newly achieved StatusTier if a tier-up occurred, otherwise null.
 *
 * Usage:
 *   const newTier = checkTierUp(oldPoints, newPoints);
 *   if (newTier) showBadgeModal(newTier);
 *
 * @param {number} pointsBefore - Points before the award
 * @param {number} pointsAfter  - Points after the award
 * @returns {StatusTier|null}
 */
export function checkTierUp(pointsBefore, pointsAfter) {
  const tierBefore = getCurrentTierIndex(pointsBefore);
  const tierAfter  = getCurrentTierIndex(pointsAfter);
  if (tierAfter > tierBefore) {
    return STATUS_TIERS[tierAfter];
  }
  return null;
}

/**
 * Checks whether a point increment crosses a sub-rank boundary.
 * Returns the newly achieved SubRank if a sub-rank-up occurred, otherwise null.
 *
 * @param {number} pointsBefore
 * @param {number} pointsAfter
 * @returns {SubRank|null}
 */
export function checkSubRankUp(pointsBefore, pointsAfter) {
  const before = getCurrentSubRank(pointsBefore);
  const after  = getCurrentSubRank(pointsAfter);
  if (after.minPoints !== before.minPoints) return after;
  return null;
}