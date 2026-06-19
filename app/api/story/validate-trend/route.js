/**
 * route.js
 * app/api/story/validate-trend/route.js
 *
 * POST /api/story/validate-trend
 *
 * ── PIPELINE ──────────────────────────────────────────────────────────────────
 *
 *   IMAGES:
 *     uploadForTrendValidation() → captioning balancer → analysisText
 *     Flow A (join): validateTrendRelevance({ analysisText })
 *     Flow B (new):  validateTrendRelevance({ analysisText, caption })
 *                    OR checkMediaSDGRelevance({ analysisText }) if SDG gate needed
 *
 *   VIDEOS:
 *     Plain Cloudinary upload → publicId + duration → getVideoKeyframeUrls()
 *     → frameUrls passed to validateTrendRelevance / checkMediaSDGRelevance
 *     Claude Haiku vision receives 2–3 frames in a single API call.
 *
 * ── CHANGES FROM PREVIOUS VERSION ────────────────────────────────────────────
 *   - ffmpeg / child_process frame extraction removed entirely (was broken,
 *     ENOENT on Windows; Cloudinary URL-based frame extraction is used instead).
 *   - Google Auto-Tagging removed — no more uploadForTrendValidation tag path.
 *   - Videos now upload directly to Cloudinary (plain, no add-ons) and return
 *     frameUrls via getVideoKeyframeUrls().
 *   - Flow B passes frameUrls to checkMediaSDGRelevance() matching main pipeline.
 *   - All Cloudinary instance declarations removed — cloudinary.js manages them.
 */

import { NextResponse }   from 'next/server';
import { Readable }       from 'stream';
import {
  uploadForTrendValidation,
  validateTrendRelevance,
} from '@/app/utils/storytrend_validation_handler';
import { checkMediaSDGRelevance } from '@/app/utils/object_detection_model';
import {
  getVideoKeyframeUrls,
  deletePendingMedia,
} from '@/app/lib/cloudinary';
import { v2 as cloudinary } from 'cloudinary';

export const runtime     = 'nodejs';
export const maxDuration = 60;
const MAX_BYTES          = 50 * 1024 * 1024;

function bufferToStream(buffer) {
  const readable = new Readable();
  readable.push(buffer);
  readable.push(null);
  return readable;
}

// ── Upload video for trend validation (plain, no add-ons) ────────────────────
/**
 * Uploads a video to the trend-validation folder on the main Cloudinary account.
 * Returns publicId, duration, and frameUrls.
 * Caller is responsible for deleting the temp asset after validation.
 */
async function uploadTrendVideo(buffer, mimeType) {
  const t0       = Date.now();
  const publicId = `trend-validation/temp-video-${Date.now()}`;

  console.log(`[uploadTrendVideo] ▶ uploading ${buffer.length} bytes`);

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

  console.log(`[uploadTrendVideo] ✓ done in ${Date.now() - t0}ms — duration=${duration.toFixed(1)}s, ${frameUrls.length} frames`);

  return { publicId: result.public_id, duration, frameUrls };
}

// ─────────────────────────────────────────────────────────────────────────────

export async function POST(request) {
  const t0            = Date.now();
  let   tempPublicId  = null;   // video temp asset to clean up
  let   tempInstance  = null;   // image temp asset instance to clean up

  try {
    const formData      = await request.formData();
    const file          = formData.get('file');
    const trendCaption  = formData.get('trendCaption')  ?? '';
    const caption       = formData.get('caption')       ?? '';
    const isNewTrend    = formData.get('isNewTrend') === 'true';
    const trendHashtags = (() => {
      try { return JSON.parse(formData.get('trendHashtags') ?? '[]'); }
      catch { return []; }
    })();

    console.log(`\n[validate-trend] ══ NEW REQUEST ══`);
    console.log(`[validate-trend] isNewTrend=${isNewTrend}`);

    // ── Guards ────────────────────────────────────────────────────────────
    if (!file || typeof file === 'string') {
      return NextResponse.json(
        { relevant: false, reason: 'Please attach a photo or video to validate your story.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { relevant: false, reason: 'File is too large (max 50 MB).' },
        { status: 413 }
      );
    }

    const mimeType = file.type ?? 'application/octet-stream';
    const isImage  = mimeType.startsWith('image/');
    const isVideo  = mimeType.startsWith('video/');

    if (!isImage && !isVideo) {
      return NextResponse.json(
        { relevant: false, reason: 'Only images and videos are supported.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    console.log(`[validate-trend] file: ${file.name ?? 'unnamed'} | type: ${mimeType} | size: ${buffer.length} bytes`);

    // ── Media preparation ─────────────────────────────────────────────────
    let analysisText = null;   // AI caption (images)
    let frameUrls    = [];     // Cloudinary JPEG frame URLs (videos)

    if (isImage) {
      // Upload image → captioning balancer → analysisText
      const uploadResult = await uploadForTrendValidation({ buffer, mimeType });
      if (uploadResult.error) {
        console.warn(`[validate-trend] image upload failed: ${uploadResult.error}`);
        // Non-fatal — proceed with caption-only validation
      } else {
        analysisText  = uploadResult.analysisText;
        tempInstance  = uploadResult.instance;   // for cleanup
        // Schedule async cleanup of temp image asset
        if (uploadResult.publicId && uploadResult.instance) {
          uploadResult.instance.uploader
            .destroy(uploadResult.publicId, { resource_type: 'image' })
            .then(() => console.log(`[validate-trend] ✓ temp image deleted: ${uploadResult.publicId}`))
            .catch(err => console.warn(`[validate-trend] temp image cleanup failed: ${err.message}`));
        }
      }
    } else {
      // Upload video → frameUrls (no add-ons, no polling)
      const uploadResult = await uploadTrendVideo(buffer, mimeType);
      frameUrls    = uploadResult.frameUrls;
      tempPublicId = uploadResult.publicId;   // for cleanup after validation
    }

    // ── Validation ────────────────────────────────────────────────────────

    // ════════════════════════════════════════════════════════
    // FLOW B: NEW TREND — SDG alignment check
    // ════════════════════════════════════════════════════════
    if (isNewTrend) {
      console.log('[validate-trend] ▶ Flow B — new trend SDG check');

      const sdgResult = await checkMediaSDGRelevance({
        analysisText: analysisText ?? null,
        frameUrls,
        mediaType: isVideo ? 'video' : 'image',
        postText:  caption || trendCaption || undefined,
      });

      // Cleanup video temp asset after validation
      if (tempPublicId) {
        cloudinary.uploader
          .destroy(tempPublicId, { resource_type: 'video' })
          .then(() => console.log(`[validate-trend] ✓ temp video deleted: ${tempPublicId}`))
          .catch(err => console.warn(`[validate-trend] temp video cleanup failed: ${err.message}`));
        tempPublicId = null;
      }

      console.log(`[validate-trend] Flow B done in ${Date.now() - t0}ms — approved=${sdgResult.approved}`);

      return NextResponse.json({
        relevant:     sdgResult.approved,
        reason:       sdgResult.approved
          ? sdgResult.reason
          : (sdgResult.reason ?? "Your trend and media don't appear to be related to any SDG. Please make sure your story contributes to a sustainability goal."),
        sdgsDetected: sdgResult.sdgsDetected ?? [],
      });
    }

    // ════════════════════════════════════════════════════════
    // FLOW A: JOIN EXISTING TREND — relevance check
    // ════════════════════════════════════════════════════════
    console.log('[validate-trend] ▶ Flow A — existing trend relevance check');

    const relevanceResult = await validateTrendRelevance({
      trendCaption,
      trendHashtags,
      caption,
      analysisText,
      frameUrls,
      isNewTrend:    false,
      mediaBuffer:   buffer,       // raw buffer for duration pre-flight
      mediaMimeType: mimeType,
    });

    // Cleanup video temp asset after validation
    if (tempPublicId) {
      cloudinary.uploader
        .destroy(tempPublicId, { resource_type: 'video' })
        .then(() => console.log(`[validate-trend] ✓ temp video deleted: ${tempPublicId}`))
        .catch(err => console.warn(`[validate-trend] temp video cleanup failed: ${err.message}`));
      tempPublicId = null;
    }

    console.log(`[validate-trend] Flow A done in ${Date.now() - t0}ms — relevant=${relevanceResult.relevant}`);

    return NextResponse.json({
      relevant: relevanceResult.relevant,
      reason:   relevanceResult.relevant
        ? relevanceResult.reason
        : (relevanceResult.reason ?? "Your story doesn't match this trend's theme. Please try a photo or video that better fits the trend."),
    });

  } catch (err) {
    console.error(`[validate-trend] ✗ Unhandled error in ${Date.now() - t0}ms:`, err.message);

    // Best-effort cleanup on uncaught error
    if (tempPublicId) {
      cloudinary.uploader
        .destroy(tempPublicId, { resource_type: 'video' })
        .catch(() => {});
    }

    return NextResponse.json(
      { relevant: false, reason: 'Validation service encountered an error. Please try again.' },
      { status: 500 }
    );
  }
}