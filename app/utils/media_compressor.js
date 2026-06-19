/**
 * media_compressor.js
 * app/utils/media_compressor.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * Compresses images and videos AFTER Gemini analysis and BEFORE Cloudinary upload.
 * This preserves full quality for accurate AI moderation while saving storage.
 *
 * Image compression  → Sharp (WebP, max 1920px, quality 85)
 * Video compression  → ffmpeg-static + child_process (H.264, CRF 28, max 1280px)
 *
 * PERFORMANCE NOTES:
 *   compressVideo is inherently slow (~5–15s for a 15s clip on Vercel).
 *   The compress step itself cannot be made meaningfully faster without:
 *     a) reducing CRF (worse compression, larger files)
 *     b) using -preset ultrafast (worse compression, larger files)
 *     c) skipping video compression for clips already under a size threshold
 *        (already implemented — see SKIP_THRESHOLD_BYTES)
 *
 * Install dependencies:
 *   npm install sharp ffmpeg-static
 */

import sharp          from 'sharp';
import { spawn }      from 'child_process';
import ffmpegPath     from 'ffmpeg-static';
import { tmpdir }     from 'os';
import { join }       from 'path';
import { writeFile, readFile, unlink } from 'fs/promises';
import { randomUUID } from 'crypto';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024)        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}
function ms(start) { return `${Date.now() - start}ms`; }

// ── ffmpeg runner ─────────────────────────────────────────────────────────────

/**
 * Runs an ffmpeg command and streams stderr for progress/error logging.
 * Resolves on exit code 0, rejects with stderr output on any other code.
 */
function runFfmpeg(args, label = '[ffmpeg]') {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args);
    const errLines = [];

    proc.stderr.on('data', (chunk) => {
      const line = chunk.toString();
      errLines.push(line);
      process.stdout.write(`${label} ${line}`);
    });

    proc.on('error', (err) => reject(new Error(`${label} spawn error: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} exited with code ${code}:\n${errLines.slice(-5).join('')}`));
    });
  });
}

// ── Image compression ─────────────────────────────────────────────────────────

/**
 * Compresses an image buffer using Sharp.
 * Converts to WebP, resizes to max 1920px width (preserving aspect ratio),
 * quality 85 — visually lossless at normal viewing sizes.
 *
 * @param {Buffer} inputBuffer   Raw image bytes
 * @param {string} mimeType      e.g. 'image/jpeg', 'image/png'
 * @returns {Promise<{ buffer: Buffer, mimeType: string, originalBytes: number, compressedBytes: number }>}
 */
export async function compressImage(inputBuffer, mimeType) {
  const t0 = Date.now();
  const originalBytes = inputBuffer.length;
  console.log(`[compressImage] ▶ START — ${mimeType}, ${formatBytes(originalBytes)}`);

  try {
    const t1 = Date.now();
    const compressedBuffer = await sharp(inputBuffer)
      .resize({
        width:  1920,
        height: 1920,
        fit:    'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 85, effort: 4 })
      .toBuffer();
    console.log(`[compressImage] sharp encode: ${ms(t1)}`);

    const compressedBytes = compressedBuffer.length;
    console.log(
      `[compressImage] ✓ DONE in ${ms(t0)} — ${formatBytes(originalBytes)} → ${formatBytes(compressedBytes)} ` +
      `(${Math.round((1 - compressedBytes / originalBytes) * 100)}% reduction)`
    );

    return { buffer: compressedBuffer, mimeType: 'image/webp', originalBytes, compressedBytes };
  } catch (err) {
    console.error(`[compressImage] ✗ Sharp error in ${ms(t0)} — returning original: ${err.message}`);
    return { buffer: inputBuffer, mimeType, originalBytes, compressedBytes: originalBytes };
  }
}

// ── Video compression ─────────────────────────────────────────────────────────

/**
 * Compresses a video buffer using ffmpeg-static.
 * Target: H.264 video, AAC audio, max 1280px width, CRF 28.
 *
 * PERFORMANCE NOTE:
 *   This is inherently CPU-bound. For a 15s 1080p clip, expect:
 *     preset=fast      → ~5–12s on Vercel (current)
 *     preset=veryfast  → ~3–7s  (slightly larger files, ~5% bigger)
 *     preset=ultrafast → ~2–4s  (noticeably larger files, ~15% bigger)
 *   Change '-preset', 'fast' below to 'veryfast' or 'ultrafast' if
 *   upload speed matters more than final file size.
 *
 *   SKIP THRESHOLD: If the buffer is already small (< 5MB),
 *   compression is skipped entirely — the file is already tiny enough
 *   that the encode overhead isn't worth it. See SKIP_THRESHOLD_BYTES.
 *
 * @param {Buffer} inputBuffer   Raw video bytes
 * @param {string} mimeType      e.g. 'video/mp4', 'video/quicktime'
 * @returns {Promise<{ buffer: Buffer, mimeType: string, originalBytes: number, compressedBytes: number }>}
 */
const SKIP_THRESHOLD_BYTES = 5 * 1024 * 1024; // 5 MB — skip compress for tiny clips

export async function compressVideo(inputBuffer, mimeType) {
  const t0 = Date.now();
  const originalBytes = inputBuffer.length;
  console.log(`[compressVideo] ▶ START — ${mimeType}, ${formatBytes(originalBytes)}`);

  // PERF: Skip compression for very small files — faster pipeline, negligible storage cost
  if (originalBytes <= SKIP_THRESHOLD_BYTES) {
    console.log(`[compressVideo] ✓ SKIP — ${formatBytes(originalBytes)} is under threshold, passing through unchanged`);
    return { buffer: inputBuffer, mimeType: 'video/mp4', originalBytes, compressedBytes: originalBytes };
  }

  const id     = randomUUID();
  const tmpIn  = join(tmpdir(), `ambag_in_${id}.mp4`);
  const tmpOut = join(tmpdir(), `ambag_out_${id}.mp4`);

  try {
    const t1 = Date.now();
    await writeFile(tmpIn, inputBuffer);
    console.log(`[compressVideo] writeFile(in): ${ms(t1)}`);

    const t2 = Date.now();
    await runFfmpeg([
      '-i',        tmpIn,
      '-vcodec',   'libx264',
      '-acodec',   'aac',
      '-crf',      '28',
      '-preset',   'fast',           // change to 'veryfast' to trade ~5% size for ~30% speed
      '-vf',       'scale=\'min(1280,iw):-2\'',
      '-movflags', '+faststart',
      '-y',        tmpOut,
    ], '[compressVideo]');
    console.log(`[compressVideo] ffmpeg encode: ${ms(t2)}`);

    const t3 = Date.now();
    const compressedBuffer = await readFile(tmpOut);
    console.log(`[compressVideo] readFile(out): ${ms(t3)}`);

    const compressedBytes = compressedBuffer.length;
    console.log(
      `[compressVideo] ✓ DONE in ${ms(t0)} — ${formatBytes(originalBytes)} → ${formatBytes(compressedBytes)} ` +
      `(${Math.round((1 - compressedBytes / originalBytes) * 100)}% reduction)`
    );

    return { buffer: compressedBuffer, mimeType: 'video/mp4', originalBytes, compressedBytes };
  } catch (err) {
    console.error(`[compressVideo] ✗ ffmpeg error in ${ms(t0)} — returning original: ${err.message}`);
    return { buffer: inputBuffer, mimeType, originalBytes, compressedBytes: originalBytes };
  } finally {
    await Promise.allSettled([
      unlink(tmpIn).catch(() => {}),
      unlink(tmpOut).catch(() => {}),
    ]);
  }
}

// ── Duration extractor ────────────────────────────────────────────────────────

/**
 * Reads the duration of a video buffer in seconds using ffprobe.
 * Used by moderate-media/route.js for video duration enforcement.
 *
 * @param {Buffer} inputBuffer
 * @returns {Promise<number>} Duration in seconds, or Infinity on failure
 */
export async function getVideoDuration(inputBuffer) {
  const t0          = Date.now();
  const id          = randomUUID();
  const tmpIn       = join(tmpdir(), `ambag_probe_${id}.mp4`);
  const ffprobePath = ffmpegPath.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1');

  console.log(`[getVideoDuration] ▶ probing ${formatBytes(inputBuffer.length)}…`);

  try {
    await writeFile(tmpIn, inputBuffer);

    const duration = await new Promise((resolve, reject) => {
      const proc = spawn(ffprobePath, [
        '-v',            'error',
        '-show_entries', 'format=duration',
        '-of',           'json',
        tmpIn,
      ]);

      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', chunk => { stdout += chunk.toString(); });
      proc.stderr.on('data', chunk => { stderr += chunk.toString(); });
      proc.on('error', err => reject(new Error(`ffprobe spawn error: ${err.message}`)));
      proc.on('close', code => {
        if (code !== 0) return reject(new Error(`ffprobe exited ${code}: ${stderr}`));
        try {
          const parsed = JSON.parse(stdout);
          const d      = parseFloat(parsed?.format?.duration);
          resolve(isNaN(d) ? Infinity : d);
        } catch {
          reject(new Error(`ffprobe JSON parse error: ${stdout}`));
        }
      });
    });

    console.log(`[getVideoDuration] ✓ ${duration.toFixed(2)}s in ${ms(t0)}`);
    return duration;
  } catch (err) {
    console.error(`[getVideoDuration] ✗ error in ${ms(t0)}: ${err.message}`);
    return Infinity;
  } finally {
    await unlink(tmpIn).catch(() => {});
  }
}

// ── Unified compressor ────────────────────────────────────────────────────────

/**
 * Compresses a media file (image or video) based on its MIME type.
 *
 * @param {Buffer} buffer
 * @param {string} mimeType
 * @returns {Promise<{ buffer: Buffer, mimeType: string, originalBytes: number, compressedBytes: number }>}
 */
export async function compressMedia(buffer, mimeType) {
  if (mimeType.startsWith('image/')) return compressImage(buffer, mimeType);
  if (mimeType.startsWith('video/')) return compressVideo(buffer, mimeType);
  return { buffer, mimeType, originalBytes: buffer.length, compressedBytes: buffer.length };
}