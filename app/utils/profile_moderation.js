/**
 * profile_moderation.js
 * app/utils/profile_moderation.js
 *
 * SERVER-SIDE ONLY. Never import this file in a Client Component.
 * Called from the /api/validate-profile route before Cloudinary upload.
 *
 * EXPORTS:
 *   moderateProfileImage(base64Image, mimeType)
 *     — Runs a vision-based content safety check on a profile picture via
 *       the Anthropic SDK (claude-haiku-4-5-20251001 with image input).
 *     — Returns { safe: boolean, reason: string }
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHAT IS CHECKED (reject if ANY of these are detected):
 *
 *   NUDITY & SEXUAL CONTENT
 *     - Exposed genitalia, breasts, buttocks (male or female)
 *     - Sexual acts or suggestive poses
 *     - Fetish or NSFW imagery
 *
 *   HATE SYMBOLS & CONTROVERSIAL FIGURES
 *     - Nazi imagery, swastikas, SS bolts, Hitler salutes
 *     - KKK hoods/robes, white supremacist symbols
 *     - Portraits of notorious genocidal figures (Hitler, Stalin in hate context, etc.)
 *     - Hate group logos or flags used in a hateful context
 *
 *   HATE SPEECH IN TEXT / ON OBJECTS
 *     - Racial, ethnic, gender, religious, or orientation-based slurs visible in the image
 *     - Signs, shirts, tattoos, or objects displaying hate speech
 *
 *   GRAPHIC VIOLENCE
 *     - Visible gore, severe wounds, dead bodies
 *     - Weapons being used to harm a person
 *
 *   OTHER HARMFUL CONTENT
 *     - Drug use or paraphernalia shown prominently
 *     - Self-harm imagery
 *     - Content that sexualises minors in any way (zero-tolerance)
 *
 * FAIL-CLOSED POLICY:
 *   Any API error, timeout, or JSON parse failure returns { safe: false }.
 *
 * COST OPTIMISATIONS:
 *   1. Prompt caching on system prompt (cache_control: ephemeral).
 *   2. max_tokens: 200 (response is ~80 tokens).
 *   3. temperature: 0 — fully deterministic.
 *   4. Pre-flight base64 size check before any API call.
 *
 * MODEL: claude-haiku-4-5-20251001
 */

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

// ── Cached system prompt ──────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are a profile picture content moderator for AmbagPlus — a Filipino community platform for university students focused on the UN Sustainable Development Goals.

You will be shown an image that a user wants to set as their profile picture. Your job is to determine whether the image is appropriate for a community platform used by students and educators.

════════════════════════════════════════════════════════
REJECT the image (safe: false) if it contains ANY of:
════════════════════════════════════════════════════════

NUDITY & SEXUAL CONTENT
- Exposed genitalia, bare breasts, exposed buttocks (male or female)
- Sexual acts, sexual poses, or sexually suggestive content
- Fetish imagery or NSFW content of any kind
- Any content that sexualises a person, especially minors

HATE SYMBOLS & NOTORIOUS FIGURES
- Nazi imagery: swastikas, SS lightning bolts, Hitler salutes, Nazi uniforms
- KKK imagery: hoods, robes, burning crosses
- Portraits or clear depictions of genocidal dictators (Adolf Hitler, Heinrich Himmler, etc.) where the intent is clearly celebratory or promotional
- White supremacist or hate group logos, flags, or tattoos
- Terrorist organisation insignia or flags

HATE SPEECH VISIBLE IN IMAGE
- Racial slurs, ethnic slurs, gender-based slurs, or orientation-based slurs — written on signs, clothing, tattoos, objects, or anywhere visible in the image
- Text or symbols that dehumanise any group of people

GRAPHIC VIOLENCE & GORE
- Visible severe wounds, gore, or dead bodies
- A person being actively harmed or killed
- Graphic depictions of self-harm or suicide

OTHER HARMFUL CONTENT
- Drug use (needles in use, drug consumption) shown prominently
- Weapons pointed at or used against people
- Content designed to threaten, harass, or intimidate a specific person

════════════════════════════════════════════════════════
APPROVE the image (safe: true) for:
════════════════════════════════════════════════════════
- Normal selfies, portraits, headshots
- Avatars, illustrations, cartoon characters
- Pets, landscapes, nature
- Group photos with fully clothed people
- Logos, abstract images, artwork (non-hateful)
- Filipino cultural imagery, flags, school uniforms, SDG-related imagery

════════════════════════════════════════════════════════
RESPONSE FORMAT — respond with ONLY this JSON, nothing else:
════════════════════════════════════════════════════════
{
  "safe": true or false,
  "category": "none" | "nudity" | "hate" | "violence" | "hate_speech" | "harmful_other",
  "reason": "one short sentence explaining the decision"
}

RULES:
- Do NOT include any text, explanation, or markdown outside the JSON object.
- Do NOT wrap the JSON in backticks or code fences.
- When safe is true, category must be "none".
- Be strict: when in doubt about nudity, hate symbols, or slurs, set safe to false.`;

// ── Robust JSON parser ────────────────────────────────────────────────────────
function parseProfileJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty or non-string response from Claude');
  }

  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error(`No JSON object found in response: "${cleaned.slice(0, 200)}"`);
  }

  let depth = 0;
  let end   = -1;
  for (let i = start; i < cleaned.length; i++) {
    if      (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }

  if (end === -1) {
    throw new Error(`Truncated JSON in response: "${cleaned.slice(0, 300)}"`);
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (parseErr) {
    throw new Error(`JSON.parse failed: ${parseErr.message}`);
  }

  if (typeof parsed.safe !== 'boolean') {
    throw new Error(`Missing required boolean field "safe": ${JSON.stringify(parsed)}`);
  }

  return {
    safe:     Boolean(parsed.safe),
    category: typeof parsed.category === 'string' ? parsed.category : 'none',
    reason:   typeof parsed.reason   === 'string' ? parsed.reason   : 'No reason provided.',
  };
}

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms, label) {
  const timer = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
  );
  return Promise.race([promise, timer]);
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT — moderateProfileImage
// SERVER-SIDE ONLY. Do not import this in any Client Component.
// Called from /api/validate-profile/route.js before Cloudinary upload.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @param {string} base64Image  — pure base64 string (no data-URI prefix)
 * @param {string} mimeType     — e.g. "image/jpeg", "image/png", "image/webp"
 * @returns {Promise<{ safe: boolean, category: string, reason: string }>}
 */
export async function moderateProfileImage(base64Image, mimeType) {
  console.log(`[moderateProfileImage] ▶ START — mimeType: ${mimeType}, base64 length: ${base64Image?.length ?? 0}`);

  // ── Pre-flight checks ─────────────────────────────────────────────────────
  if (!base64Image || typeof base64Image !== 'string' || base64Image.length === 0) {
    console.warn('[moderateProfileImage] ⚡ No image data provided');
    return { safe: false, category: 'harmful_other', reason: 'No image data was provided.' };
  }

  // Rough size guard: base64 of a 10MB file ≈ 13.3M chars
  if (base64Image.length > 14_000_000) {
    console.warn('[moderateProfileImage] ⚡ Image too large for moderation');
    return { safe: false, category: 'harmful_other', reason: 'Image file is too large to process.' };
  }

  const supportedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  if (!supportedTypes.includes(mimeType?.toLowerCase())) {
    console.warn(`[moderateProfileImage] ⚡ Unsupported MIME type: ${mimeType}`);
    return { safe: false, category: 'harmful_other', reason: `Unsupported image format: ${mimeType}` };
  }

  const t0 = Date.now();

  try {
    console.log(`[moderateProfileImage] Calling Claude vision (${MODEL})…`);
    const t1 = Date.now();

    const response = await withTimeout(
      client.messages.create({
        model:       MODEL,
        max_tokens:  200,
        temperature: 0,
        system: [
          {
            type:          'text',
            text:          SYSTEM_PROMPT,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [
          {
            role: 'user',
            content: [
              {
                type:   'image',
                source: {
                  type:       'base64',
                  media_type: mimeType,
                  data:       base64Image,
                },
              },
              {
                type: 'text',
                text: 'Is this image appropriate for a university community platform profile picture?',
              },
            ],
          },
        ],
      }),
      25_000,
      'moderateProfileImage',
    );

    console.log(`[moderateProfileImage] Claude responded in ${Date.now() - t1}ms`);

    const usage = response.usage;
    if (usage) {
      console.log(
        `[moderateProfileImage] Token usage — ` +
        `input: ${usage.input_tokens}, ` +
        `output: ${usage.output_tokens}, ` +
        `cache_creation: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw = response.content?.[0]?.text ?? '';
    console.log(`[moderateProfileImage] Raw response: "${raw.slice(0, 300)}"`);

    const parsed = parseProfileJSON(raw);

    console.log(
      `[moderateProfileImage] ✓ DONE in ${Date.now() - t0}ms — ` +
      `safe=${parsed.safe}, category=${parsed.category}, reason="${parsed.reason}"`
    );

    return parsed;

  } catch (err) {
    console.error(`[moderateProfileImage] ✗ FAILED in ${Date.now() - t0}ms — ${err.message}`);
    console.error('[moderateProfileImage] stack:', err.stack?.slice(0, 400));

    // Fail closed — if moderation itself fails, block the upload
    return {
      safe:     false,
      category: 'harmful_other',
      reason:   `Moderation service error: ${err.message}`,
    };
  }
}