/**
 * sdg_hashtags.js
 * app/utils/sdg_hashtags.js
 *
 * Maintains the canonical list of SDG-related hashtags used across the app.
 *
 * Standard hashtags are seeded below. When a user creates a new hashtag that
 * passes the SDG alignment check (via word_filter), call `addHashtag()` to
 * append it to the live list for the session.
 *
 * For persistence across sessions, wire `addHashtag` to your backend / database.
 *
 * Usage:
 *   import { getHashtags, addHashtag, isValidHashtag } from '@/app/utils/sdg_hashtags';
 *
 *   const tags   = getHashtags();           // full list (mutable copy)
 *   addHashtag('#MyNewSDGTag');             // append if new & SDG-aligned
 *   isValidHashtag('#ClimateAction');       // true
 */

import { isSDGAligned } from '@/app/utils/word_filter';

// ── Seed list — the 17 official SDG hashtags + common derivatives ─────────────
const _hashtags = [
  // Official UN SDG tags
  '#GlobalGoals',
  '#SDGs',
  '#Agenda2030',
  '#2030Agenda',
  '#UnitedNations',

  // SDG number tags
  '#SDG1',
  '#SDG2',
  '#SDG3',
  '#SDG4',
  '#SDG5',
  '#SDG6',
  '#SDG7',
  '#SDG8',
  '#SDG9',
  '#SDG10',
  '#SDG11',
  '#SDG12',
  '#SDG13',
  '#SDG14',
  '#SDG15',
  '#SDG16',
  '#SDG17',

  // SDG 1
  '#NoPoverty',
  '#EndPoverty',
  '#FinancialInclusion',
  '#SocialProtection',

  // SDG 2
  '#ZeroHunger',
  '#FoodSecurity',
  '#SustainableAgriculture',
  '#EndHunger',
  '#NutritionForAll',

  // SDG 3
  '#GoodHealth',
  '#HealthForAll',
  '#MentalHealth',
  '#UniversalHealthCoverage',
  '#UHC',

  // SDG 4
  '#QualityEducation',
  '#EducationForAll',
  '#LearnWithoutLimits',
  '#Literacy',
  '#InclusiveEducation',

  // SDG 5
  '#GenderEquality',
  '#WomenEmpowerment',
  '#EqualRights',
  '#EndGBV',
  '#HeForShe',

  // SDG 6
  '#CleanWater',
  '#WaterForAll',
  '#Sanitation',
  '#SafeWater',
  '#WaterCrisis',

  // SDG 7
  '#CleanEnergy',
  '#RenewableEnergy',
  '#SolarPower',
  '#WindEnergy',
  '#EnergyForAll',

  // SDG 8
  '#DecentWork',
  '#EconomicGrowth',
  '#FairWages',
  '#YouthEmployment',
  '#FairTrade',

  // SDG 9
  '#Innovation',
  '#Infrastructure',
  '#Industry',
  '#Digitalization',
  '#TechForGood',

  // SDG 10
  '#ReducedInequalities',
  '#Inclusion',
  '#LeaveNoOneBehind',
  '#SocialJustice',
  '#HumanRights',

  // SDG 11
  '#SustainableCities',
  '#SmartCity',
  '#AffordableHousing',
  '#UrbanResilience',
  '#GreenCity',

  // SDG 12
  '#ResponsibleConsumption',
  '#CircularEconomy',
  '#ZeroWaste',
  '#SustainableProduction',
  '#ConsciousLiving',

  // SDG 13
  '#ClimateAction',
  '#ClimateChange',
  '#ActNow',
  '#NetZero',
  '#GreenFuture',
  '#ParisAgreement',

  // SDG 14
  '#LifeBelowWater',
  '#OceanHealth',
  '#SaveOurOceans',
  '#MarineConservation',
  '#PlasticFree',

  // SDG 15
  '#LifeOnLand',
  '#Biodiversity',
  '#ProtectForests',
  '#WildlifeConservation',
  '#Reforestation',

  // SDG 16
  '#PeaceAndJustice',
  '#StrongInstitutions',
  '#EndCorruption',
  '#AccessToJustice',
  '#Democracy',

  // SDG 17
  '#PartnershipsForGoals',
  '#GlobalPartnership',
  '#SDGPartnership',
  '#TogetherForSDGs',
];

// Internal set for fast dedup lookups (lowercase)
const _seen = new Set(_hashtags.map(t => t.toLowerCase()));

/**
 * Returns a copy of the current hashtag list.
 * @returns {string[]}
 */
export function getHashtags() {
  return [..._hashtags];
}

/**
 * Normalises a raw string into a #CamelCase or #lowercase hashtag.
 * Strips spaces, ensures leading #.
 *
 * @param {string} raw  e.g. "climate action" | "#ClimateAction" | "climateAction"
 * @returns {string}    e.g. "#climateaction"
 */
export function normaliseHashtag(raw) {
  const stripped = raw.trim().replace(/^#+/, '');        // remove leading #'s
  const joined   = stripped.replace(/\s+/g, '');         // collapse spaces
  return `#${joined}`;
}

/**
 * Returns true if the hashtag string looks syntactically valid.
 * Allows letters, digits, and underscores after the #.
 *
 * @param {string} tag
 * @returns {boolean}
 */
export function isValidHashtag(tag) {
  return /^#[\w]{1,80}$/.test(tag);
}

/**
 * Appends a new SDG-related hashtag to the live list if it:
 *   1. Is syntactically valid
 *   2. Has not been seen before (case-insensitive)
 *   3. Passes the SDG alignment check
 *
 * @param {string} raw   Raw user input e.g. "my sdg tag" or "#MySDGTag"
 * @returns {{ added: boolean, tag: string, reason?: string }}
 */
export function addHashtag(raw) {
  const tag = normaliseHashtag(raw);

  if (!isValidHashtag(tag)) {
    return { added: false, tag, reason: 'Invalid hashtag format.' };
  }

  if (_seen.has(tag.toLowerCase())) {
    return { added: false, tag, reason: 'Hashtag already exists.' };
  }

  // Strip # for alignment check (the word_filter doesn't expect it)
  const word = tag.slice(1).replace(/_/g, ' ');
  if (!isSDGAligned(word)) {
    return { added: false, tag, reason: 'Hashtag does not appear to be SDG-related.' };
  }

  _hashtags.push(tag);
  _seen.add(tag.toLowerCase());
  return { added: true, tag };
}