/**
 * app/api/compress-video/route.js
 *
 * POST /api/compress-video
 *
 * Accepts a multipart form with a single `video` field (a WebM or MP4 blob
 * from the client-side MediaRecorder), compresses it with ffmpeg via
 * media_compressor.js, and streams the resulting MP4 back.
 *
 * Gate conditions (enforced server-side, matching client-side checks):
 *   • File size  ≤ 20 MB  (raw uploaded bytes)
 *   • Duration   ≤ 60 s   (verified via ffprobe before compression)
 *
 * Returns:
 *   200 + video/mp4 body  on success
 *   400                   if file missing, too large, or too long
 *   500                   if ffmpeg fails (client falls back to raw WebM)
 *
 * The client treats any non-200 as a soft failure and uses the raw WebM.
 */

import { NextResponse } from 'next/server';
import { compressVideo, getVideoDuration } from '@/app/utils/media_compressor';

const MAX_BYTES    = 20 * 1024 * 1024; // 20 MB
const MAX_DURATION = 60;               // seconds

export async function POST(request) {
  try {
    const formData = await request.formData();
    const videoFile = formData.get('video');

    if (!videoFile || typeof videoFile === 'string') {
      return NextResponse.json({ error: 'No video file provided.' }, { status: 400 });
    }

    const inputBuffer = Buffer.from(await videoFile.arrayBuffer());

    // Server-side size gate — belt-and-suspenders over the client check
    if (inputBuffer.length > MAX_BYTES) {
      return NextResponse.json(
        { error: `File too large (${(inputBuffer.length / (1024 * 1024)).toFixed(1)} MB > 20 MB limit).` },
        { status: 400 },
      );
    }

    // Duration gate via ffprobe — prevents slow server compression on long clips
    const duration = await getVideoDuration(inputBuffer);
    if (duration > MAX_DURATION) {
      return NextResponse.json(
        { error: `Clip too long (${Math.round(duration)}s > ${MAX_DURATION}s limit).` },
        { status: 400 },
      );
    }

    // Compress: WebM → H.264 MP4 with faststart, CRF 28, max 1280px
    const { buffer: compressed, originalBytes, compressedBytes } = await compressVideo(
      inputBuffer,
      videoFile.type || 'video/webm',
    );

    console.log(
      `[compress-video] ${(originalBytes / (1024 * 1024)).toFixed(1)} MB → ` +
      `${(compressedBytes / (1024 * 1024)).toFixed(1)} MB ` +
      `(${Math.round((1 - compressedBytes / originalBytes) * 100)}% reduction, ${Math.round(duration)}s clip)`,
    );

    return new NextResponse(compressed, {
      status: 200,
      headers: {
        'Content-Type':        'video/mp4',
        'Content-Length':      String(compressed.length),
        'X-Original-Bytes':    String(originalBytes),
        'X-Compressed-Bytes':  String(compressedBytes),
      },
    });

  } catch (err) {
    console.error('[compress-video] Unhandled error:', err);
    return NextResponse.json(
      { error: 'Compression failed. The raw clip will be used instead.' },
      { status: 500 },
    );
  }
}
