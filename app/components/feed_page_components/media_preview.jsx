'use client';

/**
 * media_preview.jsx
 *
 * preFlightCheck — size-only gate (fast, synchronous-equivalent).
 *
 * Video duration is validated client-side via the native HTML5 video
 * metadata API in contributions_component.jsx, with a server-side backstop.
 */

const IMAGE_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
const VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB — compressed before Cloudinary anyway

// ── preFlightCheck ────────────────────────────────────────────────────────────
// Size-only gate. Returns { ok: true } or { ok: false, reason: string }.

export async function preFlightCheck(file) {
  if (file.type.startsWith('image/')) {
    if (file.size > IMAGE_MAX_BYTES) {
      return {
        ok:     false,
        reason: `Image is ${(file.size / (1024 * 1024)).toFixed(1)} MB — max is 50 MB.`,
      };
    }
    return { ok: true };
  }

  if (file.type.startsWith('video/')) {
    if (file.size > VIDEO_MAX_BYTES) {
      return {
        ok:     false,
        reason: `Video is ${(file.size / (1024 * 1024)).toFixed(1)} MB — max is 50 MB.`,
      };
    }
    return { ok: true };
  }

  // Unknown type — let the server decide
  return { ok: true };
}