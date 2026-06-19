/**
 * word_filter.js
 * app/utils/word_filter.js
 *
 * Optimisations vs original:
 *
 * 1. COMPILED REGEX — instead of calling `lower.includes(keyword)` 200+ times
 *    per check (O(n × m) string scans), we compile a single RegExp from all
 *    keywords once at module load and run one `.test()` call. The regex engine
 *    uses a DFA under the hood — effectively O(m) per check regardless of
 *    keyword count.
 *
 * 2. SORTED BY LENGTH DESC — longer / more specific phrases are tested first
 *    so we exit early on specific matches ('sustainable agriculture') before
 *    hitting broad single-word fallbacks ('green'). Doesn't change correctness
 *    but makes true-positive cases faster.
 *
 * 3. WORD-BOUNDARY ANCHORING — single-word keywords are wrapped in \b...\b so
 *    'job' doesn't match 'subjective', 'work' doesn't match 'network', etc.
 *    Multi-word phrases keep simple substring matching because phrase boundaries
 *    are naturally delimited by surrounding words.
 *
 * 4. LAZY LOWERCASE — the input is lowercased once; the compiled pattern is
 *    already lowercase so no flags overhead.
 */

// ── SDG keyword list ──────────────────────────────────────────────────────────
export const SDG_KEYWORDS = [
  // SDG 1 — No Poverty
  'poverty', 'poor', 'income', 'livelihood', 'inequality', 'destitution',
  'social protection', 'basic needs', 'financial inclusion', 'microfinance',

  // SDG 2 — Zero Hunger
  'hunger', 'food security', 'malnutrition', 'famine', 'agriculture',
  'farming', 'crop', 'harvest', 'nutrition', 'food waste', 'agroforestry',
  'food system', 'smallholder', 'sustainable agriculture',

  // SDG 3 — Good Health and Well-being
  'health', 'wellbeing', 'well-being', 'disease', 'mental health',
  'healthcare', 'vaccine', 'vaccination', 'mortality', 'epidemic',
  'pandemic', 'sanitation', 'hygiene', 'maternal', 'child health',
  'universal health', 'medicine', 'clinic', 'hospital',

  // SDG 4 — Quality Education
  'education', 'school', 'learning', 'literacy', 'student', 'teacher',
  'classroom', 'scholarship', 'vocational', 'skill', 'training',
  'inclusive education', 'early childhood', 'university', 'curriculum',

  // SDG 5 — Gender Equality
  'gender', 'equality', 'women', 'girls', 'feminism', 'empowerment',
  'discrimination', 'gender-based violence', 'gbv', 'reproductive rights',
  'gender gap', 'female', 'sexism', 'patriarchy', 'menstrual',

  // SDG 6 — Clean Water and Sanitation
  'water', 'sanitation', 'clean water', 'drinking water', 'wastewater',
  'sewage', 'water scarcity', 'aquifer', 'irrigation', 'watershed',
  'hygiene', 'latrine', 'open defecation',

  // SDG 7 — Affordable and Clean Energy
  'energy', 'solar', 'wind power', 'renewable', 'fossil fuel',
  'electricity', 'off-grid', 'clean energy', 'bioenergy', 'hydropower',
  'energy access', 'power grid', 'carbon neutral', 'electrification',

  // SDG 8 — Decent Work and Economic Growth
  'employment', 'job', 'work', 'labor', 'labour', 'wages', 'entrepreneur',
  'startup', 'economic growth', 'gdp', 'trade', 'decent work',
  'worker rights', 'youth employment', 'gig economy', 'fair trade',

  // SDG 9 — Industry, Innovation and Infrastructure
  'infrastructure', 'innovation', 'industry', 'technology', 'internet',
  'connectivity', 'manufacturing', 'research', 'engineering', 'transport',
  'road', 'bridge', 'digitalization', 'fintech', 'ict',

  // SDG 10 — Reduced Inequalities
  'inequality', 'inclusion', 'discrimination', 'marginalized', 'refugee',
  'migrant', 'social mobility', 'wealth gap', 'human rights',
  'racial equity', 'disability', 'indigenous', 'minority',

  // SDG 11 — Sustainable Cities and Communities
  'urban', 'city', 'community', 'housing', 'slum', 'transport',
  'public space', 'smart city', 'resilience', 'disaster risk',
  'heritage', 'green space', 'affordable housing', 'urbanization',

  // SDG 12 — Responsible Consumption and Production
  'consumption', 'production', 'recycling', 'waste', 'circular economy',
  'sustainable', 'plastic', 'upcycle', 'eco-friendly', 'carbon footprint',
  'supply chain', 'overconsumption', 'fast fashion', 'packaging',

  // SDG 13 — Climate Action
  'climate', 'climate change', 'global warming', 'greenhouse gas',
  'carbon', 'emissions', 'net zero', 'paris agreement', 'adaptation',
  'mitigation', 'flood', 'drought', 'extreme weather', 'sea level',
  'fossil fuel', 'deforestation', 'reforestation', 'carbon offset',

  // SDG 14 — Life Below Water
  'ocean', 'sea', 'marine', 'coral reef', 'fish', 'overfishing',
  'plastic pollution', 'blue economy', 'coastal', 'acidification',
  'mangrove', 'seagrass', 'aquaculture', 'shipping', 'deep sea',

  // SDG 15 — Life on Land
  'biodiversity', 'forest', 'deforestation', 'wildlife', 'ecosystem',
  'land degradation', 'soil', 'species', 'extinction', 'conservation',
  'national park', 'wetland', 'reforestation', 'habitat',

  // SDG 16 — Peace, Justice and Strong Institutions
  'peace', 'justice', 'governance', 'corruption', 'rule of law',
  'human rights', 'violence', 'conflict', 'democracy', 'transparency',
  'accountability', 'institution', 'access to justice', 'trafficking',

  // SDG 17 — Partnerships for the Goals
  'partnership', 'collaboration', 'sdg', 'sustainable development',
  'global goals', 'united nations', 'un', 'ngo', 'oda', 'aid',
  'development finance', 'data for development', 'capacity building',

  // General SDG / sustainability terms
  'sustainability', 'sustainable', 'sdgs', 'agenda 2030', '2030 agenda',
  'green', 'environment', 'ecology', 'net-zero', 'zero waste',
  'social enterprise', 'impact', 'advocacy', 'volunteerism',
];

// ── Compile a single regex from all keywords at module load time ──────────────
//
// Strategy:
//   • Sort longer phrases first so the alternation engine tries specific
//     matches before broad single-word fallbacks.
//   • Single-word keywords (no space) get \b word-boundary anchors to avoid
//     false positives: 'job' won't match 'subjective', 'work' won't match 'network'.
//   • Multi-word phrases keep plain substring matching — the surrounding words
//     act as natural delimiters and \b would break hyphenated / spaced variants.
//   • Escape special regex chars in each keyword before joining.
//
const _escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const _compiled = new RegExp(
  SDG_KEYWORDS
    .slice()
    .sort((a, b) => b.length - a.length)           // longer phrases first
    .map(k => {
      const escaped = _escape(k.toLowerCase());
      return k.includes(' ') ? escaped : `\\b${escaped}\\b`;
    })
    .join('|'),
);

/**
 * Returns true if the text contains at least one SDG-related keyword.
 * One regex `.test()` call — effectively O(m) where m = text length.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function isSDGAligned(text) {
  if (!text || typeof text !== 'string') return false;
  return _compiled.test(text.toLowerCase());
}