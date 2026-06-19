/**
 * app/api/validate-challenge-entry/route.js
 *
 * POST /api/validate-challenge-entry
 *
 * Validates that a user's caption + media files are genuinely relevant
 * to a specific challenge (its description + instructions).
 *
 * Accepts JSON body (NOT multipart/form-data — FormData POSTs are
 * misidentified as Server Actions by Next.js App Router / Turbopack):
 * {
 *   // ── Multi-file (preferred) ──────────────────────────────────────────
 *   mediaFiles: [
 *     { fileBase64: string, fileMimeType: string, fileName: string },
 *     ...
 *   ]
 *
 *   // ── Legacy single-file fallback (still supported) ───────────────────
 *   fileBase64:   string   — base64-encoded file contents (no data-URL prefix)
 *   fileMimeType: string   — e.g. "image/jpeg", "video/mp4"
 *   fileName:     string   — original file name (informational)
 *
 *   // ── Challenge context (always required) ─────────────────────────────
 *   challengeName:         string
 *   challengeDescription:  string
 *   challengeInstructions: string
 *   challengeTags:         string[] (optional)
 *   caption:               string  (optional)
 * }
 *
 * Returns:
 *   200 { relevant: true,  reason: string }
 *   200 { relevant: false, reason: string }
 *   400 on missing fields
 *   500 on unexpected errors
 *
 * ── MIGRATION NOTE ────────────────────────────────────────────────────────────
 * Migrated from Google Gemini 2.5 Flash → Claude Haiku 4.5
 * (claude-haiku-4-5-20251001) to match the rest of the moderation pipeline.
 *
 * WHY NOT TAG-BASED (like object_detection_model.js):
 *   validate-challenge-entry runs BEFORE moderate-media, so no Cloudinary
 *   upload has occurred yet and no tags are available. Vision is required here.
 *
 * VISION STRATEGY:
 *   • Images → Claude base64 vision (fully supported)
 *   • Videos → Claude does not accept raw base64 video inline. Since this
 *     validation runs before any Cloudinary upload, we fall back to
 *     text-only assessment (caption + challenge context). This is still
 *     meaningful — the caption is the primary signal for video entries.
 *     The SDG gate in moderate-media provides a second safety net.
 *
 * COST OPTIMISATIONS:
 *   • System prompt cached via cache_control: { type: 'ephemeral' }
 *   • max_tokens: 200 (actual response ~60 tokens)
 *   • temperature: 0.1 for deterministic JSON output
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { NextResponse } from 'next/server';
import Anthropic        from '@anthropic-ai/sdk';

export const dynamic     = 'force-dynamic';
export const maxDuration = 60;
export const runtime     = 'nodejs';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

// ── Cached system prompt ──────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are a challenge-entry reviewer for a university SDG advocacy platform.

Your job is to decide whether a student's submission is genuinely relevant to the challenge they are entering.

Rules:
- The image(s) AND/OR caption (if any) should relate to the challenge topic, even loosely.
- If multiple images are provided, consider them holistically — one relevant image is enough to approve.
- For video submissions, only the caption and challenge context are available — assess based on those.
- Do NOT reject entries for being imperfect, low-quality, or informal — students are not professionals.
- DO reject entries that are clearly unrelated (e.g. a selfie caption for a recycling challenge, food described for a water conservation challenge with no relevant context).
- DO reject entries that contain inappropriate, offensive, or harmful content.
- If only media is provided (no caption), base your decision on the media alone.
- Be generous — give students the benefit of the doubt if there is any plausible connection.
- Captions may be in English, Filipino/Tagalog, or Taglish — evaluate the MEANING, not the language.

Common Tagalog/Taglish phrases to recognise:
  - "nagtanim ng puno" = planted trees
  - "nagbigay ng pagkain" = gave food
  - "naglinis ng dalampasigan/komunidad" = cleaned the coast/community
  - "nagboluntaryo" = volunteered
  - "tulong sa kapwa" = helping others
  - "para sa kalikasan" = for nature/the environment
  - "zero waste" = zero waste initiative
  - "komunidad" = community

Respond ONLY with a JSON object in this exact shape, no markdown fences:
{
  "relevant": true or false,
  "reason": "one concise sentence explaining your decision"
}`;

// ── Build user message text ───────────────────────────────────────────────────
function buildUserMessage({ challengeName, challengeDescription, challengeInstructions, challengeTags, caption, imageCount, videoCount }) {
  const tagsLine = challengeTags?.length
    ? `SDG Hashtags: ${challengeTags.join(', ')}`
    : '';

  const mediaLines = [];
  if (imageCount > 0) mediaLines.push(`${imageCount} image${imageCount > 1 ? 's' : ''} (provided below)`);
  if (videoCount > 0) mediaLines.push(`${videoCount} video${videoCount > 1 ? 's' : ''} (assess via caption only — raw video is not available at this stage)`);
  const mediaNote = mediaLines.length
    ? `The student uploaded: ${mediaLines.join(' and ')}.`
    : 'No media provided — assess caption only.';

  return `A student is submitting an entry for the following challenge:

Challenge Name: "${challengeName}"
Challenge Description: ${challengeDescription}
Challenge Instructions: ${challengeInstructions}
${tagsLine}

The student provided this caption:
"${caption || '(no caption provided)'}"

${mediaNote}

Assess whether this entry is genuinely relevant to the challenge above.`;
}

// ── Build Claude content blocks (images only) ─────────────────────────────────
// Claude Haiku 4.5 supports base64 image vision but not raw inline video.
// Videos are accounted for in the text prompt and assessed via caption.
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

function buildImageContentBlocks(files) {
  return files
    .filter(f => SUPPORTED_IMAGE_TYPES.includes(f.fileMimeType))
    .map(f => ({
      type: 'image',
      source: {
        type:       'base64',
        media_type: f.fileMimeType,
        data:       f.fileBase64,
      },
    }));
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(request) {
  try {
    const body = await request.json();

    const {
      // Multi-file payload
      mediaFiles,

      // Legacy single-file fallback
      fileBase64,
      fileMimeType          = '',
      fileName              = '',

      // Challenge context
      challengeName         = '',
      challengeDescription  = '',
      challengeInstructions = '',
      challengeTags         = [],
      caption               = '',
    } = body ?? {};

    // ── Normalise into a unified file list ────────────────────────────────
    let files = [];

    if (Array.isArray(mediaFiles) && mediaFiles.length > 0) {
      files = mediaFiles.filter(f => f?.fileBase64 && f?.fileMimeType);
    } else if (fileBase64 && fileMimeType) {
      files = [{ fileBase64, fileMimeType, fileName }];
    }

    if (files.length === 0) {
      return NextResponse.json({ error: 'No file data provided.' }, { status: 400 });
    }

    if (!challengeName || !challengeDescription) {
      return NextResponse.json({ error: 'Missing challenge details.' }, { status: 400 });
    }

    // Validate every file is an image or video
    for (const f of files) {
      const isImage = f.fileMimeType.startsWith('image/');
      const isVideo = f.fileMimeType.startsWith('video/');
      if (!isImage && !isVideo) {
        return NextResponse.json(
          { error: `Unsupported file type: ${f.fileMimeType}. Only images and videos are accepted.` },
          { status: 400 }
        );
      }
    }

    // ── Split files into images (vision) and videos (text-only) ──────────
    const imageFiles  = files.filter(f => f.fileMimeType.startsWith('image/'));
    const videoFiles  = files.filter(f => f.fileMimeType.startsWith('video/'));
    const imageBlocks = buildImageContentBlocks(imageFiles);

    const userText = buildUserMessage({
      challengeName,
      challengeDescription,
      challengeInstructions,
      challengeTags,
      caption,
      imageCount: imageFiles.length,
      videoCount: videoFiles.length,
    });

    console.log(
      `[validate-challenge-entry] Calling Claude (${MODEL}) — ` +
      `${imageFiles.length} image(s) with vision, ${videoFiles.length} video(s) text-only`
    );
    const t0 = Date.now();

    const response = await client.messages.create({
      model:       MODEL,
      max_tokens:  200,
      temperature: 0.1,
      system: [
        {
          type:          'text',
          text:          SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' }, // pays only 10% on repeat calls
        },
      ],
      messages: [
        {
          role: 'user',
          content: [
            // Image blocks first (if any), then the text prompt
            ...imageBlocks,
            { type: 'text', text: userText },
          ],
        },
      ],
    });

    console.log(`[validate-challenge-entry] Claude responded in ${Date.now() - t0}ms`);

    // Log cache usage
    const usage = response.usage;
    if (usage) {
      console.log(
        `[validate-challenge-entry] Tokens — ` +
        `input: ${usage.input_tokens}, ` +
        `output: ${usage.output_tokens}, ` +
        `cache_creation: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw     = response.content?.[0]?.text?.trim() ?? '';
    const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.error('[validate-challenge-entry] Failed to parse Claude response:', raw);
      // Fail open — a bad response should never block a legitimate submission
      return NextResponse.json({ relevant: true, reason: 'Validation passed.' });
    }

    return NextResponse.json({
      relevant: !!parsed.relevant,
      reason:   parsed.reason ?? (parsed.relevant ? 'Entry approved.' : 'Entry does not match the challenge.'),
    });

  } catch (err) {
    console.error('[validate-challenge-entry] error:', err.message);
    return NextResponse.json(
      { relevant: true, reason: 'Validation skipped due to server error.' },
      { status: 500 }
    );
  }
}