/**
 * task_validation_helpers.js
 * app/utils/task_validation_helpers.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * ── PIPELINE ──────────────────────────────────────────────────────────────────
 *
 *   IMAGES → uploadForValidation() (app/lib/cloudinary.js)
 *     Uses captioning load balancer. Returns analysisText (AI caption).
 *     Claude receives: AI caption + user caption + task details.
 *
 *   VIDEOS → getVideoKeyframeUrls() (app/lib/cloudinary.js)
 *     Video uploaded by the route, publicId + duration passed here.
 *     2–3 JPEG frames fetched in parallel, sent to Claude Haiku vision.
 *     Claude receives: frames + user caption + task details.
 *
 * ── CHANGES FROM PREVIOUS VERSION ────────────────────────────────────────────
 *   - Google Auto-Tagging (categorization: 'google_tagging') removed entirely.
 *   - extractTags() removed.
 *   - uploadForTaskValidation() rebuilt: images use captioning balancer via
 *     uploadForValidation(), videos skip upload entirely.
 *   - validateTaskRelevance() now accepts analysisText + frameUrls instead of mediaTags.
 *   - buildTaskValidationPrompt() now has text + vision variants.
 *   - All Cloudinary instance declarations removed — imported from app/lib/cloudinary.js.
 */

import { anthropicValidation, MODEL } from './content_validation_model';
import {
  uploadForValidation,
  getVideoKeyframeUrls,
} from '@/app/lib/cloudinary';

// ── Helpers ───────────────────────────────────────────────────────────────────
function parseClaudeJSON(rawText) {
  const cleaned = rawText.trim()
    .replace(/^```json\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const parsed = JSON.parse(cleaned);
  return {
    relevant: Boolean(parsed.relevant),
    reason:   parsed.reason ?? 'No reason provided.',
  };
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
    ),
  ]);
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

// ── System prompt (shared — cached for both text + vision calls) ──────────────
const SYSTEM_PROMPT = `You are a content validator for AmbagPlus daily tasks. Your job is to determine if the user's post content is relevant to the specific task they're completing. The post has already passed a general SDG check — your job is only to confirm it matches THIS specific task. Respond ONLY with valid JSON. No markdown. No preamble.`;

// ── Text path prompt (image: AI caption + user caption) ──────────────────────
function buildTextPrompt({ taskTitle, taskDescription, caption, analysisText }) {
  const captionSection = caption?.trim()
    ? `User's caption: "${caption.trim()}"`
    : '(No caption provided)';

  const mediaSection = analysisText
    ? `AI description of the submitted image (what is physically visible):\n"${analysisText}"`
    : '(No AI image description available)';

  return `
TASK DETAILS:
Title: "${taskTitle}"
Description: ${taskDescription || 'Complete this task by posting relevant content.'}

USER CONTENT:
${captionSection}

${mediaSection}

════════════════════════════════════════════════════════
VALIDATION RULES:
════════════════════════════════════════════════════════

1. CAPTION WITH DIRECT QUOTE → NEAR-AUTOMATIC APPROVE
   If the caption contains text in quotation marks relating to the task subject
   (reading, books, authors, etc.), treat this as strong proof. APPROVE unless
   the quote is obviously unrelated.

2. READING / LITERATURE TASKS
   APPROVE if caption discusses a book, author, quote, or reading experience —
   even if the AI description is generic (book, pages, still life).

3. VISUAL ACTIVITY TASKS (planting, cleanup, cooking, etc.)
   AI description should show evidence of the activity. A detailed caption
   describing the activity in specific terms is sufficient even without
   perfectly matching description.

4. GENUINE ATTEMPT RULE
   If the user clearly made a genuine, specific effort → APPROVE.
   Reserve rejection for posts that are obviously unrelated to this task.

5. REJECT ONLY WHEN CLEARLY WRONG
   Example: Task is "plant a tree" but post is about a feeding program.
   Even if both are SDG-related, reject if they don't match THIS task.

Respond ONLY with valid JSON:
{
  "relevant": true | false,
  "reason": "One concise sentence explaining why."
}
`.trim();
}

// ── Vision path prompt (video: frames + user caption) ────────────────────────
function buildVisionPrompt({ taskTitle, taskDescription, caption, frameCount }) {
  const captionSection = caption?.trim()
    ? `User's caption: "${caption.trim()}"`
    : '(No caption provided)';

  return `
TASK DETAILS:
Title: "${taskTitle}"
Description: ${taskDescription || 'Complete this task by posting relevant content.'}

USER CONTENT:
${captionSection}

The ${frameCount} images above are keyframes extracted from the user's submitted video
(max 15 seconds). Analyze all frames together with the caption.

════════════════════════════════════════════════════════
VALIDATION RULES:
════════════════════════════════════════════════════════

1. READING / LITERATURE TASKS
   APPROVE if caption discusses a book, author, quote, or reading experience,
   even if frames only show a book or person reading.

2. VISUAL ACTIVITY TASKS (planting, cleanup, cooking, etc.)
   Frames should show evidence of the activity. A detailed caption describing
   the specific activity is sufficient even if frames are partially blurry.

3. GENUINE ATTEMPT RULE
   If the user clearly made a genuine, specific effort → APPROVE.
   Reserve rejection for posts obviously unrelated to this task.

4. REJECT ONLY WHEN CLEARLY WRONG
   Example: Task is "plant a tree" but frames show a feeding program.
   Even if both are SDG-related, reject if they don't match THIS task.

Respond ONLY with valid JSON:
{
  "relevant": true | false,
  "reason": "One concise sentence explaining why."
}
`.trim();
}

// ── Upload image for task validation ─────────────────────────────────────────
/**
 * Uploads an image using the captioning balancer and returns analysisText.
 * Videos are NOT uploaded here — the route uploads the video and passes
 * publicId + duration to validateTaskRelevance().
 *
 * @param {object} params
 * @param {Buffer} params.buffer
 * @param {string} params.mimeType
 * @returns {Promise<{ analysisText: string|null, publicId: string|null, instance: object|null, error?: string }>}
 */
export async function uploadForTaskValidation({ buffer, mimeType }) {
  const t0 = Date.now();
  console.log(`[uploadForTaskValidation] ▶ ${mimeType}, ${buffer.length} bytes`);

  if (!mimeType.startsWith('image/')) {
    return { error: 'uploadForTaskValidation only handles images.' };
  }

  const result = await uploadForValidation({ buffer, mimeType, folder: 'task-validation' });
  console.log(`[uploadForTaskValidation] ✓ done in ${Date.now() - t0}ms`);
  return result;
}

// ── Validate task relevance ───────────────────────────────────────────────────
/**
 * Validates whether user content is relevant to the specific task.
 * Only called after the post has already passed the SDG gate.
 *
 * @param {object}      params
 * @param {string}      params.taskTitle
 * @param {string}      [params.taskDescription]
 * @param {string}      [params.caption]         — user caption
 * @param {string|null} [params.analysisText]    — AI caption from image upload
 * @param {string[]}    [params.frameUrls]       — keyframe URLs from video upload
 *
 * @returns {Promise<{ relevant: boolean, reason: string }>}
 */
export async function validateTaskRelevance({
  taskTitle,
  taskDescription,
  caption,
  analysisText = null,
  frameUrls    = [],
}) {
  const t0        = Date.now();
  const hasFrames = Array.isArray(frameUrls) && frameUrls.length > 0;

  console.log(`[validateTaskRelevance] ▶ START — task: "${taskTitle}"`);
  console.log(`[validateTaskRelevance]   caption: ${caption ? `"${caption.slice(0, 80)}"` : '(none)'}`);
  console.log(`[validateTaskRelevance]   analysisText: ${analysisText ? 'yes' : 'none'} | frameUrls: ${frameUrls.length}`);

  try {
    let response;

    if (hasFrames) {
      // ── Vision path (video) ───────────────────────────────────────────
      console.log(`[validateTaskRelevance] vision path — fetching ${frameUrls.length} frames`);
      const frames = await withTimeout(
        Promise.all(frameUrls.map(fetchFrameAsBase64)),
        15_000, 'validateTaskRelevance/fetchFrames'
      );

      const imageBlocks = frames.map(({ base64, mediaType }) => ({
        type:   'image',
        source: { type: 'base64', media_type: mediaType, data: base64 },
      }));

      const textBlock = {
        type: 'text',
        text: buildVisionPrompt({ taskTitle, taskDescription, caption, frameCount: frames.length }),
      };

      response = await withTimeout(
        anthropicValidation.messages.create({
          model:       MODEL,
          max_tokens:  150,
          temperature: 0,
          system: [
            {
              type:          'text',
              text:          SYSTEM_PROMPT,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [{ role: 'user', content: [...imageBlocks, textBlock] }],
        }),
        25_000, 'validateTaskRelevance/vision'
      );

    } else {
      // ── Text path (image caption or caption-only) ─────────────────────
      console.log('[validateTaskRelevance] text path — using AI caption + user caption');
      const userPrompt = buildTextPrompt({ taskTitle, taskDescription, caption, analysisText });

      response = await withTimeout(
        anthropicValidation.messages.create({
          model:       MODEL,
          max_tokens:  150,
          temperature: 0,
          system: [
            {
              type:          'text',
              text:          SYSTEM_PROMPT,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [{ role: 'user', content: userPrompt }],
        }),
        20_000, 'validateTaskRelevance/text'
      );
    }

    const usage = response.usage;
    if (usage) {
      console.log(
        `[validateTaskRelevance] tokens — ` +
        `in: ${usage.input_tokens}, out: ${usage.output_tokens}, ` +
        `cache_write: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw    = response.content?.[0]?.text ?? '';
    const parsed = parseClaudeJSON(raw);

    console.log(
      `[validateTaskRelevance] ✓ DONE in ${Date.now() - t0}ms — relevant=${parsed.relevant}`
    );
    console.log(`[validateTaskRelevance]   reason: "${parsed.reason}"`);

    return parsed;

  } catch (err) {
    console.error(`[validateTaskRelevance] ✗ FAILED in ${Date.now() - t0}ms: ${err.message}`);
    return {
      relevant: false,
      reason:   `Validation error: ${err.message ?? 'Unknown'}`,
    };
  }
}