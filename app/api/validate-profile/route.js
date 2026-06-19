/**
 * route.js
 * app/api/validate-profile/route.js
 *
 * POST /api/validate-profile
 *
 * Receives a profile picture as a base64-encoded image, runs it through
 * moderateProfileImage(), and returns whether it is safe to upload.
 *
 * The client (user_profile_component.jsx) calls this endpoint BEFORE
 * uploading to Cloudinary. If the response is { ok: false }, the upload
 * is aborted and the error message is shown to the user.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * REQUEST  (JSON body)
 * {
 *   "image":    "<pure base64 string — no data-URI prefix>",
 *   "mimeType": "image/jpeg" | "image/png" | "image/webp" | "image/gif"
 * }
 *
 * RESPONSE  (JSON)
 *   200  { ok: true }
 *   400  { ok: false, error: "Selected Photo contains inappropriate content, please choose a different one." }
 *   400  { ok: false, error: "<validation error>" }
 *   405  { ok: false, error: "Method not allowed" }
 *   500  { ok: false, error: "Profile validation is temporarily unavailable. Please try again." }
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * SECURITY NOTES:
 *   - This route is server-side only; the Anthropic API key is never exposed.
 *   - Rate limiting should be applied at the middleware / edge level.
 *   - The base64 payload is validated for size before forwarding to Claude.
 *   - No image data is stored by this route.
 */

import { NextResponse }        from 'next/server';
import { moderateProfileImage } from '@/app/utils/profile_moderation';

// ── Constants ─────────────────────────────────────────────────────────────────
const SUPPORTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
]);

// 10 MB expressed as base64 character count  (10 * 1024 * 1024 * (4/3) ≈ 13,981,013)
const MAX_BASE64_LENGTH = 14_000_000;

const USER_FACING_REJECTION =
  'Selected Photo contains inappropriate content, please choose a different one.';

// ─────────────────────────────────────────────────────────────────────────────
export async function POST(request) {
  console.log('[POST /api/validate-profile] ▶ Incoming request');

  // ── Parse body ─────────────────────────────────────────────────────────────
  let body;
  try {
    body = await request.json();
  } catch {
    console.warn('[POST /api/validate-profile] Could not parse JSON body');
    return NextResponse.json(
      { ok: false, error: 'Invalid request body — expected JSON.' },
      { status: 400 }
    );
  }

  const { image, mimeType } = body ?? {};

  // ── Input validation ───────────────────────────────────────────────────────
  if (!image || typeof image !== 'string' || image.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Missing or empty "image" field in request body.' },
      { status: 400 }
    );
  }

  if (!mimeType || typeof mimeType !== 'string') {
    return NextResponse.json(
      { ok: false, error: 'Missing "mimeType" field in request body.' },
      { status: 400 }
    );
  }

  const normalizedMime = mimeType.toLowerCase().trim();

  if (!SUPPORTED_MIME_TYPES.has(normalizedMime)) {
    return NextResponse.json(
      { ok: false, error: `Unsupported image format "${mimeType}". Please upload a JPEG, PNG, WebP, or GIF.` },
      { status: 400 }
    );
  }

  if (image.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      { ok: false, error: 'Image file is too large. Please upload an image under 10 MB.' },
      { status: 400 }
    );
  }

  // ── Run moderation ─────────────────────────────────────────────────────────
  try {
    console.log(`[POST /api/validate-profile] Running moderation — mimeType: ${normalizedMime}`);

    const result = await moderateProfileImage(image, normalizedMime);

    console.log(
      `[POST /api/validate-profile] Moderation result — ` +
      `safe=${result.safe}, category=${result.category}, reason="${result.reason}"`
    );

    if (!result.safe) {
      return NextResponse.json(
        { ok: false, error: USER_FACING_REJECTION },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });

  } catch (err) {
    // moderateProfileImage already fails closed internally, but catch anything
    // unexpected that bubbles up here.
    console.error(`[POST /api/validate-profile] Unexpected error: ${err.message}`);
    console.error(err.stack?.slice(0, 400));

    return NextResponse.json(
      { ok: false, error: 'Profile validation is temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}

// ── Block non-POST methods ─────────────────────────────────────────────────────
export async function GET()    { return NextResponse.json({ ok: false, error: 'Method not allowed' }, { status: 405 }); }
export async function PUT()    { return NextResponse.json({ ok: false, error: 'Method not allowed' }, { status: 405 }); }
export async function DELETE() { return NextResponse.json({ ok: false, error: 'Method not allowed' }, { status: 405 }); }
export async function PATCH()  { return NextResponse.json({ ok: false, error: 'Method not allowed' }, { status: 405 }); }