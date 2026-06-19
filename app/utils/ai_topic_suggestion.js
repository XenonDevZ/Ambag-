/**
 * ai_topic_suggestion.js
 * app/utils/ai_topic_suggestion.js
 *
 * SERVER-SIDE ONLY. Never import this file in a Client Component.
 * Called from API routes to generate SDG-related post topic suggestions.
 *
 * EXPORTS:
 *   generateTopicSuggestions()  — SERVER-SIDE ONLY. Generates 5 SDG topic
 *     suggestions via Anthropic SDK (prompt-cached, claude-haiku-4-5-20251001):
 *       • 1 trending world topic mapped to an SDG (refreshes daily)
 *       • 4 interesting/impactful SDG topics (rotates every 6 hours)
 *
 * Returns:
 *   {
 *     trending: { title, caption, sdg, sdgNumber },
 *     interesting: [
 *       { title, caption, sdg, sdgNumber },
 *       ...  (4 items)
 *     ]
 *   }
 *
 * COST OPTIMISATIONS (in order of impact):
 *   1. Prompt caching    — System prompt cached via cache_control API.
 *      Cache writes cost 1.25×, but cache hits cost 0.1×.
 *   2. Server-side cache — Results are memoised in module-level memory keyed
 *      by the 6-hour bucket. Subsequent requests within the same bucket skip
 *      the API call entirely (zero tokens, zero cost).
 *   3. Trimmed output    — max_tokens: 900 (actual response is ~600 tokens).
 *   4. Low-ish temp      — 0.7 for creative variety, still reasonable.
 *   5. Time-seeded prompts — date/6h bucket passed in user message so the
 *      model rotates content without re-caching the system prompt.
 *   6. Single call       — trending + interesting in one request, not two.
 *   7. Pre-flight guard  — in-flight dedup prevents parallel requests from
 *      triggering multiple simultaneous API calls for the same bucket.
 *
 * FAIL-OPEN POLICY:
 *   Any API error returns a static fallback set so the UI never breaks.
 *
 * MODEL: claude-haiku-4-5-20251001
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * CHANGELOG
 * ─────────────────────────────────────────────────────────────────────────────
 * v2 — Caching & token-limit overhaul (mirrors caption_moderation.js):
 *   - ADDED: Server-side in-memory result cache keyed by 6-hour bucket.
 *     Cache TTL matches the rotation window so UI and server always agree.
 *   - ADDED: In-flight dedup promise — concurrent requests for the same
 *     bucket share a single Claude call rather than fan-out to N calls.
 *   - ADDED: cache_control: { type: 'ephemeral' } on the system prompt for
 *     Anthropic prompt caching (identical pattern to caption_moderation.js).
 *   - ADDED: withTimeout() wrapper (25 s) to match caption_moderation.js.
 *   - ADDED: detailed token-usage logging (input / output / cache_creation /
 *     cache_read) so cost savings are visible in server logs.
 *   - max_tokens kept at 900 (response is ~600 tokens); added inline comment.
 */

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

// ── SDG reference ─────────────────────────────────────────────────────────────
const SDG_LIST = `
1.  No Poverty
2.  Zero Hunger
3.  Good Health and Well-Being
4.  Quality Education
5.  Gender Equality
6.  Clean Water and Sanitation
7.  Affordable and Clean Energy
8.  Decent Work and Economic Growth
9.  Industry, Innovation and Infrastructure
10. Reduced Inequalities
11. Sustainable Cities and Communities
12. Responsible Consumption and Production
13. Climate Action
14. Life Below Water
15. Life on Land
16. Peace, Justice and Strong Institutions
17. Partnerships for the Goals
`.trim();

// ── Cached system prompt ──────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are a creative writing assistant for AmbagPlus — a Filipino community SDG social media platform. Your job is to suggest compelling, shareable post topics that inspire real community action.

════════════════════════════════════════════════════════
YOUR TASK
════════════════════════════════════════════════════════

Generate exactly 5 SDG-related post topic suggestions for a user who wants to contribute but doesn't know what to write about.

STRUCTURE:
  • 1 TRENDING topic — Something genuinely happening in the world RIGHT NOW that connects to an SDG. This should be a real global or regional issue, event, or movement that people are actively talking about. Anchor it to a specific, concrete SDG.
  • 4 INTERESTING topics — Diverse, thought-provoking SDG topics that are impactful, surprising, or emotionally resonant. Spread these across DIFFERENT SDGs. Avoid repeating the same SDG number more than once across the 4.

════════════════════════════════════════════════════════
TOPIC QUALITY STANDARDS
════════════════════════════════════════════════════════

Each topic must produce:

1. TITLE — 5–10 words. Compelling, specific, action-oriented or curiosity-driving.
   Good:  "Planting mangroves fights floods AND feeds fish"
   Bad:   "Climate change is important"

2. CAPTION — A pre-written post caption of 2–4 sentences the user can post as-is
   or edit. It must:
   • Sound natural, first-person, and genuine — like a real student/community
     member sharing something they care about.
   • Be specific enough to feel real (mention a concrete fact, action, or feeling).
   • End with a call to action OR a reflection question.
   • Include 1–2 relevant SDG hashtags naturally (e.g. #SDG13 #ClimateAction).
   • Be in English with a warm, Filipino community-friendly tone.
   • NOT sound like marketing copy or a press release.

3. SDG — Full SDG name (e.g. "Climate Action")

4. sdgNumber — Integer 1–17

════════════════════════════════════════════════════════
CONTENT RULES
════════════════════════════════════════════════════════

✓ Topics must be genuinely SDG-related — not just using SDG vocabulary.
✓ Trending topic must reflect something real happening in the current period.
✓ Interesting topics should span different SDGs and feel fresh, not generic.
✓ Captions must be post-ready — the user should be able to hit submit immediately.
✓ Keep captions between 60–160 words.
✓ No political candidate endorsements, no partisan content.
✓ No hate speech, no inappropriate content.
✓ Ensure diversity across SDG numbers in the 4 interesting topics.

SDG REFERENCE:
${SDG_LIST}

════════════════════════════════════════════════════════
RESPONSE FORMAT — respond with ONLY this JSON, nothing else:
════════════════════════════════════════════════════════
{
  "trending": {
    "title": "...",
    "caption": "...",
    "sdg": "...",
    "sdgNumber": 0
  },
  "interesting": [
    { "title": "...", "caption": "...", "sdg": "...", "sdgNumber": 0 },
    { "title": "...", "caption": "...", "sdg": "...", "sdgNumber": 0 },
    { "title": "...", "caption": "...", "sdg": "...", "sdgNumber": 0 },
    { "title": "...", "caption": "...", "sdg": "...", "sdgNumber": 0 }
  ]
}

CRITICAL:
- Do NOT include any text, explanation, or markdown outside the JSON.
- Do NOT wrap JSON in backticks or code fences.
- interesting array must have EXACTLY 4 items.
- All SDG numbers must be integers 1–17.
- Captions must be complete, natural sentences — not bullet points or fragments.`;

// ── Time bucket helpers ───────────────────────────────────────────────────────

/**
 * Returns a daily seed string (YYYY-MM-DD) for trending topic rotation.
 */
function getDailySeed() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns a 6-hour bucket string for interesting topic rotation.
 * e.g. "2024-01-15-bucket-2" (changes at 00:00, 06:00, 12:00, 18:00 UTC)
 */
function getSixHourBucket() {
  const now    = new Date();
  const date   = now.toISOString().slice(0, 10);
  const bucket = Math.floor(now.getUTCHours() / 6);
  return `${date}-bucket-${bucket}`;
}

// ── Server-side result cache ──────────────────────────────────────────────────
// Keyed by the 6-hour bucket string. Each entry: { data, expiresAt }.
// Prevents repeated API calls when multiple users hit the endpoint within
// the same rotation window.
const _resultCache   = new Map();    // bucketKey → { data, expiresAt }
const CACHE_TTL_MS   = 6 * 60 * 60 * 1000; // 6 hours

// In-flight dedup: if a request for the same bucket is already in progress,
// subsequent callers await the same promise instead of spawning a new call.
const _inFlight      = new Map();    // bucketKey → Promise

// ── Robust JSON parser ────────────────────────────────────────────────────────
function parseTopicsJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty or non-string response from Claude');
  }

  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error(`No JSON object found in Claude response: "${cleaned.slice(0, 200)}"`);
  }

  let depth = 0;
  let end   = -1;
  for (let i = start; i < cleaned.length; i++) {
    if      (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }

  if (end === -1) {
    throw new Error(`Truncated JSON in Claude response: "${cleaned.slice(0, 300)}"`);
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (parseErr) {
    throw new Error(`JSON.parse failed: ${parseErr.message}`);
  }

  if (!parsed.trending || !Array.isArray(parsed.interesting) || parsed.interesting.length !== 4) {
    throw new Error(`Invalid topic structure: ${JSON.stringify(parsed).slice(0, 200)}`);
  }

  const validateTopic = (t, label) => {
    if (!t.title || !t.caption || !t.sdg || typeof t.sdgNumber !== 'number') {
      throw new Error(`Invalid topic shape for ${label}: ${JSON.stringify(t)}`);
    }
    return {
      title:     String(t.title).trim(),
      caption:   String(t.caption).trim(),
      sdg:       String(t.sdg).trim(),
      sdgNumber: Math.max(1, Math.min(17, Math.round(t.sdgNumber))),
    };
  };

  return {
    trending:    validateTopic(parsed.trending, 'trending'),
    interesting: parsed.interesting.map((t, i) => validateTopic(t, `interesting[${i}]`)),
  };
}

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms, label) {
  const timer = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
  );
  return Promise.race([promise, timer]);
}

// ── Static fallback ───────────────────────────────────────────────────────────
const FALLBACK_TOPICS = {
  trending: {
    title:     'Global heat records shatter — what can we do?',
    caption:   "Record-breaking temperatures are hitting communities around the world, and the science is clear: we need urgent climate action. I've been thinking about the small changes I can make — switching off unnecessary appliances, choosing public transport, eating less meat. Every action counts when multiplied across millions of people. What's one climate habit you've started this year? #SDG13 #ClimateAction",
    sdg:       'Climate Action',
    sdgNumber: 13,
  },
  interesting: [
    {
      title:     'One in ten people still lacks safe drinking water',
      caption:   "It blew my mind to learn that around 771 million people worldwide still don't have access to safe drinking water. That's nearly 10% of humanity. Clean water is a basic human right, yet so many communities — including some here in the Philippines — still struggle with this daily. Water is life. Supporting water sanitation projects and responsible water use is something we can all do. #SDG6 #CleanWater",
      sdg:       'Clean Water and Sanitation',
      sdgNumber: 6,
    },
    {
      title:     'Girls who stay in school change everything',
      caption:   "Every additional year of schooling for a girl increases her future earnings by up to 10%. But millions of girls still drop out due to poverty, child marriage, or lack of safe schools. Education is the single most powerful tool we have against inequality. If you're an educator, a parent, or just a community member — advocating for girls' education is one of the highest-impact things you can do. #SDG4 #SDG5 #QualityEducation",
      sdg:       'Quality Education',
      sdgNumber: 4,
    },
    {
      title:     'Urban food forests are feeding whole neighborhoods',
      caption:   "Community-led food forests are popping up in cities across Southeast Asia — spaces where anyone can harvest fruits, vegetables, and herbs for free. It's food security, community building, and urban greening all in one. Imagine if every barangay had a corner like this. Food should never be something people have to worry about. Have you seen or been part of any urban farming initiatives near you? #SDG2 #ZeroHunger",
      sdg:       'Zero Hunger',
      sdgNumber: 2,
    },
    {
      title:     'E-waste is the world\'s fastest growing trash problem',
      caption:   "We upgrade our phones every two years, but where does the old one go? Global e-waste hit 62 million tonnes in 2022 — and only 22% was properly recycled. Toxic chemicals from discarded electronics leak into soil and water, harming communities near informal dump sites. Before you toss your next device, look for an e-waste collection drive near you. Responsible consumption starts with one decision. #SDG12 #ResponsibleConsumption",
      sdg:       'Responsible Consumption and Production',
      sdgNumber: 12,
    },
  ],
};

// ── Core API call (never called directly — always via the cache layer) ────────
async function _fetchFromClaude(dailySeed, sixHourSeed) {
  console.log(`[generateTopicSuggestions] Calling Claude (${MODEL}) with prompt caching…`);
  const t1 = Date.now();

  const response = await withTimeout(
    client.messages.create({
      model:       MODEL,
      max_tokens:  900,   // actual response is ~600 tokens; 900 gives headroom
      temperature: 0.7,
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' }, // ← prompt caching
        },
      ],
      messages: [
        {
          role:    'user',
          content: `Generate topic suggestions for today.

Context for rotation:
- Daily seed (for trending topic): ${dailySeed}
- Six-hour seed (for interesting topics): ${sixHourSeed}

Use these seeds to ensure the topics feel fresh and varied for this time period. The trending topic should reflect what is genuinely happening in the world around ${dailySeed}. The 4 interesting topics should be a diverse spread across different SDG numbers.`,
        },
      ],
    }),
    25_000,
    'generateTopicSuggestions',
  );

  console.log(`[generateTopicSuggestions] Claude responded in ${Date.now() - t1}ms`);

  const usage = response.usage;
  if (usage) {
    console.log(
      `[generateTopicSuggestions] Token usage — ` +
      `input: ${usage.input_tokens}, ` +
      `output: ${usage.output_tokens}, ` +
      `cache_creation: ${usage.cache_creation_input_tokens ?? 0}, ` +
      `cache_read: ${usage.cache_read_input_tokens ?? 0}`
    );
  }

  const raw = response.content?.[0]?.text ?? '';
  console.log(`[generateTopicSuggestions] Raw response (preview): "${raw.slice(0, 300)}"`);

  return parseTopicsJSON(raw);
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT — generateTopicSuggestions
// SERVER-SIDE ONLY.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @returns {Promise<{
 *   trending:    { title: string, caption: string, sdg: string, sdgNumber: number },
 *   interesting: Array<{ title: string, caption: string, sdg: string, sdgNumber: number }>
 * }>}
 */
export async function generateTopicSuggestions() {
  const dailySeed   = getDailySeed();
  const sixHourSeed = getSixHourBucket();
  const bucketKey   = sixHourSeed; // cache key — changes every 6 hours

  console.log(`[generateTopicSuggestions] ▶ START — daily: ${dailySeed}, 6h: ${sixHourSeed}`);
  const t0 = Date.now();

  // ── 1. Server-side result cache hit ────────────────────────────────────────
  const cached = _resultCache.get(bucketKey);
  if (cached && Date.now() < cached.expiresAt) {
    console.log(
      `[generateTopicSuggestions] ✓ CACHE HIT (${bucketKey}) — ` +
      `serving cached result in ${Date.now() - t0}ms`
    );
    return cached.data;
  }

  // ── 2. In-flight dedup ─────────────────────────────────────────────────────
  // If another request for the same bucket is already awaiting Claude,
  // piggyback on it instead of spawning a duplicate API call.
  if (_inFlight.has(bucketKey)) {
    console.log(`[generateTopicSuggestions] ⏳ IN-FLIGHT — awaiting existing request for ${bucketKey}`);
    try {
      return await _inFlight.get(bucketKey);
    } catch {
      // The original caller already logged the error and will return fallback.
      // We return fallback here too so this caller doesn't throw.
      return FALLBACK_TOPICS;
    }
  }

  // ── 3. New API call ────────────────────────────────────────────────────────
  const callPromise = (async () => {
    try {
      const parsed = await _fetchFromClaude(dailySeed, sixHourSeed);

      // Store in result cache
      _resultCache.set(bucketKey, { data: parsed, expiresAt: Date.now() + CACHE_TTL_MS });

      // Evict stale buckets (keep at most last 2 to avoid unbounded growth)
      if (_resultCache.size > 2) {
        const oldestKey = _resultCache.keys().next().value;
        _resultCache.delete(oldestKey);
      }

      console.log(
        `[generateTopicSuggestions] ✓ DONE in ${Date.now() - t0}ms — ` +
        `trending SDG ${parsed.trending.sdgNumber}, ` +
        `interesting SDGs [${parsed.interesting.map(t => t.sdgNumber).join(', ')}]`
      );

      return parsed;

    } catch (err) {
      console.error(`[generateTopicSuggestions] ✗ FAILED in ${Date.now() - t0}ms — ${err.message}`);
      console.error('[generateTopicSuggestions] stack:', err.stack?.slice(0, 400));
      return FALLBACK_TOPICS;

    } finally {
      _inFlight.delete(bucketKey);
    }
  })();

  _inFlight.set(bucketKey, callPromise);
  return callPromise;
}