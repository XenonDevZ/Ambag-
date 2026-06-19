/**
 * comment_moderation.js
 * app/utils/comment_moderation.js
 *
 * BROWSER-SAFE. Safe to import in Client Components ('use client').
 * The Anthropic SDK is NEVER imported here — all moderation is delegated
 * to the server-side API route at /api/moderate-comment.
 *
 * EXPORT:
 *   moderateComment(comment)  — calls /api/moderate-comment and returns
 *     { safeContent: boolean, reason: string }.
 *     Only checks content safety — SDG relevance is NOT required for comments.
 *
 * For server-side caption moderation (SDG + safety), import from:
 *   '@/app/utils/caption_moderation'   ← moderateCaption lives there
 *
 * ERROR MESSAGE POLICY:
 *   Rejection messages NEVER describe or reference the offending content itself.
 *   A single generic message is shown for ALL safety violations (slurs, hate
 *   speech, profanity, kinks, fetish content, body fixation, explicit content,
 *   harassment, etc.) so as not to inadvertently surface or echo harmful
 *   language back to the user.
 */

// Shown for every safety violation regardless of category.
const SAFETY_VIOLATION_MSG =
  'This comment violates the safety guidelines of our platform, please refrain from any disrespectful behavior and promote a healthy community always.';

// Shown when the moderation service itself is unavailable.
const SERVICE_UNAVAILABLE_MSG =
  'Comment moderation is temporarily unavailable. Please try again.';

/**
 * Assess a user comment for content safety only (no SDG check).
 *
 * Blocked content includes (but is not limited to):
 *   - Profanity in any language (Filipino, English, etc.)
 *   - Sexually explicit or suggestive content
 *   - Fetish or kink content, including body part fixation comments
 *   - Slurs or hate speech (racial, ethnic, gender, religious, orientation)
 *   - Harassment, threats, or bullying
 *   - Self-harm or eating disorder promotion
 *   - Glorification of illegal activity
 *   - Spam or gibberish
 *
 * FAILS CLOSED: any network error or unexpected response returns
 * { safeContent: false } so harmful comments cannot slip through.
 *
 * @param {string} comment - Raw comment text from the user.
 * @returns {Promise<{ safeContent: boolean, reason: string }>}
 */
export async function moderateComment(comment) {
  const trimmed = (comment ?? '').trim();

  // Fast-reject locally — zero network cost
  if (!trimmed || trimmed.length > 2_000) {
    return { safeContent: false, reason: SAFETY_VIOLATION_MSG };
  }

  try {
    const response = await fetch('/api/moderate-comment', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ comment: trimmed }),
    });

    if (!response.ok) {
      console.error(`[moderateComment] HTTP ${response.status}`);
      return { safeContent: false, reason: SERVICE_UNAVAILABLE_MSG };
    }

    const data = await response.json();

    // Always use the generic safety message for violations — never echo back
    // the server reason, which may describe or reference the offense.
    if (!data.safeContent) {
      return { safeContent: false, reason: SAFETY_VIOLATION_MSG };
    }

    return { safeContent: true, reason: '' };

  } catch (err) {
    console.error('[moderateComment] fetch error:', err.message);
    return { safeContent: false, reason: SERVICE_UNAVAILABLE_MSG };
  }
}