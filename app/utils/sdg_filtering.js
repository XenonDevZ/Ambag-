/**
 * sdg_filtering.js
 * app/utils/sdg_filtering.js
 *
 * Three-layer validation before a post is approved:
 *
 *  Gate 1 — Structural quality
 *    Rejects posts that are too short or are pure keyword fragments with
 *    zero meaningful content. Tagalog words are treated as valid tokens.
 *
 *  Gate 2 — SDG keyword match
 *    The existing isSDGAligned() check from word_filter. Must find at least
 *    one recognised SDG keyword in the text.
 *
 *  Gate 3 — Semantic depth (RELAXED)
 *    Checks that the post has some meaningful content beyond bare
 *    one-word declarations. Users do NOT need to explicitly explain
 *    why their action matters or how it relates to sustainability —
 *    any SDG-related activity described naturally (including in Tagalog)
 *    is sufficient. Gate 3 now passes if:
 *      (a) an SDG keyword has a context word nearby, OR
 *      (b) the post has enough non-filler words to suggest real content, OR
 *      (c) the post contains Tagalog SDG-signal words.
 *
 * Result caching:
 *    A 256-entry LRU-style Map prevents repeated work on identical inputs
 *    (e.g. double-submit, hot re-renders).
 */

import { isSDGAligned } from '@/app/utils/word_filter';

// ─── Cache ────────────────────────────────────────────────────────────────────
const CACHE_MAX = 256;
const _cache    = new Map();

function _setCache(key, value) {
  if (_cache.size >= CACHE_MAX) _cache.delete(_cache.keys().next().value);
  _cache.set(key, value);
  return value;
}

// ─── Gate 1 helpers ───────────────────────────────────────────────────────────

const MIN_WORDS = 4;   // lowered from 5 — short but meaningful Tagalog posts allowed
const MIN_CHARS = 15;  // lowered from 20

/**
 * Connective / relational words that signal a sentence rather than a list.
 * Extended with common Tagalog connectives and discourse markers so that
 * Filipino captions are not penalised for not using English grammar words.
 */
const CONNECTIVES = new Set([
  // English copula / light verbs
  'is','are','was','were','be','been','being',
  'has','have','had','do','does','did',
  // English modal / action signals
  'can','could','will','would','should','must','need',
  // English relational verbs
  'help','helps','helped','support','supports','reduce','reduces',
  'improve','improves','promote','promotes','protect','protects',
  'build','builds','create','creates','ensure','ensures',
  'increase','increases','decrease','decreases','prevent','prevents',
  'address','addresses','fight','fights','tackle','tackles',
  'raise','raises','share','shares','learn','learns','teach','teaches',
  'believe','believes','think','thinks','want','wants','need','needs',
  'use','uses','make','makes','take','takes','work','works','live','lives',
  'plant','plants','clean','cleans','save','saves','grow','grows',
  'advocate','advocates','commit','commits','pledge','pledges',
  'donate','donated','donating','join','joined','joining','volunteer','volunteered',
  'participate','participated','attend','attended',
  // English prepositions / subordinators
  'for','about','with','without','through','by','into','toward',
  'because','since','so','that','which','when','where','how','why',
  'if','unless','although','though','while','as','until',
  // English discourse markers
  'today','now','still','already','also','too','just',
  // ── Tagalog connectives and common function words ──
  'ang','ng','sa','na','at','ay','ni','nang','kung','pero','kaya',
  'dahil','para','upang','habang','kahit','bagaman','bago','pagkatapos',
  'ito','iyon','sila','kami','tayo','kayo','ako','siya','mo','ko','nila',
  'namin','natin','ninyo','niya','kanila','nito','niyon',
  // Tagalog discourse / time markers
  'ngayon','kanina','kahapon','bukas','dito','doon','rin','din','pa',
  'nga','pala','naman','talaga','muli','ulit','lagi','minsan',
  // Tagalog light verbs / common action words
  'ibinibigay','ibinigay','nagbigay','nagbibigay','tumutulong','tumulong',
  'nagtanim','nagtatanim','naglinis','naglilinis','sumali','sumasali',
  'nagdonate','nagboluntaryo','boluntaryo','nakiramay','tumulong',
  'nagtipon','nagpatulong','nagtayo','nagtatayo','nagturo','nagtuturo',
  'binigyan','binibigyan','tinanim','nilinis','sinuportahan','pinangalagaan',
  'mabuhay','salamat','magaling','maraming','sobrang','lahat','bawat',
]);

/**
 * Words that flag low-effort filler posts even when they include an SDG term.
 * Tagalog common words are intentionally NOT added here — a post in Tagalog
 * with SDG content should not be blocked just because its non-SDG tokens
 * happen to be Tagalog function words we don't recognise.
 */
const FILLER_ONLY = new Set([
  'i','love','like','hate','enjoy','adore','miss','really','very',
  'so','wow','omg','lol','yay','yes','no','hey','hi','hello',
  'cool','great','nice','good','bad','awesome','amazing','beautiful',
  'a','an','the','and','or','but','my','your','our','their','its',
  'this','that','these','those','it','they','we','you','me','us',
]);

function words(text) {
  // Accept accented characters and apostrophes (covers Tagalog and English)
  return text.toLowerCase().match(/\b[a-záéíóúàèìòùâêîôûñü']+\b/g) ?? [];
}

/**
 * Gate 1: structural quality.
 * Returns false (= block) when:
 *   - fewer than MIN_WORDS words or MIN_CHARS chars
 *   - every token is an English filler word with no SDG keyword
 *     (pure "I love trees" type — but Tagalog tokens are not penalised)
 *   - no connective/verb AND no sentence-ending punctuation
 *
 * Note: Tagalog words that are not in FILLER_ONLY are treated as
 * "non-filler" content, so Filipino captions clear the filler check easily.
 */
function passesStructuralGate(text) {
  const trimmed = text.trim();

  const ws = words(trimmed);
  if (ws.length < MIN_WORDS)      return false;
  if (trimmed.length < MIN_CHARS) return false;

  // Filler-only check — strip known English filler words; anything else
  // (including Tagalog words) counts as non-filler content.
  const nonFiller = ws.filter(w => !FILLER_ONLY.has(w));
  if (nonFiller.length === 0) return false;

  // Must have either a connective/verb (English or Tagalog) OR punctuation
  const hasConnective  = ws.some(w => CONNECTIVES.has(w));
  const hasPunctuation = /[.!?]/.test(trimmed);
  if (!hasConnective && !hasPunctuation) return false;

  return true;
}

// ─── Gate 3 helpers ───────────────────────────────────────────────────────────

/**
 * Context words that add meaningful signal around an SDG keyword.
 * Extended with Tagalog SDG-activity verbs and common Filipino advocacy terms.
 */
const CONTEXT_WORDS = new Set([
  // English action / impact verbs
  'protect','clean','reduce','improve','support','build','create',
  'ensure','increase','decrease','fight','tackle','address','solve',
  'prevent','promote','develop','implement','achieve','maintain',
  'restore','conserve','manage','transform','advocate','empower',
  'educate','raise','awareness','plant','recycle','reuse','adopt',
  'commit','pledge','volunteer','donate','invest','fund','partner',
  'collaborate','mobilise','mobilize','contribute','participate',
  'join','attend','help','share','teach','learn','give','provide',
  'distribute','collect','build','repair','clean','rescue','assist',
  // English measurable / outcome concepts
  'access','quality','equity','equality','justice','rights','health',
  'poverty','hunger','energy','water','sanitation','education','gender',
  'inequality','growth','innovation','infrastructure','peace','climate',
  'biodiversity','emissions','carbon','pollution','waste','recycling',
  'renewable','sustainable','community','society','economy','policy',
  'goal','target','initiative','programme','program','project','plan',
  'impact','outcome','benefit','change','solution','action','effort',
  'progress','challenge','crisis','issue','problem','awareness',
  'children','youth','women','elderly','indigenous','disabled','farmers',
  'students','teachers','nurses','doctors','workers','families',
  // English causal / relational tokens
  'because','therefore','helps','enables','causes','leads','results',
  'affects','impacts','improves','reduces','increases','threatens',
  // ── Tagalog SDG activity words ──────────────────────────────────────────
  // Planting / environment
  'nagtanim','nagtatanim','tinanim','puno','halaman','kagubatan','kalikasan',
  'kapaligiran','pagtatanim','pagtanggal','paglilinis','pagpapanatili',
  // Feeding / food security
  'pagkain','pagkakain','pagbibigay','libreng','libre','pagpapakain',
  'gutom','gutomon','probisyon','relief','pagkain','sopas','lugaw',
  // Education
  'aral','pag-aaral','edukasyon','libro','aklat','pagbabasa','turo',
  'pagtuturo','estudyante','guro','iskolar','scholarship','mag-aaral',
  // Health
  'kalusugan','ospital','gamot','bakuna','medikal','doktor','nars',
  'pagpapagaling','kabutihan','medical','libre',
  // Community / livelihood
  'komunidad','kabuhayan','trabaho','tulong','pagtulong','samahan',
  'barangay','serbisyo','serbisyong','programa','proyekto','aktibidad',
  // Advocacy / campaigns
  'kampanya','pagtataguyod','karapatan','katarungan','kapayapaan',
  'pagbabago','pag-unlad','development','sustainability','makabuluhan',
  'layunin','adhikain','misyon',
  // Donations / volunteering
  'donasyon','nagdonate','nagbigay','ibinigay','naialay','naibahagi',
  'boluntaryo','nagboluntaryo','tulong','pagtulong','suporta',
  // Tagalog SDG shoutouts / advocacy phrases
  'sustainable','sdg','sdgs','goals','development',
]);

/**
 * Tagalog words that, on their own, strongly signal SDG-related content.
 * If any of these appear anywhere in the post, Gate 3 passes automatically.
 * This covers posts that mix Tagalog and English in ways the ±WINDOW check
 * might miss.
 */
const TAGALOG_SDG_SIGNALS = new Set([
  // Environment / sustainability
  'kalikasan','kapaligiran','kagubatan','puno','halaman','pagtatanim',
  'paglilinis','basura','kalinis','malinis','tubig','ilog','dagat','bundok',
  // Food / hunger
  'gutom','pagkain','pagpapakain','probisyon','ayuda','relief',
  // Education
  'edukasyon','pag-aaral','libro','aklat','paaralan','guro','estudyante',
  'mag-aaral','iskolar','pagtuturo','karunungan',
  // Health
  'kalusugan','gamot','bakuna','ospital','medikal','nars','doktor',
  // Community / livelihood
  'komunidad','kabuhayan','trabaho','maralita','mahirap','kapwa',
  'barangay','serbisyo','programa','proyekto',
  // Equality / justice
  'katarungan','kapayapaan','karapatan','pagkakapantay','pagbabago',
  // SDG/development vocabulary
  'sustainable','sdg','sdgs','mabuhay',
  // Donations / volunteering
  'donasyon','boluntaryo','nagboluntaryo','nagbigay','ibinigay','tulong',
]);

const WINDOW = 8; // slightly wider window than before (was 6)

/**
 * Gate 3: semantic depth (RELAXED).
 *
 * A post passes if ANY of the following is true:
 *   (a) An SDG keyword has a CONTEXT_WORD within ±WINDOW tokens — original check.
 *   (b) The post contains a Tagalog SDG signal word (TAGALOG_SDG_SIGNALS).
 *   (c) The post has enough non-filler, non-SDG words to indicate the user
 *       described a real activity (threshold: 3+ meaningful tokens). This
 *       handles naturally-written captions where the SDG connection is clear
 *       from the overall sentence without requiring a keyword to land next
 *       to a context word.
 *
 * The goal: users just need to describe what they did. They don't need to
 * explicitly explain why it matters or prove sustainability literacy.
 */
function passesSemanticGate(text) {
  const ws = words(text);
  if (ws.length === 0) return false;

  // (b) Tagalog SDG signal — fast path
  if (ws.some(w => TAGALOG_SDG_SIGNALS.has(w))) return true;

  // Identify SDG keyword positions
  const sdgPositions = ws.reduce((acc, w, i) => {
    if (isSDGAligned(w)) acc.push(i);
    return acc;
  }, []);

  if (sdgPositions.length === 0) {
    // No individually SDG-keyword-matching words — alignment comes from phrases.
    // Trust gate 2 and apply the content-richness check below.
  } else {
    // (a) SDG keyword + nearby context word
    for (const pos of sdgPositions) {
      const lo = Math.max(0, pos - WINDOW);
      const hi = Math.min(ws.length - 1, pos + WINDOW);
      for (let j = lo; j <= hi; j++) {
        if (j !== pos && CONTEXT_WORDS.has(ws[j])) return true;
      }
    }
  }

  // (c) Content-richness fallback:
  // If the post has 3+ words that are neither pure English filler nor
  // stop-words, treat the post as having enough real content. This allows
  // naturally-written captions ("I donated my old books to orphaned children")
  // to pass without needing to match the strict keyword-window pattern.
  const meaningfulTokens = ws.filter(w =>
    !FILLER_ONLY.has(w) &&
    // Exclude very short purely grammatical English words
    !(w.length <= 2 && /^[a-z]+$/.test(w))
  );
  if (meaningfulTokens.length >= 3) return true;

  return false;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns true only when text passes ALL three gates.
 * Result is memoised — identical inputs are free after the first call.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function checkSDGAlignment(text) {
  if (!text || !text.trim()) return false;
  const key = text.trim();
  if (_cache.has(key)) return _cache.get(key);

  // Gate 1 — structural quality
  if (!passesStructuralGate(key)) return _setCache(key, false);

  // Gate 2 — existing keyword match (unchanged behaviour)
  if (!isSDGAligned(key))         return _setCache(key, false);

  // Gate 3 — semantic depth (relaxed)
  if (!passesSemanticGate(key))   return _setCache(key, false);

  return _setCache(key, true);
}

/**
 * Returns a human-readable error message when alignment fails, or null on pass.
 *
 * @param {string} text
 * @returns {string|null}
 */
export function getSDGAlignmentError(text) {
  if (!text || !text.trim()) return "Please write something before posting.";

  const key = text.trim();
  const ws  = words(key);

  if (ws.length < MIN_WORDS || key.length < MIN_CHARS) {
    return `Your caption is too short. Please write at least ${MIN_WORDS} words describing your SDG-related activity.`;
  }

  if (!passesStructuralGate(key)) {
    return "Your caption needs a bit more detail. Try writing a short sentence about what you did or what you're sharing.";
  }

  if (!isSDGAligned(key)) {
    return "Your post doesn't seem to be related to the SDGs. Try mentioning the activity or cause you're supporting.";
  }

  if (!passesSemanticGate(key)) {
    return "Your caption is almost there! Just add a word or two about what you did or what it's for, and you're good to go.";
  }

  return null;
}