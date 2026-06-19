/**
 * content.js
 * app/utils/content.js
 *
 * Server-side only — never import this in a Client Component.
 * Handles all content media uploads (post images and post videos).
 * Profile pictures are handled separately in app/lib/cloudinary.js
 *
 * Content limits:
 *   - Images : 50 MB max
 *   - Videos : 1.1 GB max (≈ 30 mins) for long-form content
 *              75 MB  max (≈ 2 mins)  for short-form content
 */

import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
});

const FOLDERS = {
  images: 'ambagplus/posts/images',
  videos: 'ambagplus/posts/videos',
};

// ── File size limits ─────────────────────────────────────────────────────────
export const CONTENT_IMAGE_MAX_BYTES     = 50  * 1024 * 1024;         // 50 MB
export const CONTENT_VIDEO_SHORT_MAX_BYTES = 75  * 1024 * 1024;       // 75 MB  (~2 min)
export const CONTENT_VIDEO_LONG_MAX_BYTES  = 1.1 * 1024 * 1024 * 1024; // 1.1 GB (~30 min)

const BASE_OPTIONS = {
  overwrite:       false,
  unique_filename: true,
  use_filename:    false,
};

async function toUploadable(file) {
  if (typeof file === 'string') return file;

  if (Buffer.isBuffer(file)) {
    return `data:application/octet-stream;base64,${file.toString('base64')}`;
  }

  if (typeof file.arrayBuffer === 'function') {
    const buf = Buffer.from(await file.arrayBuffer());
    return `data:${file.type};base64,${buf.toString('base64')}`;
  }

  throw new Error('[content] Unsupported file type passed to toUploadable()');
}

/**
 * Uploads an image attached to a post.
 * Max 50 MB. Converts to WebP. Max dimension 1920px.
 *
 * @param {File|Buffer|string} file
 * @param {string}             userId — Firebase Auth UID of the poster
 * @returns {Promise<{ url: string, publicId: string } | { error: string }>}
 */
export async function uploadPostImage(file, userId) {
  try {
    const fileSize = file.size ?? (Buffer.isBuffer(file) ? file.length : null);
    if (fileSize && fileSize > CONTENT_IMAGE_MAX_BYTES) {
      return { error: 'Content image must be under 50 MB.' };
    }

    const uploadable = await toUploadable(file);
    const result     = await cloudinary.uploader.upload(uploadable, {
      ...BASE_OPTIONS,
      folder:        `${FOLDERS.images}/${userId}`,
      resource_type: 'image',
      transformation: [
        { width: 1920, height: 1920, crop: 'limit' },
        { format: 'webp', quality: 'auto' },
      ],
    });

    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error('[uploadPostImage]', err.message);
    return { error: 'Failed to upload image.' };
  }
}

/**
 * Uploads a short-form video (≈ 2 min, max 75 MB).
 *
 * @param {File|Buffer|string} file
 * @param {string}             userId
 * @returns {Promise<{ url: string, publicId: string } | { error: string }>}
 */
export async function uploadPostVideoShort(file, userId) {
  try {
    const fileSize = file.size ?? (Buffer.isBuffer(file) ? file.length : null);
    if (fileSize && fileSize > CONTENT_VIDEO_SHORT_MAX_BYTES) {
      return { error: 'Short video must be under 75 MB (approx. 2 minutes).' };
    }

    const uploadable = await toUploadable(file);
    const result     = await cloudinary.uploader.upload(uploadable, {
      ...BASE_OPTIONS,
      folder:        `${FOLDERS.videos}/${userId}/short`,
      resource_type: 'video',
    });

    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error('[uploadPostVideoShort]', err.message);
    return { error: 'Failed to upload short video.' };
  }
}

/**
 * Uploads a long-form video (≈ 30 min, max 1.1 GB).
 *
 * @param {File|Buffer|string} file
 * @param {string}             userId
 * @returns {Promise<{ url: string, publicId: string } | { error: string }>}
 */
export async function uploadPostVideoLong(file, userId) {
  try {
    const fileSize = file.size ?? (Buffer.isBuffer(file) ? file.length : null);
    if (fileSize && fileSize > CONTENT_VIDEO_LONG_MAX_BYTES) {
      return { error: 'Long video must be under 1.1 GB (approx. 30 minutes).' };
    }

    const uploadable = await toUploadable(file);
    const result     = await cloudinary.uploader.upload(uploadable, {
      ...BASE_OPTIONS,
      folder:        `${FOLDERS.videos}/${userId}/long`,
      resource_type: 'video',
    });

    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error('[uploadPostVideoLong]', err.message);
    return { error: 'Failed to upload long video.' };
  }
}

/**
 * Deletes a content asset by its Cloudinary public_id.
 * Use when a user deletes a post to avoid orphaned files.
 *
 * @param {string}          publicId
 * @param {'image'|'video'} type
 */
export async function deleteContentMedia(publicId, type = 'image') {
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: type });
    return { success: true };
  } catch (err) {
    console.error('[deleteContentMedia]', err.message);
    return { error: 'Failed to delete media.' };
  }
}