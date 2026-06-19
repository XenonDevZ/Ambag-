/**
 * app/api/media/upload/route.ts
 *
 * Single upload endpoint for all user media.
 * Accepts multipart/form-data with the following fields:
 *
 *   file     (File)    — the media to upload                        [required]
 *   type     (string)  — 'profile' | 'post_image' | 'post_video'   [required]
 *   userId   (string)  — Firebase Auth UID                          [required]
 *
 * Returns: { url, publicId } on success
 *          { error }         on failure
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  uploadProfilePicture,
  uploadToPending,
  uploadContentMedia,
} from '@/app/lib/cloudinary';

// Max file sizes (in bytes)
const MAX_IMAGE_SIZE = 10  * 1024 * 1024;   // 10 MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;   // 100 MB

export async function POST(req: NextRequest) {
  try {
    const form   = await req.formData();
    const file   = form.get('file')   as File   | null;
    const type   = form.get('type')   as string | null;
    const userId = form.get('userId') as string | null;

    // ── Validate presence ────────────────────────────────────────────────────
    if (!file || !type || !userId) {
      return NextResponse.json(
        { error: 'Missing required fields: file, type, userId.' },
        { status: 400 }
      );
    }

    // ── Validate type ────────────────────────────────────────────────────────
    const VALID_TYPES = ['profile', 'post_image', 'post_video'];
    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}.` },
        { status: 400 }
      );
    }

    // ── Validate file size ───────────────────────────────────────────────────
    const isVideo   = type === 'post_video';
    const sizeLimit = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    if (file.size > sizeLimit) {
      const limitMB = sizeLimit / (1024 * 1024);
      return NextResponse.json(
        { error: `File too large. Maximum size for this type is ${limitMB} MB.` },
        { status: 413 }
      );
    }

    // ── Convert File → Buffer (needed by uploadToPending / uploadContentMedia) 
    const buffer   = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type;
    const filename = file.name;

    // ── Route to the correct upload helper ───────────────────────────────────
    let result: { url?: string; publicId?: string; pendingPublicId?: string; error?: string };

    switch (type) {
      case 'profile':
        // uploadProfilePicture accepts a File directly
        result = await uploadProfilePicture(file, userId);
        break;

      case 'post_image':
        // Route through pending so Gemini moderation can run
        result = await uploadToPending({ buffer, mimeType, uid: userId, filename });
        // Normalise key: uploadToPending returns pendingPublicId, not publicId
        if (result.pendingPublicId && !result.publicId) {
          result = { ...result, publicId: result.pendingPublicId };
        }
        break;

      case 'post_video':
        // Same pending → moderation flow for video
        result = await uploadToPending({ buffer, mimeType, uid: userId, filename });
        if (result.pendingPublicId && !result.publicId) {
          result = { ...result, publicId: result.pendingPublicId };
        }
        break;

      default:
        result = { error: 'Unhandled upload type.' };
    }

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ url: result.url, publicId: result.publicId });

  } catch (err) {
    console.error('[/api/media/upload]', err);
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}