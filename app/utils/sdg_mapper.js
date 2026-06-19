/**
 * sdg_mapper.js
 * Ambag+ — UN SDG definitions and onboarding-to-SDG interest mapping
 * Source: Platform Document §05 Phase 1 — Onboarding / Interest Board
 */

// ─────────────────────────────────────────────
// ALL 17 UN SDGs
// ─────────────────────────────────────────────
export const SDG_LIST = Object.freeze([
  { id: 1,  code: "SDG1",  label: "No Poverty",                color: "#E5243B" },
  { id: 2,  code: "SDG2",  label: "Zero Hunger",               color: "#DDA63A" },
  { id: 3,  code: "SDG3",  label: "Good Health and Well-Being", color: "#4C9F38" },
  { id: 4,  code: "SDG4",  label: "Quality Education",          color: "#C5192D" },
  { id: 5,  code: "SDG5",  label: "Gender Equality",            color: "#FF3A21" },
  { id: 6,  code: "SDG6",  label: "Clean Water and Sanitation", color: "#26BDE2" },
  { id: 7,  code: "SDG7",  label: "Affordable and Clean Energy",color: "#FCC30B" },
  { id: 8,  code: "SDG8",  label: "Decent Work and Economic Growth", color: "#A21942" },
  { id: 9,  code: "SDG9",  label: "Industry, Innovation and Infrastructure", color: "#FD6925" },
  { id: 10, code: "SDG10", label: "Reduced Inequalities",       color: "#DD1367" },
  { id: 11, code: "SDG11", label: "Sustainable Cities and Communities", color: "#FD9D24" },
  { id: 12, code: "SDG12", label: "Responsible Consumption and Production", color: "#BF8B2E" },
  { id: 13, code: "SDG13", label: "Climate Action",             color: "#3F7E44" },
  { id: 14, code: "SDG14", label: "Life Below Water",           color: "#0A97D9" },
  { id: 15, code: "SDG15", label: "Life on Land",               color: "#56C02B" },
  { id: 16, code: "SDG16", label: "Peace, Justice and Strong Institutions", color: "#00689D" },
  { id: 17, code: "SDG17", label: "Partnerships for the Goals", color: "#19486A" },
]);

/**
 * Fast lookup by SDG id (1–17) or code string ("SDG3").
 * @param {number|string} idOrCode
 * @returns {object|undefined}
 */
export function getSDG(idOrCode) {
  if (typeof idOrCode === "number") return SDG_LIST.find(s => s.id === idOrCode);
  return SDG_LIST.find(s => s.code === idOrCode);
}

// ─────────────────────────────────────────────
// ONBOARDING QUESTION → SDG WEIGHT MAP
// Each onboarding answer carries weighted SDG signals.
// Multiple answers are summed; the top-scoring SDGs become
// the user's interest profile stored in Firestore.
// ─────────────────────────────────────────────

/**
 * LIFESTYLE preferences
 */
export const LIFESTYLE_SDG_WEIGHTS = Object.freeze({
  NATURE_HIKING_BEACH: {
    SDG13: 3, SDG14: 3, SDG15: 3, SDG6: 2, SDG3: 1,
  },
  WORKSHOP_LIBRARY_LEARNING: {
    SDG4: 3, SDG8: 2, SDG9: 2, SDG10: 1, SDG17: 1,
  },
  CITY_MARKETS_MURALS: {
    SDG11: 3, SDG8: 2, SDG10: 2, SDG9: 1, SDG12: 1,
  },
  VOLUNTEERING_COMMUNITY: {
    SDG1: 3, SDG2: 2, SDG3: 2, SDG10: 2, SDG17: 2,
  },
});

/**
 * HEADLINE INTEREST selections
 */
export const HEADLINE_SDG_WEIGHTS = Object.freeze({
  RISING_SEAS_COASTAL: {
    SDG13: 3, SDG14: 3, SDG11: 2, SDG6: 1,
  },
  GENDER_GAP_LEADERSHIP: {
    SDG5: 3, SDG10: 2, SDG8: 2, SDG16: 1,
  },
  URBAN_SHELTER: {
    SDG11: 3, SDG1: 3, SDG10: 2, SDG6: 1,
  },
  SOLAR_BARANGAY: {
    SDG7: 3, SDG9: 2, SDG11: 2, SDG1: 1,
  },
});

/**
 * CAMPUS PROJECT interest
 */
export const CAMPUS_PROJECT_SDG_WEIGHTS = Object.freeze({
  FOOD_GARDEN_NUTRITION: {
    SDG2: 3, SDG3: 2, SDG12: 2, SDG15: 1,
  },
  FREE_TUTORING_SKILLS: {
    SDG4: 3, SDG10: 2, SDG8: 2, SDG1: 1,
  },
  STARTUP_INCUBATOR_LIVELIHOOD: {
    SDG8: 3, SDG9: 3, SDG1: 2, SDG10: 1,
  },
});

/**
 * "DO THIS TOO" examples
 */
export const DO_THIS_TOO_SDG_WEIGHTS = Object.freeze({
  PLANTED_TREES: {
    SDG15: 3, SDG13: 3, SDG11: 1,
  },
  BOOKS_FOR_KIDS: {
    SDG4: 3, SDG10: 2, SDG1: 1,
  },
  MEAL_PACKS_SHELTER: {
    SDG2: 3, SDG1: 3, SDG3: 1,
  },
  SOLAR_LAMP: {
    SDG7: 3, SDG9: 2, SDG1: 1,
  },
  ZERO_PLASTIC_CHALLENGE: {
    SDG12: 3, SDG14: 2, SDG13: 2,
  },
  RIVER_CLEANUP: {
    SDG6: 3, SDG14: 3, SDG15: 2, SDG13: 1,
  },
});

// ─────────────────────────────────────────────
// CORE MAPPER FUNCTION
// ─────────────────────────────────────────────

/**
 * Maps a user's onboarding answers to a ranked SDG interest profile.
 *
 * @param {object} answers
 * @param {string[]} answers.lifestyle       - Keys from LIFESTYLE_SDG_WEIGHTS
 * @param {string[]} answers.headlines       - Keys from HEADLINE_SDG_WEIGHTS
 * @param {string[]} answers.campusProjects  - Keys from CAMPUS_PROJECT_SDG_WEIGHTS
 * @param {string[]} answers.doThisToo      - Keys from DO_THIS_TOO_SDG_WEIGHTS
 *
 * @returns {Array<{sdgId: number, code: string, label: string, score: number}>}
 *   Sorted descending by score; only SDGs with score > 0 are included.
 */
export function mapOnboardingToSDGs(answers = {}) {
  const { lifestyle = [], headlines = [], campusProjects = [], doThisToo = [] } = answers;
  const scores = {};

  const applyWeights = (selections, weightMap) => {
    selections.forEach(key => {
      const weights = weightMap[key];
      if (!weights) return;
      Object.entries(weights).forEach(([sdgCode, w]) => {
        scores[sdgCode] = (scores[sdgCode] ?? 0) + w;
      });
    });
  };

  applyWeights(lifestyle,       LIFESTYLE_SDG_WEIGHTS);
  applyWeights(headlines,       HEADLINE_SDG_WEIGHTS);
  applyWeights(campusProjects,  CAMPUS_PROJECT_SDG_WEIGHTS);
  applyWeights(doThisToo,       DO_THIS_TOO_SDG_WEIGHTS);

  return Object.entries(scores)
    .map(([code, score]) => {
      const sdg = getSDG(code);
      return sdg ? { sdgId: sdg.id, code: sdg.code, label: sdg.label, score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
}

/**
 * Returns the top N SDG codes for a user, useful for storing in Firestore.
 * @param {object} answers — same shape as mapOnboardingToSDGs
 * @param {number} [topN=5]
 * @returns {string[]} e.g. ["SDG13", "SDG15", "SDG4"]
 */
export function getTopSDGsForUser(answers, topN = 5) {
  return mapOnboardingToSDGs(answers)
    .slice(0, topN)
    .map(s => s.code);
}