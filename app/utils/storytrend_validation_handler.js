/**
 * storytrend_validation_handler.js
 * app/utils/storytrend_validation_handler.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * ── PIPELINE ──────────────────────────────────────────────────────────────────
 *
 *   IMAGES → uploadForValidation() (app/lib/cloudinary.js)
 *     Uses captioning load balancer across 3 accounts.
 *     Returns analysisText (AI caption) for Claude to reason about.
 *
 *   VIDEOS → getVideoKeyframeUrls() (app/lib/cloudinary.js)
 *     Video uploaded by the route, publicId + duration passed here.
 *     2–3 JPEG frame URLs built, fetched in parallel, sent to Claude Haiku vision.
 *     No add-ons. No polling. No ffmpeg.
 *
 *   CAPTIONS → Claude Haiku text prompt (unchanged).
 *
 * ── CHANGES FROM PREVIOUS VERSION ────────────────────────────────────────────
 *   - Google Auto-Tagging removed entirely (was: categorization: 'google_tagging').
 *   - extractTags() removed — no longer needed.
 *   - uploadForTrendValidation() rebuilt: images use captioning, videos skip upload.
 *   - validateTrendRelevance() now accepts analysisText + frameUrls instead of mediaTags.
 *   - JOIN prompt rebuilt around caption/frame description instead of tag list.
 *   - NEW TREND prompt rebuilt similarly.
 *   - ffmpeg frame extraction removed — never worked reliably (ENOENT on Windows).
 *   - All Cloudinary instance declarations removed — imported from app/lib/cloudinary.js.
 */

import { Readable }          from 'stream';
import { anthropicValidation, MODEL } from './content_validation_model';
import {
  uploadForValidation,
  getVideoKeyframeUrls,
} from '@/app/lib/cloudinary';

// ── Duration gate ─────────────────────────────────────────────────────────────
const MAX_VIDEO_DURATION_SECS = 15;

// ── Helpers ───────────────────────────────────────────────────────────────────
function parseClaudeJSON(rawText, stage) {
  const cleaned = rawText.trim()
    .replace(/^```json\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error(`[parseClaudeJSON] Stage ${stage} — parse failed: ${e.message}`);
    console.error(`[parseClaudeJSON] Raw: ${rawText.slice(0, 400)}`);
    throw new Error(`Claude Stage ${stage} returned unparseable JSON: ${e.message}`);
  }
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
    ),
  ]);
}

// ── Video duration extraction (buffer-based, no ffmpeg) ───────────────────────
function getVideoDurationFromBuffer(buffer, mimeType) {
  try {
    if (mimeType.includes('mp4') || mimeType.includes('quicktime') || mimeType.includes('mov')) {
      return extractMp4Duration(buffer);
    }
    if (mimeType.includes('webm') || mimeType.includes('matroska')) {
      return extractWebmDuration(buffer);
    }
    return extractMp4Duration(buffer) ?? extractWebmDuration(buffer);
  } catch (err) {
    console.warn('[getVideoDurationFromBuffer] parse error:', err.message);
    return null;
  }
}

function extractMp4Duration(buffer) {
  const MAX_SCAN = Math.min(buffer.length, 5 * 1024 * 1024);
  let i = 0;
  while (i < MAX_SCAN - 8) {
    const size    = buffer.readUInt32BE(i);
    const boxType = buffer.slice(i + 4, i + 8).toString('ascii');
    if (size < 8 || size > MAX_SCAN) { i++; continue; }
    if (boxType === 'mvhd') {
      const version = buffer[i + 8];
      if (version === 0) {
        const timescale = buffer.readUInt32BE(i + 8 + 1 + 3 + 4 + 4);
        const duration  = buffer.readUInt32BE(i + 8 + 1 + 3 + 4 + 4 + 4);
        if (timescale > 0) return duration / timescale;
      } else if (version === 1) {
        const timescale = buffer.readUInt32BE(i + 8 + 4 + 8 + 8);
        const durHi     = buffer.readUInt32BE(i + 8 + 4 + 8 + 8 + 4);
        const durLo     = buffer.readUInt32BE(i + 8 + 4 + 8 + 8 + 4 + 4);
        if (timescale > 0) return (durHi * 0x100000000 + durLo) / timescale;
      }
      return null;
    }
    i += size;
  }
  return null;
}

function extractWebmDuration(buffer) {
  const MAX_SCAN = Math.min(buffer.length, 5 * 1024 * 1024);

  function readVint(buf, offset) {
    const b0 = buf[offset];
    if (b0 === undefined) return null;
    let width, mask;
    if      (b0 & 0x80) { width = 1; mask = 0x7f; }
    else if (b0 & 0x40) { width = 2; mask = 0x3f; }
    else if (b0 & 0x20) { width = 3; mask = 0x1f; }
    else if (b0 & 0x10) { width = 4; mask = 0x0f; }
    else if (b0 & 0x08) { width = 5; mask = 0x07; }
    else if (b0 & 0x04) { width = 6; mask = 0x03; }
    else if (b0 & 0x02) { width = 7; mask = 0x01; }
    else if (b0 & 0x01) { width = 8; mask = 0x00; }
    else return null;
    if (offset + width > buf.length) return null;
    let value = b0 & mask;
    for (let j = 1; j < width; j++) value = (value << 8) | buf[offset + j];
    return { value, width };
  }

  let timecodeScaleNs = 1_000_000;
  let duration        = null;

  for (let i = 0; i < MAX_SCAN - 12; i++) {
    if (buffer[i] === 0x2A && buffer[i + 1] === 0xD7 && buffer[i + 2] === 0xB1) {
      const s = readVint(buffer, i + 3);
      if (s && s.value <= 8) {
        let val = 0;
        for (let k = 0; k < s.value; k++) val = (val * 256) + buffer[i + 3 + s.width + k];
        if (val > 0) timecodeScaleNs = val;
      }
    }
    if (buffer[i] === 0x44 && buffer[i + 1] === 0x89) {
      const s = readVint(buffer, i + 2);
      if (s && (s.value === 4 || s.value === 8)) {
        const dataStart = i + 2 + s.width;
        if (dataStart + s.value <= buffer.length) {
          const slice  = buffer.slice(dataStart, dataStart + s.value);
          const tmpBuf = Buffer.alloc(8);
          slice.copy(tmpBuf, 8 - s.value);
          const raw = tmpBuf.readDoubleBE(0);
          if (isFinite(raw) && raw > 0) {
            duration = (raw * timecodeScaleNs) / 1_000_000_000;
            break;
          }
        }
      }
    }
  }
  return duration;
}

export function validateVideoDuration(buffer, mimeType) {
  const duration = getVideoDurationFromBuffer(buffer, mimeType);
  console.log(`[validateVideoDuration] detected: ${duration !== null ? `${duration.toFixed(2)}s` : 'unknown'} | ${mimeType}`);

  if (duration === null) {
    console.warn('[validateVideoDuration] Could not determine duration — fail-open');
    return { ok: true, detectedDuration: null };
  }
  if (duration > MAX_VIDEO_DURATION_SECS) {
    return {
      ok: false,
      detectedDuration: duration,
      reason: `Your video is ${Math.ceil(duration)} seconds long. Stories only support videos up to ${MAX_VIDEO_DURATION_SECS} seconds. Please trim your video before uploading.`,
    };
  }
  return { ok: true, detectedDuration: duration };
}

// ── Frame fetcher ─────────────────────────────────────────────────────────────
async function fetchFrameAsBase64(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Frame fetch failed: ${response.status} — ${url}`);
  const arrayBuffer = await response.arrayBuffer();
  return {
    base64:    Buffer.from(arrayBuffer).toString('base64'),
    mediaType: response.headers.get('content-type') || 'image/jpeg',
  };
}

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

// ── User-facing error messages ────────────────────────────────────────────────
const USER_ERRORS = {
  joinNoMedia:  "We couldn't analyse your media. Please try uploading a different photo or video.",
  joinNoMatch:  "Your photo or video doesn't appear to match this trend. Please attach media that shows you participating in this specific activity.",
  newTrendFail: "Your photo or video doesn't appear to be related to any SDG activity. Make sure your media and caption clearly show a real sustainability or community contribution.",
  noSignal:     'Please attach a photo or video so we can verify your story.',
  parseError:   'Something went wrong during validation. Please try again.',
  unavailable:  'Validation is temporarily unavailable. Please try again in a moment.',
};

// ── callClaude helper ─────────────────────────────────────────────────────────
async function callClaude(systemPrompt, userContent, maxTokens = 150) {
  const response = await anthropicValidation.messages.create({
    model:       MODEL,
    max_tokens:  maxTokens,
    temperature: 0,
    system: [
      {
        type:          'text',
        text:          systemPrompt,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [{ role: 'user', content: userContent }],
  });

  const usage = response.usage;
  if (usage) {
    console.log(
      `[callClaude] tokens — in: ${usage.input_tokens}, out: ${usage.output_tokens}, ` +
      `cache_write: ${usage.cache_creation_input_tokens ?? 0}, cache_read: ${usage.cache_read_input_tokens ?? 0}`
    );
  }
  return response.content?.[0]?.text ?? '';
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT A: Join trend — visual match check
// Input: analysisText (image caption) OR frames (video keyframes) + trend info
// ─────────────────────────────────────────────────────────────────────────────
const JOIN_SYSTEM_PROMPT = `You are a strict content validator for AmbagPlus, a platform for documenting real Sustainable Development Goal (SDG) contributions. Your job is to decide whether what is physically visible in a user's media directly matches the trend they are joining. The user caption is NOT available and must NOT be considered. Base your decision entirely on the visual content. YOUR DEFAULT IS REJECTION. Approve only when the visual content clearly and directly confirms the trend activity. Respond ONLY with valid JSON. No markdown. No preamble.`;

function buildJoinPromptText({ trendCaption, trendHashtags, analysisText }) {
  const hashtagBlock = trendHashtags?.length
    ? `Trend hashtags: ${trendHashtags.join(', ')}`
    : '';

  return (
    `TREND BEING JOINED:\n` +
    `Trend caption: "${trendCaption ?? ''}"\n` +
    `${hashtagBlock}\n\n` +
    `AI DESCRIPTION OF SUBMITTED MEDIA:\n` +
    `"${analysisText}"\n\n` +
    `Does the visual content described above directly match the trend activity?\n\n` +
    `APPROVE if the description names objects, scenes, or actions you would expect to\n` +
    `physically see in this specific trend.\n\n` +
    `REJECT if the description is only broadly related, clearly different, or too generic\n` +
    `(e.g. "a person standing outdoors" alone is not enough for a beach cleanup trend).\n\n` +
    `Respond ONLY with valid JSON:\n` +
    `{\n  "relevant": true | false,\n  "internalReason": "One sentence for server logs."\n}`
  );
}

function buildJoinPromptVision({ trendCaption, trendHashtags, frames }) {
  const hashtagBlock = trendHashtags?.length
    ? `Trend hashtags: ${trendHashtags.join(', ')}`
    : '';

  const imageBlocks = frames.map(({ base64, mediaType }) => ({
    type:   'image',
    source: { type: 'base64', media_type: mediaType, data: base64 },
  }));

  const textBlock = {
    type: 'text',
    text: (
      `TREND BEING JOINED:\n` +
      `Trend caption: "${trendCaption ?? ''}"\n` +
      `${hashtagBlock}\n\n` +
      `These are ${frames.length} keyframes from the user's submitted video (max 15 seconds).\n` +
      `Does the visual content across these frames directly match the trend activity?\n\n` +
      `APPROVE if the frames show objects, scenes, or actions you would expect to\n` +
      `physically see in this specific trend.\n\n` +
      `REJECT if frames are only broadly related, clearly different, or too generic.\n\n` +
      `Respond ONLY with valid JSON:\n` +
      `{\n  "relevant": true | false,\n  "internalReason": "One sentence for server logs."\n}`
    ),
  };

  return [...imageBlocks, textBlock];
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT B: New trend — SDG alignment check (caption + visual)
// ─────────────────────────────────────────────────────────────────────────────
const NEW_TREND_SYSTEM_PROMPT = `You are a strict content moderator for AmbagPlus, a platform exclusively for documenting REAL, VERIFIABLE Sustainable Development Goal (SDG) contributions. Decide whether a user's caption and media together show a genuine, real-world SDG contribution or initiative. YOUR DEFAULT IS REJECTION. Approve only when the evidence is clear and specific. Respond ONLY with valid JSON. No markdown. No preamble.`;

function buildNewTrendPromptText({ caption, analysisText }) {
  const captionBlock = caption?.trim()
    ? `Trend caption: "${caption.trim()}"`
    : `Trend caption: (none provided)`;

  const mediaBlock = analysisText
    ? `AI description of submitted media (what is physically visible):\n"${analysisText}"`
    : `Media description: NONE — could not be analysed.`;

  return (
    `SUBMITTED CONTENT:\n${captionBlock}\n${mediaBlock}\n\n` +
    `REJECT IMMEDIATELY if:\n` +
    `  - Media shows gaming, entertainment, personal dining, nightlife, pure selfie, or generic lifestyle.\n` +
    `  - Media description contradicts the caption (description is ground truth).\n` +
    `  - Caption is only vague sentiment: "saving the planet", "I love nature", "being green".\n\n` +
    `APPROVE if caption names a specific SDG event/program/organisation AND media shows a\n` +
    `recognisable SDG environment (cleanup, planting, medical, feeding, education, livelihood, relief).\n\n` +
    `SDG REFERENCE:\n${SDG_LIST}\n\n` +
    `Respond ONLY with valid JSON:\n` +
    `{\n  "sdgApproved": true | false,\n  "internalReason": "One sentence for server logs."\n}`
  );
}

function buildNewTrendPromptVision({ caption, frames }) {
  const captionBlock = caption?.trim()
    ? `Trend caption: "${caption.trim()}"`
    : `Trend caption: (none provided)`;

  const imageBlocks = frames.map(({ base64, mediaType }) => ({
    type:   'image',
    source: { type: 'base64', media_type: mediaType, data: base64 },
  }));

  const textBlock = {
    type: 'text',
    text: (
      `SUBMITTED CONTENT:\n${captionBlock}\n\n` +
      `These are ${frames.length} keyframes from the user's submitted video (max 15 seconds).\n` +
      `Analyze all frames together with the caption to determine SDG alignment.\n\n` +
      `REJECT IMMEDIATELY if frames show gaming, entertainment, personal dining,\n` +
      `nightlife, pure selfie, or generic lifestyle — OR if frames contradict the caption.\n` +
      `Caption is vague sentiment alone (no specific event/program) → REJECT.\n\n` +
      `APPROVE if caption names a specific SDG event/program/organisation AND frames show\n` +
      `a recognisable SDG environment (cleanup, planting, medical, feeding, education, etc.).\n\n` +
      `SDG REFERENCE:\n${SDG_LIST}\n\n` +
      `Respond ONLY with valid JSON:\n` +
      `{\n  "sdgApproved": true | false,\n  "internalReason": "One sentence for server logs."\n}`
    ),
  };

  return [...imageBlocks, textBlock];
}

// ── uploadForTrendValidation ──────────────────────────────────────────────────
/**
 * Uploads an image for trend validation using the captioning balancer.
 * Returns { analysisText, publicId, instance } for the caller to use + clean up.
 *
 * Videos are NOT uploaded here — the route uploads the video and passes
 * publicId + duration to validateTrendRelevance() which builds frameUrls.
 */
export async function uploadForTrendValidation({ buffer, mimeType }) {
  const t0 = Date.now();
  console.log(`[uploadForTrendValidation] ▶ ${mimeType}, ${buffer.length} bytes`);

  if (!mimeType.startsWith('image/')) {
    return { error: 'uploadForTrendValidation only handles images.' };
  }

  const result = await uploadForValidation({ buffer, mimeType, folder: 'trend-validation' });
  console.log(`[uploadForTrendValidation] ✓ done in ${Date.now() - t0}ms`);
  return result;
}

// ── Main entry point ──────────────────────────────────────────────────────────
/**
 * validateTrendRelevance()
 *
 * JOIN existing trend (isNewTrend=false):
 *   - Caption is ignored entirely.
 *   - Images: analysisText (caption from AI) must visually match trend.
 *   - Videos: frameUrls fetched + sent to Claude Haiku vision.
 *   - No visual evidence at all → reject immediately.
 *
 * START new trend (isNewTrend=true):
 *   - Caption + visual both evaluated for SDG alignment.
 *   - Visual contradiction always overrides a good caption.
 *
 * @param {object}   params
 * @param {string}   params.trendCaption
 * @param {string[]} [params.trendHashtags]
 * @param {string}   [params.caption]         — user caption (new trend only)
 * @param {string}   [params.analysisText]    — AI caption from image upload
 * @param {string[]} [params.frameUrls]       — keyframe URLs from video upload
 * @param {boolean}  [params.isNewTrend]
 * @param {Buffer}   [params.mediaBuffer]     — raw buffer for duration pre-flight
 * @param {string}   [params.mediaMimeType]
 */
export async function validateTrendRelevance({
  trendCaption,
  trendHashtags  = [],
  caption,
  analysisText   = null,
  frameUrls      = [],
  isNewTrend     = false,
  mediaBuffer    = null,
  mediaMimeType  = null,
}) {
  const t0         = Date.now();
  const hasCaption = typeof analysisText === 'string' && analysisText.trim().length > 0;
  const hasFrames  = Array.isArray(frameUrls) && frameUrls.length > 0;

  console.log(`[validateTrendRelevance] ▶ START — isNewTrend=${isNewTrend} | trend: "${trendCaption}"`);
  console.log(`[validateTrendRelevance]   hasCaption(AI)=${hasCaption}, hasFrames=${hasFrames} (${frameUrls.length})`);

  // ── Duration gate ─────────────────────────────────────────────────────────
  if (mediaBuffer && mediaMimeType?.startsWith('video/')) {
    const durationCheck = validateVideoDuration(mediaBuffer, mediaMimeType);
    if (!durationCheck.ok) {
      console.warn(`[validateTrendRelevance] ✗ Duration gate: ${durationCheck.detectedDuration?.toFixed(2)}s`);
      return { relevant: false, reason: durationCheck.reason };
    }
    console.log(`[validateTrendRelevance] ✓ Duration OK — ${durationCheck.detectedDuration !== null ? `${durationCheck.detectedDuration.toFixed(2)}s` : 'unknown'}`);
  }

  // ════════════════════════════════════════════════════════════════════════
  // JOIN EXISTING TREND
  // ════════════════════════════════════════════════════════════════════════
  if (!isNewTrend) {
    if (!hasCaption && !hasFrames) {
      console.warn('[validateTrendRelevance] JOIN — no visual evidence, auto-reject');
      return { relevant: false, reason: USER_ERRORS.joinNoMedia };
    }

    try {
      let raw;

      if (hasFrames) {
        // Vision path — fetch frames and send to Claude
        console.log(`[validateTrendRelevance] JOIN vision path — fetching ${frameUrls.length} frames`);
        const frames = await withTimeout(
          Promise.all(frameUrls.map(fetchFrameAsBase64)),
          15_000, 'JOIN/fetchFrames'
        );
        const userContent = buildJoinPromptVision({ trendCaption, trendHashtags, frames });
        raw = await withTimeout(
          callClaude(JOIN_SYSTEM_PROMPT, userContent, 150),
          25_000, 'JOIN/vision'
        );
      } else {
        // Text path — image caption
        console.log('[validateTrendRelevance] JOIN text path — using AI caption');
        const userContent = buildJoinPromptText({ trendCaption, trendHashtags, analysisText });
        raw = await withTimeout(
          callClaude(JOIN_SYSTEM_PROMPT, userContent, 150),
          20_000, 'JOIN/text'
        );
      }

      console.log(`[validateTrendRelevance] JOIN raw: ${raw.slice(0, 300)}`);

      let parsed;
      try { parsed = parseClaudeJSON(raw, 'join'); }
      catch { return { relevant: false, reason: USER_ERRORS.parseError }; }

      const relevant = Boolean(parsed.relevant);
      console.log(`[validateTrendRelevance] JOIN: relevant=${relevant} | "${parsed.internalReason}"`);
      console.log(`[validateTrendRelevance] ✓ DONE in ${Date.now() - t0}ms`);

      return {
        relevant,
        reason: relevant ? parsed.internalReason : USER_ERRORS.joinNoMatch,
      };

    } catch (err) {
      console.error(`[validateTrendRelevance] JOIN error: ${err.message}`);
      return { relevant: false, reason: USER_ERRORS.unavailable };
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // START NEW TREND
  // ════════════════════════════════════════════════════════════════════════
  const hasUserCaption = !!caption?.trim();

  if (!hasCaption && !hasFrames && !hasUserCaption) {
    console.warn('[validateTrendRelevance] NEW TREND — no signal, rejecting');
    return { relevant: false, reason: USER_ERRORS.noSignal };
  }

  try {
    let raw;

    if (hasFrames) {
      // Vision path
      console.log(`[validateTrendRelevance] NEW TREND vision path — fetching ${frameUrls.length} frames`);
      const frames = await withTimeout(
        Promise.all(frameUrls.map(fetchFrameAsBase64)),
        15_000, 'NEW_TREND/fetchFrames'
      );
      const userContent = buildNewTrendPromptVision({ caption, frames });
      raw = await withTimeout(
        callClaude(NEW_TREND_SYSTEM_PROMPT, userContent, 150),
        25_000, 'NEW_TREND/vision'
      );
    } else {
      // Text path
      console.log('[validateTrendRelevance] NEW TREND text path — using AI caption');
      const userContent = buildNewTrendPromptText({ caption, analysisText });
      raw = await withTimeout(
        callClaude(NEW_TREND_SYSTEM_PROMPT, userContent, 150),
        20_000, 'NEW_TREND/text'
      );
    }

    console.log(`[validateTrendRelevance] NEW TREND raw: ${raw.slice(0, 300)}`);

    let parsed;
    try { parsed = parseClaudeJSON(raw, 'newTrend'); }
    catch { return { relevant: false, reason: USER_ERRORS.parseError }; }

    const approved = Boolean(parsed.sdgApproved);
    console.log(`[validateTrendRelevance] NEW TREND: approved=${approved} | "${parsed.internalReason}"`);
    console.log(`[validateTrendRelevance] ✓ DONE in ${Date.now() - t0}ms`);

    return {
      relevant: approved,
      reason:   approved ? parsed.internalReason : USER_ERRORS.newTrendFail,
    };

  } catch (err) {
    console.error(`[validateTrendRelevance] NEW TREND error: ${err.message}`);
    return { relevant: false, reason: USER_ERRORS.unavailable };
  }
}