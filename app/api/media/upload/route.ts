/**
 * app/api/media/upload/route.ts
 *
 * Single upload endpoint for all user media.
 * Accepts multipart/form-data with the following fields:
 *
 *   file      (File)    — the media to upload                          [required]
 *   type      (string)  — 'profile' | 'post_image' | 'post_video_short' | 'post_video_long'  [required]
 *   userId    (string)  — Firebase Auth UID                            [required]
 *
 * Returns: { url, publicId } on success
 *          { error }         on failure
 *
 * Size limits (enforced here AND in the upload helpers):
 *   profile          — 10 MB
 *   post_image       — 50 MB
 *   post_video_short — 75 MB   (~2 min)
 *   post_video_long  — 1.1 GB  (~30 min)
 *
 * NOTE: For post media going through SDG moderation, use
 *       /api/moderate-media instead. This endpoint is for direct
 *       uploads that bypass the moderation pipeline (e.g. profile pictures).
 */

import { NextRequest, NextResponse } from 'next/server';
import { uploadProfilePicture, PROFILE_MAX_BYTES } from '@/app/lib/cloudinary';
import {
  uploadPostImage,
  uploadPostVideoShort,
  uploadPostVideoLong,
  CONTENT_IMAGE_MAX_BYTES,
  CONTENT_VIDEO_SHORT_MAX_BYTES,
  CONTENT_VIDEO_LONG_MAX_BYTES,
} from '@/app/utils/contents';  // ← fixed: was '@/app/utils/contents' (typo)

export const dynamic     = 'force-dynamic';
export const maxDuration = 60;

// ── Size limit map ────────────────────────────────────────────────────────────
const SIZE_LIMITS: Record<string, number> = {
  profile:          PROFILE_MAX_BYTES,
  post_image:       CONTENT_IMAGE_MAX_BYTES,
  post_video_short: CONTENT_VIDEO_SHORT_MAX_BYTES,
  post_video_long:  CONTENT_VIDEO_LONG_MAX_BYTES,
};

const VALID_TYPES = Object.keys(SIZE_LIMITS);

export async function POST(req: NextRequest) {
  try {
    const form   = await req.formData();
    const file   = form.get('file')   as File   | null;
    const type   = form.get('type')   as string | null;
    const userId = form.get('userId') as string | null;

    // ── Validate presence ─────────────────────────────────────────────────────
    if (!file || !type || !userId) {
      return NextResponse.json(
        { error: 'Missing required fields: file, type, userId.' },
        { status: 400 },
      );
    }

    // ── Validate type ─────────────────────────────────────────────────────────
    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}.` },
        { status: 400 },
      );
    }

    // ── Validate file size ────────────────────────────────────────────────────
    const sizeLimit = SIZE_LIMITS[type];
    if (file.size > sizeLimit) {
      const limitLabel = sizeLimit >= 1024 * 1024 * 1024
        ? `${(sizeLimit / (1024 * 1024 * 1024)).toFixed(1)} GB`
        : `${Math.round(sizeLimit / (1024 * 1024))} MB`;
      return NextResponse.json(
        { error: `File too large. Maximum size for ${type} is ${limitLabel}.` },
        { status: 413 },
      );
    }

    // ── Route to the correct upload helper ────────────────────────────────────
    let result: { url?: string; publicId?: string; error?: string };

    switch (type) {
      case 'profile':
        result = await uploadProfilePicture(file, userId);
        break;
      case 'post_image':
        result = await uploadPostImage(file, userId);
        break;
      case 'post_video_short':
        result = await uploadPostVideoShort(file, userId);
        break;
      case 'post_video_long':
        result = await uploadPostVideoLong(file, userId);
        break;
      default:
        result = { error: 'Unhandled upload type.' };
    }

    if (result.error) {
      console.error('[/api/media/upload] Upload helper error:', result.error);
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ url: result.url, publicId: result.publicId });
  } catch (err) {
    console.error('[/api/media/upload]', err);
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}