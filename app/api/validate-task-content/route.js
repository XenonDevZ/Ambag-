/**
 * validate-task-content/route.js
 * app/api/validate-task-content/route.js
 *
 * Validates whether a post fulfils a specific daily task.
 * Used exclusively for task posts — general posts never hit this route.
 *
 * ── PIPELINE ──────────────────────────────────────────────────────────────────
 *
 *   IMAGES:
 *     uploadForTaskValidation() → captioning balancer (cloudinary.js)
 *     → analysisText (AI caption) passed to validateTaskRelevance()
 *     Temp image asset deleted immediately after captioning.
 *
 *   VIDEOS:
 *     Plain Cloudinary upload → getVideoKeyframeUrls() → frameUrls[]
 *     → frameUrls passed to validateTaskRelevance()
 *     Claude Haiku vision fetches 2–3 frames and reasons about task relevance.
 *     Temp video asset deleted after validation.
 *
 *   CAPTION ONLY (no media):
 *     validateTaskRelevance() called with analysisText=null, frameUrls=[]
 *     Claude reasons from user caption alone.
 *
 * ── CHANGES FROM PREVIOUS VERSION ────────────────────────────────────────────
 *   - Google Vision tags (mediaTags) removed entirely.
 *   - uploadForTaskValidation() now returns { analysisText, publicId, instance }
 *     instead of { tags, publicId }.
 *   - Videos now upload plainly and return frameUrls via getVideoKeyframeUrls().
 *   - validateTaskRelevance() receives analysisText + frameUrls, not mediaTags.
 *   - Temp asset cleanup now handles both image and video cases correctly.
 *   - Response no longer returns a tags[] field.
 *
 * The SDG object detection model (checkMediaSDGRelevance) is NOT called here.
 * Task posts are moderated solely by the task validator.
 */

import { NextResponse } from 'next/server';
import { Readable }     from 'stream';
import {
  uploadForTaskValidation,
  validateTaskRelevance,
} from '@/app/utils/task_validation_helpers';
import {
  getVideoKeyframeUrls,
} from '@/app/lib/cloudinary';
import { v2 as cloudinary } from 'cloudinary';

export const dynamic     = 'force-dynamic';
export const maxDuration = 60;

const MAX_BYTES = 50 * 1024 * 1024;

function bufferToStream(buffer) {
  const readable = new Readable();
  readable.push(buffer);
  readable.push(null);
  return readable;
}

// ── Upload video for task validation (plain, no add-ons) ─────────────────────
/**
 * Uploads a video to the task-validation folder on the main Cloudinary account.
 * Returns publicId, duration, and frameUrls.
 * Caller deletes the temp asset after validation.
 */
async function uploadTaskVideo(buffer) {
  const t0       = Date.now();
  const publicId = `task-validation/temp-video-${Date.now()}`;

  console.log(`[uploadTaskVideo] ▶ uploading ${buffer.length} bytes`);

  const result = await new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        public_id:       publicId,
        resource_type:   'video',
        overwrite:       false,
        unique_filename: false,
        use_filename:    false,
        chunk_size:      10 * 1024 * 1024,
      },
      (error, data) => { if (error) reject(error); else resolve(data); }
    );
    bufferToStream(buffer).pipe(uploadStream);
  });

  const duration  = (typeof result.duration === 'number' && result.duration > 0)
    ? result.duration
    : 10;
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const frameUrls = getVideoKeyframeUrls(result.public_id, cloudName, duration);

  console.log(
    `[uploadTaskVideo] ✓ done in ${Date.now() - t0}ms — ` +
    `duration=${duration.toFixed(1)}s, ${frameUrls.length} frames`
  );

  return { publicId: result.public_id, duration, frameUrls };
}

// ─────────────────────────────────────────────────────────────────────────────

export async function POST(request) {
  const t0           = Date.now();
  let   tempPublicId = null;   // video temp asset — deleted after validation

  try {
    const formData = await request.formData();

    const taskId          = formData.get('taskId');
    const taskTitle       = formData.get('taskTitle');
    const taskDescription = formData.get('taskDescription') ?? '';
    const caption         = formData.get('caption');

    const files = formData.getAll('file').filter(f => f && typeof f !== 'string');

    if (!taskId || !taskTitle) {
      return NextResponse.json(
        { error: 'Missing required task information.' },
        { status: 400 }
      );
    }

    if (!caption?.trim() && files.length === 0) {
      return NextResponse.json(
        { relevant: false, reason: 'Please provide a caption or media to validate against the task.' },
        { status: 200 }
      );
    }

    // ── Step 1: Media preparation ─────────────────────────────────────────
    let analysisText = null;   // AI caption (images)
    let frameUrls    = [];     // Cloudinary JPEG frame URLs (videos)

    if (files.length > 0) {
      const file     = files[0];
      const buffer   = Buffer.from(await file.arrayBuffer());
      const mimeType = file.type ?? 'application/octet-stream';
      const isVideo  = mimeType.startsWith('video/');
      const isImage  = mimeType.startsWith('image/');

      if (buffer.length > MAX_BYTES) {
        return NextResponse.json(
          { relevant: false, reason: 'File is too large (max 50 MB).' },
          { status: 413 }
        );
      }

      console.log(`[validate-task-content] ▶ media: ${file.name} (${mimeType}, ${buffer.length} bytes)`);

      if (isImage) {
        // ── Image: captioning balancer ──────────────────────────────────
        const uploadResult = await uploadForTaskValidation({ buffer, mimeType });

        if (uploadResult.error) {
          console.warn(`[validate-task-content] image upload failed (non-fatal): ${uploadResult.error}`);
          // Non-fatal — Claude will use caption only
        } else {
          analysisText = uploadResult.analysisText;
          console.log(`[validate-task-content] ✓ AI caption: ${analysisText ? `"${analysisText.slice(0, 80)}…"` : 'none'}`);

          // Delete temp image asset asynchronously — don't block validation
          if (uploadResult.publicId && uploadResult.instance) {
            uploadResult.instance.uploader
              .destroy(uploadResult.publicId, { resource_type: 'image' })
              .then(() => console.log(`[validate-task-content] ✓ temp image deleted: ${uploadResult.publicId}`))
              .catch(err => console.warn(`[validate-task-content] temp image cleanup failed: ${err.message}`));
          }
        }

      } else if (isVideo) {
        // ── Video: plain upload → frame URLs ───────────────────────────
        const uploadResult = await uploadTaskVideo(buffer);
        frameUrls    = uploadResult.frameUrls;
        tempPublicId = uploadResult.publicId;
        console.log(`[validate-task-content] ✓ ${frameUrls.length} frame URLs ready for Claude vision`);

      } else {
        console.warn(`[validate-task-content] unsupported mime type: ${mimeType} — proceeding caption-only`);
      }
    }

    // ── Step 2: Task relevance check ──────────────────────────────────────
    console.log(`[validate-task-content] ▶ task validator — "${taskTitle}"`);

    const taskResult = await validateTaskRelevance({
      taskTitle,
      taskDescription,
      caption:      caption?.trim() || null,
      analysisText,
      frameUrls,
    });

    // Delete temp video asset after validation
    if (tempPublicId) {
      cloudinary.uploader
        .destroy(tempPublicId, { resource_type: 'video' })
        .then(() => console.log(`[validate-task-content] ✓ temp video deleted: ${tempPublicId}`))
        .catch(err => console.warn(`[validate-task-content] temp video cleanup failed: ${err.message}`));
      tempPublicId = null;
    }

    console.log(
      `[validate-task-content] ✓ DONE in ${Date.now() - t0}ms — ` +
      `relevant=${taskResult.relevant} | "${taskResult.reason}"`
    );

    return NextResponse.json({
      relevant: taskResult.relevant,
      reason:   taskResult.reason,
    });

  } catch (err) {
    console.error(`[validate-task-content] ✗ error in ${Date.now() - t0}ms:`, err.message);

    // Best-effort cleanup on uncaught error
    if (tempPublicId) {
      cloudinary.uploader
        .destroy(tempPublicId, { resource_type: 'video' })
        .catch(() => {});
    }

    return NextResponse.json(
      { error: 'Task validation failed. Please try again.' },
      { status: 500 }
    );
  }
}