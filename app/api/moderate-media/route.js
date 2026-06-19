/**
 * app/api/moderate-media/route.js
 *
 * POST /api/moderate-media
 *
 * Accepts any image or video file.
 * Runs the full moderation + upload pipeline server-side.
 *
 * Multipart/form-data fields:
 *   file          {File}    required
 *   uid           {string}  required
 *   postText      {string}  optional — caption for SDG context (general posts)
 *   taskPost      {string}  optional — "true" → skip SDG gate (task validator ran)
 *   challengePost {string}  optional — "true" → skip SDG gate (challenge validator ran)
 *
 * ── Moderation modes ──────────────────────────────────────────────────────────
 *   default            → full pipeline (SDG gate → compress → upload)
 *   taskPost=true      → rate limit + duration check only → compress → upload
 *   challengePost=true → same as taskPost: skip SDG gate, just compress + upload
 *
 * ── SDG gate (GENERAL posts only) ─────────────────────────────────────────────
 *   Images → uploadToPending() calls Cloudinary AI Content Analysis
 *            → returns analysisText (caption string)
 *            → passed to checkMediaSDGRelevance() as text prompt
 *
 *   Videos → uploadToPending() uploads video, returns frameUrls[]
 *            → checkMediaSDGRelevance() fetches frames + sends to Claude Haiku vision
 *            → approve/reject based on visual content + user caption
 *
 *   No add-ons, no polling, no async pipelines for video.
 *   The entire video moderation path is synchronous from the route's perspective.
 *
 * ── ffprobe / duration check ──────────────────────────────────────────────────
 *   Uses @ffprobe-installer/ffprobe to locate the ffprobe binary reliably on all
 *   platforms (Windows, macOS, Linux). ffmpeg-static does NOT include ffprobe —
 *   using it causes ENOENT on Windows ("spawn ffprobe.exe ENOENT").
 *
 *   Install if not already present:
 *     npm install @ffprobe-installer/ffprobe fluent-ffmpeg
 *
 *   If ffprobe cannot determine a valid duration (returns NaN / Infinity / null),
 *   the duration check is SKIPPED rather than rejecting the upload. Cloudinary
 *   returns result.duration after upload which is used for accurate frame offsets.
 */

import { NextResponse }           from 'next/server';
import { checkMediaSDGRelevance } from '@/app/utils/object_detection_model';
import { compressMedia, getVideoDuration } from '@/app/utils/media_compressor';
import {
  uploadToPending,
  deletePendingMedia,
  uploadContentMedia,
}                                 from '@/app/lib/cloudinary';
import {
  checkUploadLimit,
  incrementUploadCount,
  getUserQuota,
}                                 from '@/app/lib/upload_rate_limiter';

const IMAGE_MAX_BYTES    = 50 * 1024 * 1024;
const VIDEO_MAX_BYTES    = 50 * 1024 * 1024;
const VIDEO_MAX_DURATION = 15;

export const dynamic     = 'force-dynamic';
export const maxDuration = 120;

function formatBytes(bytes) {
  if (!bytes) return '?';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024)        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function ms(start) { return `${Date.now() - start}ms`; }

// ── Shared: compress + upload (task / challenge post path) ────────────────────
async function runDirectUpload({ rawBuffer, mimeType, uid, filename, quotaKey, routeStart, label }) {
  const t = Date.now();
  const compressed = await compressMedia(rawBuffer, mimeType);
  console.log(
    `[moderate-media][${label}] ✓ compress: ${ms(t)} — ` +
    `${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)}`
  );

  const t2     = Date.now();
  const upload = await uploadContentMedia({ buffer: compressed.buffer, mimeType: compressed.mimeType, uid, filename });
  if (upload.error) {
    console.error(`[moderate-media][${label}] uploadContentMedia failed: ${upload.error}`);
    return { uploadError: upload.error };
  }
  console.log(`[moderate-media][${label}] ✓ uploadContentMedia: ${ms(t2)} — ${upload.url}`);

  await incrementUploadCount(uid, quotaKey);
  const quota = await getUserQuota(uid);
  console.log(`[moderate-media][${label}] ══ ✓ COMPLETE in ${ms(routeStart)} ══`);

  return { upload, compressed, quota };
}

export async function POST(request) {
  const routeStart      = Date.now();
  let   pendingPublicId = null;
  let   pendingResType  = 'image'; // track resource type for cleanup

  try {
    // ── 1. Parse + validate ───────────────────────────────────────────────
    const formData = await request.formData();
    const file     = formData.get('file');
    const uid      = formData.get('uid');
    const postText = formData.get('postText') ?? '';

    const isTaskPost      = formData.get('taskPost')      === 'true';
    const isChallengePost = formData.get('challengePost') === 'true';
    const skipSDGGate     = isTaskPost || isChallengePost;

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }
    if (!uid || typeof uid !== 'string') {
      return NextResponse.json({ error: 'Missing uid.' }, { status: 400 });
    }

    const mimeType  = file.type;
    const isImage   = mimeType.startsWith('image/');
    const isVideo   = mimeType.startsWith('video/');
    const mediaType = isImage ? 'image' : 'video';
    const quotaKey  = isImage ? 'images' : 'videos';

    pendingResType = mediaType;

    const modeLabel = isChallengePost ? 'CHALLENGE' : isTaskPost ? 'TASK' : 'GENERAL';
    console.log(`\n[moderate-media] ══ NEW REQUEST ══`);
    console.log(`[moderate-media] file="${file.name}" | type=${mimeType} | size=${formatBytes(file.size)} | uid=${uid} | mode=${modeLabel}`);

    if (!isImage && !isVideo) {
      return NextResponse.json({ error: 'Only image and video files are accepted.' }, { status: 400 });
    }

    // ── 2. File size gate ─────────────────────────────────────────────────
    const sizeLimit = isImage ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;
    if (file.size > sizeLimit) {
      return NextResponse.json(
        { error: `File exceeds the 50 MB limit (${formatBytes(file.size)}).` },
        { status: 413 }
      );
    }

    // ── 3. Daily rate limit ───────────────────────────────────────────────
    const limitCheck = await checkUploadLimit(uid, quotaKey);
    if (!limitCheck.allowed) {
      const quota = await getUserQuota(uid);
      return NextResponse.json(
        { error: `Daily ${quotaKey} limit reached. Resets at midnight UTC.`, quota },
        { status: 429 }
      );
    }

    // ── 4. Read buffer ────────────────────────────────────────────────────
    const t3        = Date.now();
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    console.log(`[moderate-media] buffer read: ${ms(t3)} | ${formatBytes(rawBuffer.length)}`);

    // ── 5. [VIDEO ONLY] duration backstop ────────────────────────────────
    // ffprobe checks duration before upload to give users an early rejection.
    // If ffprobe fails (ENOENT, parse error), we skip the check — Cloudinary
    // returns result.duration after upload which is used for frame offsets.
    if (isVideo) {
      const t4       = Date.now();
      const duration = await getVideoDuration(rawBuffer);
      console.log(`[moderate-media] duration probe: ${ms(t4)} — value=${duration}`);

      if (!isFinite(duration) || isNaN(duration)) {
        console.warn(`[moderate-media] ⚠ ffprobe returned ${duration} — skipping duration check.`);
        console.warn(`[moderate-media]   Ensure @ffprobe-installer/ffprobe is installed: npm install @ffprobe-installer/ffprobe`);
      } else if (duration > VIDEO_MAX_DURATION) {
        console.warn(`[moderate-media] ✗ duration exceeded: ${duration.toFixed(2)}s`);
        return NextResponse.json(
          { error: `Video is ${duration.toFixed(1)}s — max is ${VIDEO_MAX_DURATION}s. Please trim it.` },
          { status: 422 }
        );
      } else {
        console.log(`[moderate-media] ✓ duration ok: ${duration.toFixed(2)}s`);
      }
    }

    // ════════════════════════════════════════════════════════════════════════
    // TASK / CHALLENGE POST PATH — SDG gate already ran elsewhere
    // ════════════════════════════════════════════════════════════════════════
    if (skipSDGGate) {
      console.log(`[moderate-media] ▶ ${modeLabel} post — skipping SDG gate, compressing…`);
      const { upload, compressed, quota, uploadError } = await runDirectUpload({
        rawBuffer, mimeType, uid, filename: file.name,
        quotaKey, routeStart, label: modeLabel,
      });

      if (uploadError) {
        return NextResponse.json({ error: uploadError }, { status: 500 });
      }

      return NextResponse.json({
        approved:        true,
        reason:          `Approved by ${modeLabel.toLowerCase()} validator.`,
        sdgsDetected:    [],
        url:             upload.url,
        publicId:        upload.publicId,
        resourceType:    upload.resourceType,
        width:           upload.width,
        height:          upload.height,
        duration:        upload.duration ?? null,
        originalBytes:   compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        quota,
      });
    }

    // ════════════════════════════════════════════════════════════════════════
    // GENERAL POST PATH — full SDG gate
    // ════════════════════════════════════════════════════════════════════════

    // ── 6. Upload to pending/ + gather analysis inputs ────────────────────
    // Images  → Cloudinary AI Content Analysis (sync) → pending.analysisText
    // Videos  → Plain upload → pending.frameUrls (2–3 Cloudinary JPEG URLs)
    //           No add-ons, no polling. Frame URLs are ready immediately after upload.
    const t5      = Date.now();
    const pending = await uploadToPending({ buffer: rawBuffer, mimeType, uid, filename: file.name });

    if (pending.error) {
      console.error(`[moderate-media] uploadToPending failed: ${pending.error}`);
      return NextResponse.json({ error: pending.error }, { status: 500 });
    }

    pendingPublicId = pending.pendingPublicId;
    pendingResType  = pending.resourceType ?? mediaType;

    console.log(
      `[moderate-media] uploadToPending: ${ms(t5)} | ` +
      `analysisText=${pending.analysisText ? `${pending.analysisText.length} chars` : 'none'} | ` +
      `frameUrls=${pending.frameUrls?.length ?? 0} | ` +
      `duration=${pending.duration ?? 'n/a'}s`
    );

    // ── 7. Claude SDG relevance check ─────────────────────────────────────
    // Images  → text path (analysisText + postText)
    // Videos  → vision path (frameUrls fetched + sent to Haiku as images)
    const t6         = Date.now();
    const moderation = await checkMediaSDGRelevance({
      analysisText: pending.analysisText ?? null,
      frameUrls:    pending.frameUrls    ?? [],
      mediaType,
      postText:     postText.trim() || undefined,
    });

    console.log(`[moderate-media] ✓ Claude: ${ms(t6)} — approved=${moderation.approved} | sdgs=[${moderation.sdgsDetected?.join(', ')}]`);

    // ── 8a. REJECTED ──────────────────────────────────────────────────────
    if (!moderation.approved) {
      await deletePendingMedia(pendingPublicId, pendingResType).catch(err =>
        console.warn(`[moderate-media] deletePending failed: ${err.message}`)
      );
      pendingPublicId = null;
      console.log(`[moderate-media] ✗ REJECTED — total: ${ms(routeStart)}`);
      return NextResponse.json(
        { approved: false, reason: moderation.reason, sdgsDetected: moderation.sdgsDetected },
        { status: 422 }
      );
    }

    // ── 8b. APPROVED — compress + upload to content/ ──────────────────────
    console.log(`[moderate-media] ▶ APPROVED — compressing ${mediaType}…`);
    const t7 = Date.now();

    // Compress and delete pending asset in parallel
    const [compressed] = await Promise.all([
      compressMedia(rawBuffer, mimeType),
      deletePendingMedia(pendingPublicId, pendingResType).catch(err =>
        console.warn(`[moderate-media] deletePending failed: ${err.message}`)
      ),
    ]);
    pendingPublicId = null;

    console.log(
      `[moderate-media] ✓ compress: ${ms(t7)} — ` +
      `${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)}`
    );

    const t8     = Date.now();
    const upload = await uploadContentMedia({
      buffer:   compressed.buffer,
      mimeType: compressed.mimeType,
      uid,
      filename: file.name,
    });

    if (upload.error) {
      console.error(`[moderate-media] uploadContentMedia failed: ${upload.error}`);
      return NextResponse.json({ error: upload.error }, { status: 500 });
    }
    console.log(`[moderate-media] ✓ uploadContentMedia: ${ms(t8)} — ${upload.url}`);

    await incrementUploadCount(uid, quotaKey);
    const quota = await getUserQuota(uid);

    console.log(`[moderate-media] ══ ✓ COMPLETE in ${ms(routeStart)} ══`);

    return NextResponse.json({
      approved:        true,
      reason:          moderation.reason,
      sdgsDetected:    moderation.sdgsDetected,
      url:             upload.url,
      publicId:        upload.publicId,
      resourceType:    upload.resourceType,
      width:           upload.width,
      height:          upload.height,
      duration:        upload.duration ?? null,
      originalBytes:   compressed.originalBytes,
      compressedBytes: compressed.compressedBytes,
      quota,
    });

  } catch (err) {
    console.error(`[moderate-media] ✗ UNCAUGHT ERROR after ${ms(routeStart)}:`, err.message);

    if (pendingPublicId) {
      await deletePendingMedia(pendingPublicId, pendingResType)
        .catch(e => console.warn('[moderate-media] pending cleanup failed:', e.message));
    }

    return NextResponse.json(
      { error: err.message ?? 'Unknown error', type: err.constructor?.name, code: err.code ?? null },
      { status: 500 }
    );
  }
}