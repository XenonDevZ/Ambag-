/**
 * route.js
 * app/api/validate-caption/route.js
 *
 * POST /api/validate-caption
 *
 * Body (JSON): { text: string }
 *
 * Response (JSON):
 *   {
 *     approved:     boolean,
 *     sdgValid:     boolean,
 *     safeContent:  boolean,
 *     sdgsDetected: string[],
 *     reason:       string,   // '' when approved; user-facing message only on rejection
 *   }
 *
 * UX contract:
 *   - approved: true  → caller proceeds silently, no message shown to the user
 *   - approved: false → caller shows `reason` to the user as an error banner
 */

import { NextResponse } from 'next/server';
import { moderateCaption } from '@/app/utils/caption_moderation';

export async function POST(request) {
  let caption = '';

  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body.text !== 'string') {
      console.warn('[/api/validate-caption] Bad request — body:', JSON.stringify(body));
      return NextResponse.json(
        { approved: false, reason: 'Invalid request — expected { text: string }.' },
        { status: 400 }
      );
    }

    caption = body.text.trim();
    console.log(`[/api/validate-caption] Received caption (${caption.length} chars): "${caption.slice(0, 120)}"`);

    if (!caption) {
      return NextResponse.json(
        {
          approved:     false,
          sdgValid:     false,
          safeContent:  true,
          sdgsDetected: [],
          reason:       'Please write a caption describing your SDG-related activity before posting.',
        },
        { status: 200 }
      );
    }

    const result = await moderateCaption(caption);

    console.log(
      `[/api/validate-caption] Result → approved=${result.valid}, ` +
      `sdgValid=${result.sdgValid}, safeContent=${result.safeContent}`
    );
    if (!result.valid) {
      console.log(`[/api/validate-caption] Rejection reason: "${result.reason}"`);
    }

    return NextResponse.json(
      {
        approved:     result.valid,
        sdgValid:     result.sdgValid,
        safeContent:  result.safeContent,
        sdgsDetected: result.sdgsDetected,
        // Only include a reason on rejection — empty string on approval so the
        // client can proceed silently without showing any feedback message.
        reason:       result.valid ? '' : result.reason,
      },
      { status: 200 }
    );

  } catch (err) {
    console.error(`[/api/validate-caption] Unexpected error for caption "${caption.slice(0, 80)}":`, err.message);
    console.error('[/api/validate-caption] stack:', err.stack?.slice(0, 400));

    // Fail closed — a server crash must not approve the post
    return NextResponse.json(
      {
        approved:     false,
        sdgValid:     false,
        safeContent:  false,
        sdgsDetected: [],
        reason:       'Caption validation failed due to a server error. Please try again.',
      },
      { status: 500 }
    );
  }
}