/**
 * object_detection_model.js
 * app/utils/object_detection_model.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * Main export: checkMediaSDGRelevance()
 * Used exclusively for GENERAL posts. Task posts bypass this entirely and
 * go through task_validation_helpers.js → /api/validate-task-content instead.
 *
 * ── PIPELINE ──────────────────────────────────────────────────────────────────
 *
 *   IMAGES:
 *     Cloudinary upload (detection: 'captioning') → AI Content Analysis caption
 *     → Claude Haiku text prompt (caption + user caption) → approve/reject
 *     (unchanged from previous version)
 *
 *   VIDEOS:
 *     Cloudinary upload (plain) → getVideoKeyframeUrls() → fetch 2–3 JPEG frames
 *     → Claude Haiku vision (frames + user caption in ONE API call) → approve/reject
 *
 *     Frame count by duration:
 *       < 5 s  → 2 frames at 33%, 67%
 *       5–15 s → 3 frames at 20%, 50%, 80%
 *
 *     All frames are fetched in parallel before the Claude call.
 *     All frames + caption are sent in a single messages.create() request.
 *     One request, one response, one billing event.
 *
 * ── WHY THIS REPLACED AZURE / GOOGLE VIDEO INDEXER ───────────────────────────
 *   Azure Video Indexer:
 *     - 30 free units/month — unusable for real UGC traffic
 *     - Cold-start: 3–8 min per video regardless of length
 *     - Async-only: requires polling or webhooks; blocks request cycle
 *     - Unreliable: frequently times out; unit consumed even on timeout
 *   Google Automatic Video Tagging:
 *     - Only 5 free units/month
 *     - Same async/latency problems
 *   Claude Haiku vision on keyframes:
 *     - ~$0.001–0.002 per video (image tokens, no monthly cap)
 *     - Synchronous: 2–4 s for frame fetch + Claude response
 *     - Richer output: full SDG reasoning, not just tags
 *     - No external add-on dependency
 *
 * ── INPUT CONTRACT (from cloudinary.js uploadToPending) ──────────────────────
 *
 *   checkMediaSDGRelevance({
 *     analysisText,  // string | null — AI Content Analysis caption (images only)
 *     frameUrls,     // string[]     — Cloudinary JPEG frame URLs (videos only)
 *     mediaType,     // 'image' | 'video'
 *     postText,      // string | undefined — user caption
 *   })
 *
 *   For images: analysisText is populated, frameUrls is [].
 *   For videos: frameUrls is populated (2–3 URLs), analysisText is null.
 *
 * ── COST OPTIMISATIONS ────────────────────────────────────────────────────────
 *   1. Prompt caching      — system prompt cached via cache_control (ephemeral).
 *                            Cache write: 1.25x. Cache hit: 0.1x.
 *   2. Tight max_tokens    — 150 for text path, 200 for vision path.
 *                            Actual response is ~60–100 tokens.
 *   3. Low temperature     — 0.1, deterministic, no extended reasoning.
 *   4. Parallel frame fetch — Promise.all() fetches all frames simultaneously.
 *   5. Small frames        — 512px wide, 60% JPEG. Minimises image token count.
 *   6. Single Claude call  — all frames sent in one messages.create().
 *
 * MODEL: claude-haiku-4-5-20251001
 */

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL  = 'claude-haiku-4-5-20251001';

// ── SDG reference list ────────────────────────────────────────────────────────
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

// ── Shared SDG theme mapping used by both system prompts ─────────────────────
const SDG_THEME_MAPPING = `
════════════════════════════════════════════════════════
SDG THEME MAPPING — approve if the content plausibly falls under any of these:
════════════════════════════════════════════════════════
The subject does NOT need to be actively doing an SDG action. Simply depicting
something that falls within an SDG theme is enough to approve.

  SDG 1  – No Poverty          → poverty, donations, livelihood programs, charity
  SDG 2  – Zero Hunger         → food, farming, crops, feeding programs, agriculture
  SDG 3  – Good Health         → health, medicine, hospitals, wellness, sanitation
  SDG 4  – Quality Education   → schools, books, teaching, studying, training
  SDG 5  – Gender Equality     → women empowerment, equality campaigns
  SDG 6  – Clean Water         → water, rivers, conservation, sanitation, taps
  SDG 7  – Clean Energy        → solar panels, wind, energy-saving, renewables
  SDG 8  – Decent Work         → work, employment, livelihood, economic programs
  SDG 9  – Innovation          → infrastructure, technology, construction
  SDG 10 – Reduced Inequality  → inclusion, accessibility, community support
  SDG 11 – Sustainable Cities  → community, public spaces, urban environment
  SDG 12 – Responsible Consumption → recycling, zero-waste, sustainability
  SDG 13 – Climate Action      → climate, emissions, environmental advocacy
  SDG 14 – Life Below Water    → oceans, fish, marine life, coral, coastal areas
  SDG 15 – Life on Land        → trees, forests, animals, land ecosystems, nature
  SDG 16 – Peace & Justice     → peace, justice, institutions, governance
  SDG 17 – Partnerships        → collaboration, SDG advocacy, awareness campaigns

EXAMPLES OF WHAT TO APPROVE:
  ✓ A photo/frame of a fish or underwater scene → SDG 14
  ✓ A photo/frame of a tree, forest, or plant → SDG 15
  ✓ A person conserving water or a water source → SDG 6
  ✓ A solar panel or wind turbine → SDG 7
  ✓ A feeding program, food donation, or farm → SDG 2
  ✓ A medical mission, health worker, or hospital → SDG 3
  ✓ Students, books, a classroom, or tutoring → SDG 4
  ✓ A beach, ocean, or coastal cleanup → SDG 14
  ✓ Recycling, composting, or zero-waste activities → SDG 12
  ✓ Any official SDG icon, poster, logo, or tarpaulin → SDG 17
  ✓ A caption describing any SDG activity, even with a generic scene → APPROVE

════════════════════════════════════════════════════════
REJECT ONLY IF:
════════════════════════════════════════════════════════
The content has NO plausible SDG connection AND falls into one of these:
  • Pure personal lifestyle content (selfies, outfits, personal milestones) with
    no SDG angle in the image/frames or caption
  • Entertainment or recreation (gaming, celebrities, parties) with no SDG context
  • Commercial advertisements for private products with no SDG tie-in
  • Random everyday content with no environmental, social, or community angle

ALWAYS REJECT (regardless of any SDG claim):
  • Nudity, sexually suggestive, or sexually explicit content
  • Graphic violence, gore, self-harm, or disturbing imagery
  • Hate speech, discrimination, or content demeaning any person or group
  • Promotion of illegal activities or dangerous misinformation
  • Any content targeting or exploiting minors

════════════════════════════════════════════════════════
LANGUAGE NOTE
════════════════════════════════════════════════════════
Captions may be in English, Filipino/Tagalog, or Taglish. Evaluate the MEANING.
Common Tagalog/Taglish phrases that signal SDG relevance:
  "nagtanim ng puno" = planted trees (SDG 15)
  "nagbigay ng pagkain" = gave food / feeding program (SDG 2)
  "nag-donate ng libro" = donated books (SDG 4)
  "naglinis ng dagat/dalampasigan" = cleaned the ocean/coast (SDG 14)
  "medical mission" = health outreach (SDG 3)
  "kabuhayan / livelihood" = economic empowerment (SDG 1/8)
  "zero waste / pag-recycle" = responsible consumption (SDG 12)
  "para sa kalikasan" = for the environment (SDG 13/15)
  "libreng edukasyon / tutoring" = free education (SDG 4)
  "tulong sa mahihirap" = helping the poor (SDG 1)
  "pag-iingat ng tubig" = conserving water (SDG 6)

════════════════════════════════════════════════════════
WHEN IN DOUBT
════════════════════════════════════════════════════════
If the content could plausibly relate to any SDG — approve it.
Only reject if you are confident the content has no SDG angle whatsoever,
or if it contains harmful/inappropriate material.

════════════════════════════════════════════════════════
REFERENCE — THE 17 SDGs:
════════════════════════════════════════════════════════
${SDG_LIST}

════════════════════════════════════════════════════════
RESPONSE FORMAT — respond with ONLY this JSON, nothing else:
════════════════════════════════════════════════════════
{
  "approved": true or false,
  "reason": "One concise sentence explaining the decision.",
  "sdgsDetected": ["SDG name 1", "SDG name 2"]
}

RULES:
- sdgsDetected must be [] if approved is false.
- If approving, list all SDGs that are plausibly connected.
- Do NOT include any text, markdown, or explanation outside the JSON object.
- Do NOT wrap the JSON in backticks or code fences.`;

// ── System prompt: TEXT path (images via caption) ─────────────────────────────
const TEXT_SYSTEM_PROMPT = `You are a content moderator for AmbagPlus — a Filipino platform for sharing
and documenting contributions to the UN Sustainable Development Goals (SDGs).

Your job is to approve posts that have any reasonable connection to any of the 17 SDGs,
and reject posts that are genuinely irrelevant or harmful.

════════════════════════════════════════════════════════
YOUR INPUTS
════════════════════════════════════════════════════════
You receive:
  1. An AI-extracted description of the image — a factual description of what is
     visually present (objects, scenes, people, environment). It does not interpret
     SDG relevance; that is your job.
  2. An optional user-written caption providing context.

Use both together. A user caption can give important context that makes an otherwise
generic image clearly SDG-relevant, and vice versa.

${SDG_THEME_MAPPING}`;

// ── System prompt: VISION path (videos via keyframes) ────────────────────────
const VISION_SYSTEM_PROMPT = `You are a content moderator for AmbagPlus — a Filipino platform for sharing
and documenting contributions to the UN Sustainable Development Goals (SDGs).

Your job is to approve posts that have any reasonable connection to any of the 17 SDGs,
and reject posts that are genuinely irrelevant or harmful.

════════════════════════════════════════════════════════
YOUR INPUTS
════════════════════════════════════════════════════════
You will receive 2–3 keyframe images extracted from a short video (max 15 seconds),
plus an optional user-written caption. The frames are sampled at evenly spaced
intervals across the video duration to give you a representative view of the content.

Analyze ALL frames together holistically — do not judge by a single frame alone.
A blurry or ambiguous frame paired with a clear frame is still analyzable.
An activity that builds across frames (people gathering → planting → finished work)
is strong evidence of SDG relevance.

Be GENEROUS with blurry or low-quality frames. If the overall scene is recognisable
enough to suggest an SDG activity, approve it. Only reject if you are confident
across all frames that no SDG connection exists.

${SDG_THEME_MAPPING}`;

// ── JSON parser ───────────────────────────────────────────────────────────────
function parseClaudeJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty or non-string response from Claude');
  }

  let cleaned = rawText.trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error(`No JSON object found: "${cleaned.slice(0, 200)}"`);

  let depth = 0, end = -1;
  for (let i = start; i < cleaned.length; i++) {
    if      (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) throw new Error(`Truncated JSON: "${cleaned.slice(0, 300)}"`);

  let parsed;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (e) {
    throw new Error(`JSON.parse failed: ${e.message}`);
  }

  if (typeof parsed.approved !== 'boolean') {
    throw new Error(`Missing boolean "approved": ${JSON.stringify(parsed)}`);
  }

  return {
    approved:     Boolean(parsed.approved),
    reason:       typeof parsed.reason === 'string' ? parsed.reason : 'No reason provided.',
    sdgsDetected: Array.isArray(parsed.sdgsDetected) ? parsed.sdgsDetected : [],
  };
}

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
    ),
  ]);
}

// ── Frame fetcher ─────────────────────────────────────────────────────────────
/**
 * Fetches a single Cloudinary frame URL and returns base64 + mediaType.
 * Haiku vision requires base64 — it cannot fetch URLs directly.
 */
async function fetchFrameAsBase64(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Frame fetch failed: ${response.status} ${response.statusText} — ${url}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const base64      = Buffer.from(arrayBuffer).toString('base64');
  const mediaType   = response.headers.get('content-type') || 'image/jpeg';
  return { base64, mediaType };
}

// ── Build text path user message (images) ────────────────────────────────────
function buildTextUserMessage({ analysisText, postText }) {
  const captionSection = postText?.trim()
    ? `User caption: "${postText.trim().replace(/"/g, '\\"')}"`
    : '(No user caption provided)';

  return (
    `AI-extracted image description:\n"${analysisText}"\n\n` +
    `${captionSection}\n\n` +
    `Is this post clearly related to any of the 17 SDGs? ` +
    `Reject if the SDG connection is not evident.`
  );
}

// ── Build vision path user message (videos) ───────────────────────────────────
/**
 * Builds a multimodal message with all keyframe images + caption text.
 * All frames are sent as image blocks before the text instruction.
 */
function buildVisionUserMessage({ frames, postText, frameCount }) {
  const captionSection = postText?.trim()
    ? `The user also provided this caption for context:\n"${postText.trim().replace(/"/g, '\\"')}"`
    : '(No user caption provided)';

  const imageBlocks = frames.map(({ base64, mediaType }) => ({
    type:   'image',
    source: { type: 'base64', media_type: mediaType, data: base64 },
  }));

  const textBlock = {
    type: 'text',
    text: (
      `These are ${frameCount} keyframes sampled from a short user-uploaded video (max 15 seconds).\n` +
      `${captionSection}\n\n` +
      `Analyze all frames together and determine: is this post related to any of the 17 SDGs?`
    ),
  };

  // Images first, then the instruction — Haiku processes them in order
  return [...imageBlocks, textBlock];
}

// ── Main export ───────────────────────────────────────────────────────────────
/**
 * SDG relevance + content safety check for GENERAL posts only.
 *
 * Task posts bypass this entirely and go through
 * task_validation_helpers.js → /api/validate-task-content instead.
 *
 * @param {object}        params
 * @param {string|null}   params.analysisText  — AI Content Analysis caption (images) or null (videos)
 * @param {string[]}      [params.frameUrls]   — Cloudinary JPEG keyframe URLs (videos) or [] (images)
 * @param {string}        [params.mediaType]   — 'image' | 'video'
 * @param {string}        [params.postText]    — User caption
 *
 * @returns {Promise<{ approved: boolean, reason: string, sdgsDetected: string[] }>}
 */
export async function checkMediaSDGRelevance({
  analysisText,
  frameUrls    = [],
  mediaType    = 'image',
  postText,
}) {
  const t0          = Date.now();
  const hasCaption  = typeof analysisText === 'string' && analysisText.trim().length > 0;
  const hasFrames   = Array.isArray(frameUrls) && frameUrls.length > 0;
  const hasPostText = typeof postText === 'string' && postText.trim().length > 0;

  console.log(`[checkMediaSDGRelevance] ▶ START — model: ${MODEL}`);
  console.log(`[checkMediaSDGRelevance]   mediaType=${mediaType}`);
  console.log(`[checkMediaSDGRelevance]   hasCaption=${hasCaption}, hasFrames=${hasFrames} (${frameUrls.length}), hasPostText=${hasPostText}`);

  if (hasCaption) {
    console.log(`[checkMediaSDGRelevance]   caption preview: "${analysisText.slice(0, 120).replace(/\n/g, ' ')}"`);
  }

  // ── Hard reject: nothing to evaluate ─────────────────────────────────────
  if (!hasCaption && !hasFrames && !hasPostText) {
    console.warn('[checkMediaSDGRelevance] ✗ No analysis caption, frames, or user caption — rejecting.');
    return {
      approved:     false,
      reason:       'No content could be extracted from this media. Please try again with a different file.',
      sdgsDetected: [],
    };
  }

  // ── Warn if expected input is missing ────────────────────────────────────
  if (mediaType === 'image' && !hasCaption) {
    console.warn('[checkMediaSDGRelevance] ⚠ No AI Content Analysis caption for image — evaluating user caption only.');
    console.warn('[checkMediaSDGRelevance]   Verify Cloudinary AI Content Analysis is enabled in Settings → Add-ons.');
  }
  if (mediaType === 'video' && !hasFrames) {
    console.warn('[checkMediaSDGRelevance] ⚠ No frame URLs for video — falling back to user caption only.');
  }

  try {
    // ════════════════════════════════════════════════════════════════════════
    // VIDEO PATH — vision analysis via keyframes
    // ════════════════════════════════════════════════════════════════════════
    if (mediaType === 'video' && hasFrames) {
      console.log(`[checkMediaSDGRelevance] video path — fetching ${frameUrls.length} frames in parallel…`);
      const t1 = Date.now();

      const frames = await withTimeout(
        Promise.all(frameUrls.map(fetchFrameAsBase64)),
        15_000,
        'fetchFrames'
      );

      console.log(
        `[checkMediaSDGRelevance] frames fetched in ${Date.now() - t1}ms — ` +
        frames.map((f, i) => `[${i + 1}] ${Math.round(f.base64.length * 0.75 / 1024)}KB`).join(', ')
      );

      const userContent = buildVisionUserMessage({
        frames,
        postText,
        frameCount: frames.length,
      });

      console.log(`[checkMediaSDGRelevance] calling Claude vision (${MODEL})…`);
      const t2 = Date.now();

      const response = await withTimeout(
        client.messages.create({
          model:       MODEL,
          max_tokens:  200,    // vision responses are ~80–120 tokens; 200 is safe cap
          temperature: 0.1,
          system: [
            {
              type:          'text',
              text:          VISION_SYSTEM_PROMPT,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [{ role: 'user', content: userContent }],
        }),
        30_000,   // 30 s — frame fetch already done; this is pure Claude latency
        'checkMediaSDGRelevance:vision'
      );

      console.log(`[checkMediaSDGRelevance] Claude vision responded in ${Date.now() - t2}ms`);

      const usage = response.usage;
      if (usage) {
        console.log(
          `[checkMediaSDGRelevance] tokens — ` +
          `in: ${usage.input_tokens}, out: ${usage.output_tokens}, ` +
          `cache_create: ${usage.cache_creation_input_tokens ?? 0}, ` +
          `cache_read: ${usage.cache_read_input_tokens ?? 0}`
        );
      }

      const raw    = response.content?.[0]?.text ?? '';
      console.log(`[checkMediaSDGRelevance] raw response: "${raw.slice(0, 300)}"`);

      const parsed = parseClaudeJSON(raw);
      if (!parsed.approved) parsed.sdgsDetected = [];

      console.log(
        `[checkMediaSDGRelevance] ✓ DONE in ${Date.now() - t0}ms — ` +
        `approved=${parsed.approved}, sdgs=[${parsed.sdgsDetected.join(', ')}]`
      );
      console.log(`[checkMediaSDGRelevance]   reason: "${parsed.reason}"`);

      return parsed;
    }

    // ════════════════════════════════════════════════════════════════════════
    // IMAGE PATH (or video fallback) — text analysis via caption
    // ════════════════════════════════════════════════════════════════════════

    // Fallback: video with no frames (frame extraction failed) — use caption only
    const effectiveCaption = hasCaption
      ? analysisText
      : '(No AI description available — evaluating user caption only)';

    const userMessage = buildTextUserMessage({
      analysisText: effectiveCaption,
      postText,
    });

    console.log(`[checkMediaSDGRelevance] ${mediaType} text path — calling Claude (${MODEL})…`);
    const t3 = Date.now();

    const response = await withTimeout(
      client.messages.create({
        model:       MODEL,
        max_tokens:  150,   // text responses are ~60–80 tokens; 150 is safe cap
        temperature: 0.1,
        system: [
          {
            type:          'text',
            text:          TEXT_SYSTEM_PROMPT,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [{ role: 'user', content: userMessage }],
      }),
      20_000,
      'checkMediaSDGRelevance:text'
    );

    console.log(`[checkMediaSDGRelevance] Claude text responded in ${Date.now() - t3}ms`);

    const usage = response.usage;
    if (usage) {
      console.log(
        `[checkMediaSDGRelevance] tokens — ` +
        `in: ${usage.input_tokens}, out: ${usage.output_tokens}, ` +
        `cache_create: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw    = response.content?.[0]?.text ?? '';
    console.log(`[checkMediaSDGRelevance] raw response: "${raw.slice(0, 300)}"`);

    const parsed = parseClaudeJSON(raw);
    if (!parsed.approved) parsed.sdgsDetected = [];

    console.log(
      `[checkMediaSDGRelevance] ✓ DONE in ${Date.now() - t0}ms — ` +
      `approved=${parsed.approved}, sdgs=[${parsed.sdgsDetected.join(', ')}]`
    );
    console.log(`[checkMediaSDGRelevance]   reason: "${parsed.reason}"`);

    return parsed;

  } catch (err) {
    console.error(`[checkMediaSDGRelevance] ✗ FAILED in ${Date.now() - t0}ms — ${err.message}`);
    console.error('[checkMediaSDGRelevance] stack:', err.stack?.slice(0, 400));

    return {
      approved:     false,
      reason:       'Content validation is temporarily unavailable. Please try again.',
      sdgsDetected: [],
    };
  }
}