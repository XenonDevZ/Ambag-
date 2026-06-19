/**
 * cloudinary.js
 * app/lib/cloudinary.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * ── MEDIA ANALYSIS STRATEGY ──────────────────────────────────────────────────
 *
 *   IMAGES → Cloudinary AI Content Analysis (captioning model)
 *     detection: 'captioning' — synchronous, caption embedded in upload response.
 *     Unit cost: 1 per image. Free tier: 500/month per account.
 *     The captioning load balancer rotates across all 3 accounts automatically.
 *     Combined free capacity: 1,500 image captions/month.
 *
 *   VIDEOS → Cloudinary frame extraction → Claude Haiku 4.5 vision
 *     No add-ons. No async pipeline. No unit caps. No polling.
 *     Flow:
 *       1. Upload video (plain upload, no add-on params).
 *       2. Cloudinary serves frames as JPEG via URL transformation:
 *            /video/upload/so_<second>,w_512,c_limit,q_60,f_jpg/<publicId>.jpg
 *       3. getVideoKeyframeUrls() returns 2–3 frame URLs based on duration.
 *       4. Caller fetches frames + passes to Claude Haiku vision for analysis.
 *
 * ── CAPTIONING LOAD BALANCER ─────────────────────────────────────────────────
 *
 *   All 3 Cloudinary accounts must have AI Content Analysis add-on enabled.
 *   The balancer (captioningBalancer) tracks usage in-memory per account.
 *   When an account hits 500 units it is marked exhausted for that billing
 *   month and the next account takes over automatically.
 *   Counters reset on the 1st of each calendar month (UTC).
 *
 *   uploadWithCaptioning() is the single entry point for ALL image captioning:
 *     - uploadToPending()         (main pipeline, general posts)
 *     - uploadForValidation()     (trend + task pipelines)
 *
 *   content_validation_model.js no longer declares its own Cloudinary instance.
 *   storytrend_validation_handler.js and task_validation_helpers.js import
 *   uploadForValidation() and getVideoKeyframeUrls() from here.
 *
 * ── FRAME EXTRACTION ─────────────────────────────────────────────────────────
 *   getVideoKeyframeUrls(publicId, cloudName, durationSeconds):
 *     - Under 5 s  → 2 frames at 33%, 67%
 *     - 5–15 s     → 3 frames at 20%, 50%, 80%
 *     - w_512, c_limit, q_60, f_jpg per frame
 *
 * Folder map (main account only):
 *   ambagplus/profiles/      ← profile pictures
 *   ambagplus/pending/<uid>/ ← awaiting Claude moderation
 *   ambagplus/content/<uid>/ ← approved, live post media
 *
 * Validation pipelines use temporary public IDs and delete after analysis.
 */

import { v2 as cloudinary } from 'cloudinary';
import { Readable }         from 'stream';

// ── Account 1 — main (default cloudinary instance) ───────────────────────────
cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
});

// ── Account 2 ─────────────────────────────────────────────────────────────────
// Separate instance created via Object.create so config() doesn't bleed
// into the default cloudinary instance used for asset storage.
import { v2 as cloudinaryV2Lib } from 'cloudinary';
const cloudinaryTwo = Object.create(cloudinaryV2Lib);
cloudinaryTwo.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_TWO,
  api_key:    process.env.CLOUDINARY_API_KEY_TWO,
  api_secret: process.env.CLOUDINARY_API_SECRET_TWO,
  secure:     true,
});

// ── Account 3 ─────────────────────────────────────────────────────────────────
const cloudinaryThree = Object.create(cloudinaryV2Lib);
cloudinaryThree.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_THREE,
  api_key:    process.env.CLOUDINARY_API_KEY_THREE,
  api_secret: process.env.CLOUDINARY_API_SECRET_THREE,
  secure:     true,
});

// ── Folder map ────────────────────────────────────────────────────────────────
export const FOLDERS = {
  profiles: 'ambagplus/profiles',
  pending:  'ambagplus/pending',
  content:  'ambagplus/content',
};

// ── Size limits ───────────────────────────────────────────────────────────────
export const PROFILE_MAX_BYTES = 10  * 1024 * 1024;
export const CONTENT_IMAGE_MAX = 50  * 1024 * 1024;
export const CONTENT_VIDEO_MAX = 1.1 * 1024 * 1024 * 1024;

// ── Captioning load balancer ──────────────────────────────────────────────────
/**
 * In-memory tracker for AI Content Analysis captioning unit usage.
 * Each account: 500 free units/month. Combined: 1,500/month.
 *
 * Resets on the 1st of each calendar month (UTC). In-memory is intentional —
 * persisting to DB would add unnecessary infrastructure complexity for a
 * free-tier cap. If the server restarts mid-month, the worst case is
 * temporarily re-using account 1 until its real quota errors; the balancer
 * catches that error and rotates anyway via markExhausted().
 */
const CAPTIONING_LIMIT = 500;

const captioningAccounts = [
  {
    name:      'account-1',
    instance:  cloudinary,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  },
  {
    name:      'account-2',
    instance:  cloudinaryTwo,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_TWO,
  },
  {
    name:      'account-3',
    instance:  cloudinaryThree,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_THREE,
  },
];

const captioningBalancer = {
  // { [accountName]: { count: number, month: number } }
  usage: {},

  _currentMonth() {
    return new Date().getUTCMonth();
  },

  _getUsage(accountName) {
    const month = this._currentMonth();
    if (!this.usage[accountName] || this.usage[accountName].month !== month) {
      this.usage[accountName] = { count: 0, month };
    }
    return this.usage[accountName];
  },

  /** Returns the next available account. Falls back to account-1 if all exhausted. */
  getAccount() {
    for (const account of captioningAccounts) {
      const usage = this._getUsage(account.name);
      if (usage.count < CAPTIONING_LIMIT) {
        return account;
      }
    }
    console.warn('[captioningBalancer] ⚠ All 3 accounts exhausted this month — falling back to account-1.');
    return captioningAccounts[0];
  },

  /** Increment usage counter after a successful caption. */
  increment(accountName) {
    const usage = this._getUsage(accountName);
    usage.count++;
    console.log(`[captioningBalancer] ${accountName}: ${usage.count}/${CAPTIONING_LIMIT} units used this month`);
  },

  /** Force-exhaust an account after a quota error so next call rotates away. */
  markExhausted(accountName) {
    const usage = this._getUsage(accountName);
    usage.count = CAPTIONING_LIMIT;
    console.warn(`[captioningBalancer] ${accountName} marked exhausted — will rotate on next request.`);
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function ms(start) { return `${Date.now() - start}ms`; }

function formatBytes(bytes) {
  if (!bytes) return '?';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024)        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

async function toUploadable(file) {
  if (typeof file === 'string') return file;
  if (Buffer.isBuffer(file)) return `data:application/octet-stream;base64,${file.toString('base64')}`;
  if (typeof file.arrayBuffer === 'function') {
    const buf = Buffer.from(await file.arrayBuffer());
    return `data:${file.type};base64,${buf.toString('base64')}`;
  }
  throw new Error('[cloudinary] Unsupported file type passed to toUploadable()');
}

function bufferToStream(buffer) {
  const readable = new Readable();
  readable.push(buffer);
  readable.push(null);
  return readable;
}

// ── Caption extractor ─────────────────────────────────────────────────────────
function extractCaptionFromUploadResult(uploadResult) {
  try {
    const captionData = uploadResult?.info?.detection?.captioning;
    if (!captionData) return null;
    if (captionData.status && captionData.status !== 'complete') return null;
    const caption = captionData?.data?.caption;
    if (!caption || typeof caption !== 'string' || caption.trim().length === 0) return null;
    return caption.trim();
  } catch (err) {
    console.error(`[extractCaptionFromUploadResult] ${err.message}`);
    return null;
  }
}

// ── uploadWithCaptioning — internal balancer core ────────────────────────────
/**
 * Uploads an image with detection: 'captioning' using the active balancer account.
 * On quota error, marks the account exhausted and retries with the next one.
 *
 * @param {string} dataUri   — base64 data URI
 * @param {object} options   — Cloudinary upload options (merged with captioning)
 * @returns {Promise<{ result: object, caption: string|null, accountName: string, cloudName: string }>}
 */
async function uploadWithCaptioning(dataUri, options = {}) {
  const tryUpload = async (account) => {
    console.log(`[uploadWithCaptioning] using ${account.name} (${account.cloudName})`);
    const result  = await account.instance.uploader.upload(dataUri, {
      ...options,
      detection: 'captioning',
    });
    const caption = extractCaptionFromUploadResult(result);
    if (caption) {
      captioningBalancer.increment(account.name);
    } else {
      console.warn(`[uploadWithCaptioning] ⚠ No caption from ${account.name} — verify AI Content Analysis is enabled on ${account.cloudName}`);
    }
    return { result, caption, accountName: account.name, cloudName: account.cloudName };
  };

  const account = captioningBalancer.getAccount();

  try {
    return await tryUpload(account);
  } catch (err) {
    const isQuota = /limit|quota|exceeded|addon|not found|not enabled/i.test(err.message ?? '');
    if (isQuota) {
      captioningBalancer.markExhausted(account.name);
      const next = captioningBalancer.getAccount();
      if (next.name !== account.name) {
        console.log(`[uploadWithCaptioning] retrying with ${next.name} after quota error on ${account.name}`);
        return await tryUpload(next);
      }
    }
    throw err;
  }
}

// ── Video frame extraction ────────────────────────────────────────────────────
/**
 * Returns Cloudinary JPEG frame URLs for a video.
 * Uses the cloudName of the account that stored the video.
 *
 * Frame count:
 *   < 5 s  → 2 frames (33%, 67%)
 *   5–15 s → 3 frames (20%, 50%, 80%)
 *
 * @param {string} publicId
 * @param {string} cloudName
 * @param {number} durationSeconds
 * @returns {string[]}
 */
export function getVideoKeyframeUrls(publicId, cloudName, durationSeconds = 10) {
  const duration = Math.max(1, Math.min(durationSeconds, 15));
  const ratios   = duration < 5 ? [0.33, 0.67] : [0.20, 0.50, 0.80];
  const base     = `https://res.cloudinary.com/${cloudName}/video/upload`;
  return ratios.map(ratio => {
    const offset = Math.max(0, duration * ratio).toFixed(1);
    return `${base}/so_${offset},w_512,c_limit,q_60,f_jpg/${publicId}.jpg`;
  });
}

// ── 1. Profile pictures ───────────────────────────────────────────────────────
export async function uploadProfilePicture(file, uid) {
  const t0 = Date.now();
  console.log(`[uploadProfilePicture] ▶ uid=${uid}`);
  try {
    const fileSize = file.size ?? (Buffer.isBuffer(file) ? file.length : null);
    if (fileSize && fileSize > PROFILE_MAX_BYTES) {
      return { error: 'Profile picture must be under 10 MB.' };
    }
    const existingPublicId = `${FOLDERS.profiles}/${uid}`;
    try {
      await cloudinary.uploader.destroy(existingPublicId, { resource_type: 'image' });
    } catch (destroyErr) {
      console.warn('[uploadProfilePicture] Could not delete previous photo:', destroyErr.message);
    }
    const uploadable = await toUploadable(file);
    const result = await cloudinary.uploader.upload(uploadable, {
      folder:          FOLDERS.profiles,
      public_id:       uid,
      overwrite:       true,
      unique_filename: false,
      use_filename:    false,
      resource_type:   'image',
      transformation: [
        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
        { format: 'webp', quality: 'auto' },
      ],
    });
    console.log(`[uploadProfilePicture] ✓ done in ${ms(t0)}`);
    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error(`[uploadProfilePicture] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to upload profile picture.' };
  }
}

// ── 2. Pending upload (pre-moderation — main pipeline) ───────────────────────
/**
 * IMAGES → uploadWithCaptioning() via balancer → returns analysisText
 * VIDEOS → plain upload on main account → returns frameUrls[]
 */
export async function uploadToPending({ buffer, mimeType, uid, filename }) {
  const t0 = Date.now();
  console.log(`[uploadToPending] ▶ START — ${mimeType}, ${formatBytes(buffer.length)}, uid=${uid}`);

  try {
    const isVideo      = mimeType.startsWith('video/');
    const isImage      = mimeType.startsWith('image/');
    const resourceType = isVideo ? 'video' : 'image';

    if (!isImage && !isVideo) return { error: 'Only images and videos are supported.' };

    const byteLimit = isVideo ? CONTENT_VIDEO_MAX : CONTENT_IMAGE_MAX;
    if (buffer.length > byteLimit) {
      return { error: isVideo ? 'Video exceeds 1.1 GB limit.' : 'Image exceeds 50 MB limit.' };
    }

    const baseName = (filename ?? 'media')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);
    const publicId = `${FOLDERS.pending}/${uid}/${Date.now()}-${baseName}`;

    const baseOptions = {
      public_id:       publicId,
      overwrite:       false,
      unique_filename: false,
      use_filename:    false,
      resource_type:   resourceType,
      tags:            ['ambagplus', 'pending', `uid_${uid}`],
    };

    // ── Image ─────────────────────────────────────────────────────────────
    if (isImage) {
      console.log('[uploadToPending] image path — captioning via balancer');
      const t1      = Date.now();
      const dataUri = `data:${mimeType};base64,${buffer.toString('base64')}`;

      const { result, caption: analysisText } = await uploadWithCaptioning(dataUri, baseOptions);
      console.log(`[uploadToPending] image upload complete: ${ms(t1)}`);

      if (analysisText) {
        console.log(`[uploadToPending] ✓ DONE in ${ms(t0)} — caption: "${analysisText.slice(0, 100)}…"`);
      } else {
        console.warn('[uploadToPending] ⚠ No caption — Claude will rely on user caption only.');
      }

      return {
        pendingPublicId: result.public_id,
        url:             result.secure_url,
        resourceType:    result.resource_type,
        duration:        null,
        analysisText,
        frameUrls:       [],
      };
    }

    // ── Video ─────────────────────────────────────────────────────────────
    console.log('[uploadToPending] video path — plain upload, frames via URL post-upload');
    const t1     = Date.now();
    const stream = bufferToStream(buffer);
    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        { ...baseOptions, chunk_size: 10 * 1024 * 1024 },
        (error, data) => { if (error) reject(error); else resolve(data); }
      );
      stream.pipe(uploadStream);
    });
    console.log(`[uploadToPending] upload_stream complete: ${ms(t1)}`);

    const videoDuration = (typeof result.duration === 'number' && result.duration > 0)
      ? result.duration
      : 10;

    const frameUrls = getVideoKeyframeUrls(
      result.public_id,
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
      videoDuration
    );

    console.log(
      `[uploadToPending] ✓ DONE in ${ms(t0)} — ` +
      `duration=${videoDuration.toFixed(1)}s, ${frameUrls.length} frames queued for Claude vision`
    );

    return {
      pendingPublicId: result.public_id,
      url:             result.secure_url,
      resourceType:    result.resource_type,
      duration:        videoDuration,
      analysisText:    null,
      frameUrls,
    };

  } catch (err) {
    console.error(`[uploadToPending] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to upload media for moderation.' };
  }
}

// ── 3. Validation upload — shared by trend + task pipelines ──────────────────
/**
 * Uploads an IMAGE for trend or task validation using the captioning balancer.
 * Videos are NOT uploaded here — callers pass the publicId to getVideoKeyframeUrls().
 *
 * Returns analysisText (caption), the temp publicId for cleanup, and the
 * Cloudinary instance that stored it (needed for deletion).
 *
 * @param {object} params
 * @param {Buffer} params.buffer
 * @param {string} params.mimeType
 * @param {string} params.folder  — 'trend-validation' | 'task-validation'
 */
export async function uploadForValidation({ buffer, mimeType, folder }) {
  const t0 = Date.now();
  console.log(`[uploadForValidation] ▶ ${mimeType}, ${formatBytes(buffer.length)}, folder=${folder}`);

  if (!mimeType.startsWith('image/')) {
    return { error: 'uploadForValidation only handles images. Videos use getVideoKeyframeUrls().' };
  }

  try {
    const publicId = `${folder}/temp-${Date.now()}`;
    const dataUri  = `data:${mimeType};base64,${buffer.toString('base64')}`;

    const { result, caption: analysisText, accountName, cloudName } = await uploadWithCaptioning(dataUri, {
      public_id:       publicId,
      overwrite:       false,
      unique_filename: false,
      use_filename:    false,
      resource_type:   'image',
    });

    // Resolve the instance that was used so the caller can delete the temp asset
    const instance = captioningAccounts.find(a => a.name === accountName)?.instance ?? cloudinary;

    console.log(
      `[uploadForValidation] ✓ DONE in ${ms(t0)} — ` +
      `${accountName} | caption: ${analysisText ? `"${analysisText.slice(0, 80)}…"` : 'none'}`
    );

    return { analysisText, publicId: result.public_id, cloudName, instance };

  } catch (err) {
    console.error(`[uploadForValidation] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to upload media for validation.', analysisText: null };
  }
}

// ── 4. Promote approved asset to content folder ───────────────────────────────
export async function promoteToContent({ pendingPublicId, uid, resourceType }) {
  const t0 = Date.now();
  console.log(`[promoteToContent] ▶ ${pendingPublicId} → content/`);
  try {
    const newPublicId = pendingPublicId.replace(
      `${FOLDERS.pending}/${uid}/`,
      `${FOLDERS.content}/${uid}/`,
    );
    const result = await cloudinary.uploader.rename(
      pendingPublicId,
      newPublicId,
      { resource_type: resourceType, overwrite: false },
    );
    console.log(`[promoteToContent] ✓ done in ${ms(t0)}`);
    return {
      url:      result.secure_url,
      publicId: result.public_id,
      width:    result.width,
      height:   result.height,
      duration: result.duration,
    };
  } catch (err) {
    console.error(`[promoteToContent] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to promote media to content folder.' };
  }
}

// ── 5. Direct content upload (post-moderation) ────────────────────────────────
export async function uploadContentMedia({ buffer, mimeType, uid, filename }) {
  const t0 = Date.now();
  console.log(`[uploadContentMedia] ▶ START — ${mimeType}, ${formatBytes(buffer.length)}, uid=${uid}`);

  try {
    const isVideo      = mimeType.startsWith('video/');
    const isImage      = mimeType.startsWith('image/');
    const resourceType = isVideo ? 'video' : 'image';

    if (!isImage && !isVideo) return { error: 'Only images and videos are supported.' };

    const baseName = (filename ?? 'media')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);
    const publicId = `${FOLDERS.content}/${uid}/${Date.now()}-${baseName}`;

    const sharedOptions = {
      public_id:       publicId,
      overwrite:       false,
      unique_filename: false,
      use_filename:    false,
      resource_type:   resourceType,
      tags:            ['ambagplus', 'content', `uid_${uid}`],
    };

    let result;
    if (isVideo) {
      const t1     = Date.now();
      const stream = bufferToStream(buffer);
      result = await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          { ...sharedOptions, chunk_size: 10 * 1024 * 1024 },
          (error, data) => { if (error) reject(error); else resolve(data); }
        );
        stream.pipe(uploadStream);
      });
      console.log(`[uploadContentMedia] upload_stream complete: ${ms(t1)}`);
    } else {
      const t1      = Date.now();
      const dataUri = `data:${mimeType};base64,${buffer.toString('base64')}`;
      result        = await cloudinary.uploader.upload(dataUri, sharedOptions);
      console.log(`[uploadContentMedia] image upload complete: ${ms(t1)}`);
    }

    console.log(`[uploadContentMedia] ✓ DONE in ${ms(t0)} — ${result.secure_url}`);
    return {
      url:          result.secure_url,
      publicId:     result.public_id,
      resourceType: result.resource_type,
      width:        result.width,
      height:       result.height,
      duration:     result.duration,
    };
  } catch (err) {
    console.error(`[uploadContentMedia] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to upload compressed media.' };
  }
}

// ── 6. Cleanup helpers ────────────────────────────────────────────────────────
export async function deletePendingMedia(pendingPublicId, resourceType = 'image') {
  const t0 = Date.now();
  console.log(`[deletePendingMedia] ▶ ${pendingPublicId} (${resourceType})`);
  try {
    await cloudinary.uploader.destroy(pendingPublicId, { resource_type: resourceType });
    console.log(`[deletePendingMedia] ✓ done in ${ms(t0)}`);
    return { success: true };
  } catch (err) {
    console.error(`[deletePendingMedia] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to delete pending media.' };
  }
}

export async function deleteMedia(publicId, type = 'image') {
  const t0 = Date.now();
  console.log(`[deleteMedia] ▶ ${publicId} (${type})`);
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: type });
    console.log(`[deleteMedia] ✓ done in ${ms(t0)}`);
    return { success: true };
  } catch (err) {
    console.error(`[deleteMedia] ✗ error in ${ms(t0)}: ${err.message}`);
    return { error: 'Failed to delete media.' };
  }
}

export default cloudinary;