/**
 * web_share.js
 * app/utils/web_share.js
 *
 * Unified sharing utility with deep-link support for multiple platforms.
 *
 * Two sharing modes
 * ─────────────────
 * 1. Internal "Share" — shares the post within the Ambag+ platform
 *    (copies a permalink to the clipboard, or dispatches a custom event
 *    for an in-app re-share flow).
 *
 * 2. External "Share to" — opens a platform-specific deep-link that
 *    pre-fills the post caption + permalink so the user lands straight
 *    in the social composer, ready to post.
 *
 * ─────────────────────────────────────────────────────────────────────
 * FACEBOOK SHARING — IMPORTANT NOTE
 * ─────────────────────────────────────────────────────────────────────
 * Per the official Facebook Share Dialog docs
 * (https://developers.facebook.com/docs/sharing/reference/share-dialog),
 * the Share Dialog only reliably accepts two parameters:
 *
 *   • href     — the URL to share (REQUIRED)
 *   • hashtag  — a single hashtag, e.g. "#ambagplus" (optional, user can remove)
 *
 * There is NO supported parameter to inject a custom caption or attach
 * media files directly to the dialog. Facebook controls the link-preview
 * card (title, description, thumbnail image) by crawling Open Graph
 * meta tags from the shared URL at the time of sharing.
 *
 * ✅ To make the post caption and media appear correctly when shared:
 *    Add dynamic Open Graph tags to your post page (/posts/[id]):
 *
 *      <meta property="og:url"         content="https://ambag.plus/posts/[id]" />
 *      <meta property="og:type"        content="article" />
 *      <meta property="og:title"       content="Ambag+ Post by [Author Name]" />
 *      <meta property="og:description" content="[post.text]" />
 *      <meta property="og:image"       content="[first image/video-thumbnail URL]" />
 *      <meta property="og:image:width"  content="1200" />
 *      <meta property="og:image:height" content="630" />
 *
 *    For video posts, also add:
 *      <meta property="og:video"              content="[video URL]" />
 *      <meta property="og:video:secure_url"   content="[https video URL]" />
 *      <meta property="og:video:type"         content="video/mp4" />
 *      <meta property="og:video:width"        content="1280" />
 *      <meta property="og:video:height"       content="720" />
 *
 *    Once these tags are live you can verify them at:
 *      https://developers.facebook.com/tools/debug/
 *
 * ─────────────────────────────────────────────────────────────────────
 *
 * Platform deep-link behaviour
 * ────────────────────────────
 * X / Twitter  — intent/tweet  → pre-fills `text` + `url` ✓
 * Facebook     — share-dialog  → scrapes og: tags from `href`;
 *                                first hashtag passed as `hashtag` param ✓
 * LinkedIn     — share-offsite → scrapes og: tags from `url` ✓
 * WhatsApp     — wa.me/send    → pre-fills `text` (caption + url) ✓
 * Telegram     — t.me/share    → pre-fills `url` + `text` ✓
 * Instagram    — no web deep-link; falls back to Web Share API so the OS
 *                opens IG's native share sheet when available ✓
 */

// ── Constants ─────────────────────────────────────────────────────────────────

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://ambag-plus.vercel.app';

/**
 * Your Facebook App ID.
 * Create one at https://developers.facebook.com/apps/ (free).
 * Add it to your .env:  NEXT_PUBLIC_FACEBOOK_APP_ID=your_app_id
 *
 * The Share Dialog works without an app_id via the sharer.php fallback,
 * but using the proper dialog endpoint with an app_id gives you access
 * to Facebook Insights (traffic analytics) and is the recommended approach.
 */
const FB_APP_ID = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID ?? '';

/** Maximum characters sent as caption to social platforms. */
const MAX_CAPTION_LENGTH = 280;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Builds a shareable permalink for a post.
 * This is the URL Facebook will crawl for Open Graph tags.
 * @param {string} postId
 * @returns {string}
 */
export function buildPostUrl(postId) {
  return `${BASE_URL}/posts/${postId}`;
}

/**
 * Truncates a string to `max` characters, appending "…" if needed.
 * @param {string} str
 * @param {number} max
 * @returns {string}
 */
function truncate(str, max = MAX_CAPTION_LENGTH) {
  if (!str) return '';
  return str.length <= max ? str : str.slice(0, max - 1) + '…';
}

/**
 * Opens a centred popup window.
 * @param {string} url
 * @param {string} name
 * @param {{ w?: number, h?: number }} [opts]
 */
function openPopup(url, name, { w = 600, h = 500 } = {}) {
  if (typeof window === 'undefined') return;
  const left = Math.round((window.screen.width  - w) / 2);
  const top  = Math.round((window.screen.height - h) / 2);
  window.open(
    url,
    name,
    `width=${w},height=${h},left=${left},top=${top},toolbar=0,status=0,resizable=yes`,
  );
}

// ── Internal share (Ambag+ only) ──────────────────────────────────────────────

/**
 * "Share" within Ambag+.
 *
 * Copies the post permalink to the clipboard and returns a feedback string.
 * Optionally dispatches a custom `ambag:share` DOM event for in-app re-share
 * flows (e.g. showing the post in the user's own feed).
 *
 * @param {{ postId: string, text?: string }} options
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export async function shareInternally({ postId, text = '' }) {
  const url = buildPostUrl(postId);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ambag:share', { detail: { postId, url, text } }));
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return { ok: true, message: 'Post link copied to clipboard!' };
    } catch {
      // fall through
    }
  }

  return { ok: false, message: 'Could not copy link. Try again.' };
}

// ── Platform deep-link helpers ────────────────────────────────────────────────

/**
 * Share to X / Twitter via intent/tweet deep-link.
 * Pre-fills caption + URL in the tweet composer.
 *
 * @param {{ url: string, text?: string, hashtags?: string[] }} options
 */
export function shareToX({ url, text = '', hashtags = [] }) {
  const caption   = truncate(text, 240);
  const tagString = hashtags
    .map(t => t.replace(/^#/, ''))
    .slice(0, 5)
    .join(',');

  const params = new URLSearchParams({ text: caption ? `${caption}\n` : '', url });
  if (tagString) params.set('hashtags', tagString);

  openPopup(
    `https://twitter.com/intent/tweet?${params.toString()}`,
    'x-share-dialog',
    { w: 600, h: 420 },
  );
}

/** Alias kept for backwards compat. */
export const shareToTwitter = shareToX;

/**
 * Share to Facebook via the official Share Dialog.
 *
 * HOW IT WORKS:
 * ─────────────
 * Facebook does NOT accept a caption or media as URL parameters.
 * The link-preview card (description + image) is built by Facebook's
 * crawler reading the Open Graph tags on your /posts/[id] page.
 *
 * What this function DOES send:
 *   • href    — the post permalink Facebook will crawl          ✓
 *   • hashtag — the first hashtag from the post (e.g. #growth)  ✓
 *   • app_id  — your FB app ID for Insights tracking            ✓ (if configured)
 *
 * What you must do on the post page to show caption + media:
 *   Set these Open Graph tags dynamically (e.g. in Next.js generateMetadata):
 *     og:title       → "Post by [Author]" or the first line of the caption
 *     og:description → full post caption (post.text)
 *     og:image       → first image URL (or video thumbnail)
 *     og:video       → video URL (for video posts)
 *
 * @param {{ url: string, text?: string, hashtags?: string[] }} options
 */
export function shareToFacebook({ url, text = '', hashtags = [] }) {
  if (typeof window === 'undefined') return;

  // Pick the first hashtag (Facebook only supports one via the `hashtag` param).
  // Format it with the leading #, e.g. "#growth".
  const firstTag = hashtags.length > 0
    ? '#' + hashtags[0].replace(/^#/, '')
    : '';

  // Use the proper Share Dialog endpoint when we have an app_id,
  // otherwise fall back to the legacy sharer.php (no app_id required).
  let shareUrl;

  if (FB_APP_ID) {
    // Recommended: official Share Dialog endpoint
    // https://developers.facebook.com/docs/sharing/reference/share-dialog
    const params = new URLSearchParams({
      app_id:  FB_APP_ID,
      display: 'popup',
      href:    url,
    });
    if (firstTag) params.set('hashtag', firstTag);
    shareUrl = `https://www.facebook.com/dialog/share?${params.toString()}`;
  } else {
    // Fallback: legacy sharer — works without an app_id
    // The `quote` param is accepted by some clients but is not guaranteed.
    const params = new URLSearchParams({ u: url });
    if (firstTag) params.set('hashtag', firstTag);
    shareUrl = `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
  }

  openPopup(shareUrl, 'fb-share-dialog', { w: 580, h: 480 });
}

/**
 * Share to LinkedIn via the share-offsite deep-link.
 * LinkedIn scrapes og: tags; the URL is the only reliable parameter.
 *
 * @param {{ url: string }} options
 */
export function shareToLinkedIn({ url }) {
  const params = new URLSearchParams({ url });
  openPopup(
    `https://www.linkedin.com/sharing/share-offsite/?${params.toString()}`,
    'linkedin-share-dialog',
    { w: 600, h: 500 },
  );
}

/**
 * Share to WhatsApp.
 * Pre-fills caption + URL in the message input.
 *
 * @param {{ url: string, text?: string }} options
 */
export function shareToWhatsApp({ url, text = '' }) {
  const caption = truncate(text, 200);
  const body    = caption ? `${caption}\n\n${url}` : url;
  const params  = new URLSearchParams({ text: body });
  window.open(`https://wa.me/?${params.toString()}`, '_blank', 'noopener,noreferrer');
}

/**
 * Share to Telegram.
 * Pre-fills the URL + optional caption in the "Forward to…" dialog.
 *
 * @param {{ url: string, text?: string }} options
 */
export function shareToTelegram({ url, text = '' }) {
  const caption = truncate(text, 200);
  const params  = new URLSearchParams({ url, ...(caption ? { text: caption } : {}) });
  window.open(`https://t.me/share/url?${params.toString()}`, '_blank', 'noopener,noreferrer');
}

/**
 * Share to Instagram.
 *
 * Instagram has no web deep-link for creating posts.
 * On mobile browsers the Web Share API hands the file/URL to the
 * native Instagram share sheet. On desktop we fall back to copying
 * the post link.
 *
 * @param {{ url: string, text?: string, files?: File[] }} options
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export async function shareToInstagram({ url, text = '', files = [] }) {
  if (typeof navigator === 'undefined') {
    return { ok: false, message: 'Sharing not supported in this environment.' };
  }

  const sharePayload = { title: 'Ambag+', text: truncate(text, 200), url };

  if (navigator.share) {
    if (files.length > 0 && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ ...sharePayload, files });
        return { ok: true, message: '' };
      } catch (err) {
        if (err.name === 'AbortError') return { ok: false, message: '' };
      }
    }
    try {
      await navigator.share(sharePayload);
      return { ok: true, message: '' };
    } catch (err) {
      if (err.name === 'AbortError') return { ok: false, message: '' };
    }
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return {
        ok: false,
        message: 'Instagram sharing requires the mobile app. Link copied instead!',
      };
    } catch {
      // fall through
    }
  }

  return {
    ok: false,
    message: 'Open Instagram on your phone and paste the link to share.',
  };
}

// ── Unified dispatcher ────────────────────────────────────────────────────────

/**
 * All supported external platform IDs.
 * @typedef {'x' | 'facebook' | 'linkedin' | 'whatsapp' | 'telegram' | 'instagram'} PlatformId
 */

export const PLATFORMS = [
  { id: 'x',         label: 'X / Twitter', icon: 'x',         color: '#000000' },
  { id: 'facebook',  label: 'Facebook',    icon: 'facebook',  color: '#1877F2' },
  { id: 'linkedin',  label: 'LinkedIn',    icon: 'linkedin',  color: '#0A66C2' },
  { id: 'whatsapp',  label: 'WhatsApp',    icon: 'whatsapp',  color: '#25D366' },
  { id: 'telegram',  label: 'Telegram',    icon: 'telegram',  color: '#229ED9' },
  { id: 'instagram', label: 'Instagram',   icon: 'instagram', color: '#E1306C' },
];

/**
 * Dispatches a share to the given external platform.
 *
 * @param {PlatformId} platformId
 * @param {{ postId: string, text?: string, hashtags?: string[], files?: File[] }} payload
 * @returns {Promise<{ ok: boolean, message: string } | void>}
 */
export async function shareToExternal(platformId, { postId, text = '', hashtags = [], files = [] }) {
  const url = buildPostUrl(postId);

  switch (platformId) {
    case 'x':
      return shareToX({ url, text, hashtags });
    case 'facebook':
      // Pass hashtags so the first one gets forwarded to Facebook's hashtag param.
      return shareToFacebook({ url, text, hashtags });
    case 'linkedin':
      return shareToLinkedIn({ url });
    case 'whatsapp':
      return shareToWhatsApp({ url, text });
    case 'telegram':
      return shareToTelegram({ url, text });
    case 'instagram':
      return shareToInstagram({ url, text, files });
    default:
      console.warn(`[shareToExternal] Unknown platform: "${platformId}"`);
  }
}

// ── Legacy / generic share (kept for backwards compat) ────────────────────────

/**
 * @deprecated  Use shareInternally() or shareToExternal() instead.
 */
export async function sharePost({ title = '', text = '', url }) {
  if (!url) {
    console.warn('[sharePost] No URL provided.');
    return { shared: false, error: 'No URL to share.' };
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { shared: true };
    } catch (err) {
      if (err.name === 'AbortError') return { shared: false };
      console.error('[sharePost] navigator.share failed:', err.message);
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return { shared: false, fallback: 'clipboard' };
    } catch (err) {
      console.error('[sharePost] Clipboard write failed:', err.message);
    }
  }

  return { shared: false, fallback: 'none', error: 'Sharing is not supported on this device.' };
}

export async function sharePostWithFeedback(payload) {
  const result = await sharePost(payload);
  if (result.shared)                   return null;
  if (result.fallback === 'clipboard') return 'Link copied to clipboard!';
  if (result.fallback === 'none')      return result.error ?? 'Unable to share.';
  return null;
}