/**
 * app/utils/challenge_submissions_model.js
 *
 * Client-side utility that sends the user's entry (caption + files) to
 * /api/validate-challenge-entry for Gemini-powered relevance validation.
 *
 * Usage:
 *   import { validateChallengeEntry } from '@/app/utils/challenge_submissions_model';
 *
 *   const result = await validateChallengeEntry({
 *     files,                  // File[] — one or more File objects (images or videos)
 *     caption,                // string — user's caption (may be empty)
 *     challenge: {
 *       name, description, instructions, tags,
 *     },
 *   });
 *
 *   if (!result.relevant) {
 *     showError(result.reason);
 *   }
 *
 * Legacy single-file usage is still supported:
 *   validateChallengeEntry({ file, caption, challenge })
 */

/**
 * @typedef {{ relevant: boolean, reason: string, error?: string }} ValidationResult
 */

/**
 * Converts a File to a base64 data string (without the data-URL prefix).
 * Works for both image/* and video/* MIME types.
 * @param {File} file
 * @returns {Promise<string>}
 */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result.split(',')[1]); // strip "data:...;base64,"
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Validates a challenge entry against the challenge's description + instructions
 * using Gemini vision running server-side. Supports images and videos.
 *
 * Sends JSON (not FormData) so Next.js App Router never misidentifies the
 * request as a Server Action and returns "Server action not found."
 *
 * @param {{
 *   files?:    File[],        // preferred — array of File objects (images or videos)
 *   file?:     File,          // legacy single-file fallback
 *   caption:   string,
 *   challenge: {
 *     name:         string,
 *     description:  string,
 *     instructions: string,
 *     tags?:        string[],
 *   }
 * }} params
 * @returns {Promise<ValidationResult>}
 */
export async function validateChallengeEntry({ files, file, caption, challenge }) {
  try {
    // Normalise: support both `files` (array) and legacy `file` (single)
    const fileList = files?.length ? files : file ? [file] : [];

    if (fileList.length === 0) {
      // Nothing to validate — let the submission layer handle the empty-media guard
      return { relevant: true, reason: 'No media provided; validation skipped.' };
    }

    // Encode every file to base64 in parallel
    const encodedFiles = await Promise.all(
      fileList.map(async (f) => ({
        fileBase64:   await fileToBase64(f),
        fileMimeType: f.type,
        fileName:     f.name,
      }))
    );

    const res = await fetch('/api/validate-challenge-entry', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Multi-file payload — the API receives an array
        mediaFiles:             encodedFiles,

        // Legacy single-file fields kept for backwards compatibility in case
        // the API route still reads them as a fallback
        fileBase64:             encodedFiles[0].fileBase64,
        fileMimeType:           encodedFiles[0].fileMimeType,
        fileName:               encodedFiles[0].fileName,

        challengeName:          challenge.name          ?? '',
        challengeDescription:   challenge.description   ?? '',
        challengeInstructions:  challenge.instructions  ?? '',
        challengeTags:          challenge.tags          ?? [],
        caption:                caption                 ?? '',
      }),
    });

    // Guard: if the response is not JSON, log the raw body and fail open
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const rawText = await res.text();
      console.error('[validateChallengeEntry] Non-JSON response from server:', rawText);
      return { relevant: true, reason: 'Validation skipped.' };
    }

    const data = await res.json();

    if (!res.ok) {
      console.error('[validateChallengeEntry] server error:', data);
      return { relevant: true, reason: 'Validation skipped.' };
    }

    return {
      relevant: !!data.relevant,
      reason:   data.reason ?? (data.relevant ? 'Approved.' : 'Entry rejected.'),
    };
  } catch (err) {
    console.error('[validateChallengeEntry] fetch failed:', err.message);
    return { relevant: true, reason: 'Validation skipped due to network error.' };
  }
}