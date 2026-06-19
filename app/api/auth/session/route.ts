/**
 * app/api/auth/session/route.ts
 *
 * Manages the server-side HttpOnly session cookie (`ambag_session`).
 *
 * GET           → returns 200 if session cookie is present, 401 if not
 *                 (used by landing_page to check if user is already logged in
 *                  without triggering a redirect on bare Firebase Auth state)
 * POST { uid }  → sets the cookie   (call after successful Firebase sign-in)
 * DELETE        → clears the cookie (call on logout)
 *
 * SameSite=None + Secure is required for the cookie to be sent inside iframes
 * (e.g. the Next.js mobile preview extension) and other cross-site contexts.
 * In local development (http://localhost) we fall back to SameSite=Lax because
 * browsers refuse to set SameSite=None without Secure, and Secure requires HTTPS.
 *
 * NOTE: A legacy `session` cookie is also written/cleared alongside
 * `ambag_session` so that existing API routes (e.g. create-campus-admin)
 * that still read the old cookie name continue to work without modification.
 */

import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME        = 'ambag_session';
const LEGACY_COOKIE_NAME = 'session';        // ← kept for backward-compat

// 14 days in seconds — keeps the user "remembered" across browser restarts.
// Cleared immediately on explicit logout regardless of this value.
const MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

// SameSite=None requires Secure=true, which requires HTTPS.
// Localhost is always HTTP in dev, so we fall back to Lax there.
// In production (HTTPS) we always use None so iframes and cross-site
// contexts (mobile preview, embedded views) can send the cookie.
const isProduction = process.env.NODE_ENV === 'production';

// Shared cookie options (without the value / maxAge, which differ on clear)
function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure:   isProduction,           // must be true when sameSite=none
    sameSite: (isProduction           // none = works in iframes + cross-site
      ? 'none'                        // lax  = dev fallback (localhost HTTP)
      : 'lax') as 'none' | 'lax',
    path:     '/',
    maxAge,
  };
}

// ── GET /api/auth/session — check if session cookie is present ───────────────
// Used by landing_page/page.js to distinguish between:
//   (a) a returning logged-in user (cookie present) → redirect to feed
//   (b) a mid-OAuth popup where Firebase Auth fired but Firestore check hasn't
//       finished yet (cookie absent) → stay on landing, don't redirect
export async function GET(req: NextRequest) {
  const cookie = req.cookies.get(COOKIE_NAME) ?? req.cookies.get(LEGACY_COOKIE_NAME);

  if (cookie?.value) {
    return NextResponse.json({ ok: true, uid: cookie.value });
  }

  return NextResponse.json({ error: 'No session.' }, { status: 401 });
}

// ── POST /api/auth/session — set cookie ──────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const { uid } = await req.json();

    if (!uid || typeof uid !== 'string') {
      return NextResponse.json({ error: 'Invalid UID.' }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });

    // Primary cookie used by newer API routes
    res.cookies.set(COOKIE_NAME, uid, cookieOptions(MAX_AGE_SECONDS));

    // Legacy cookie — keeps older API routes (e.g. create-campus-admin) working
    res.cookies.set(LEGACY_COOKIE_NAME, uid, cookieOptions(MAX_AGE_SECONDS));

    return res;
  } catch {
    return NextResponse.json({ error: 'Failed to create session.' }, { status: 500 });
  }
}

// ── DELETE /api/auth/session — clear cookie ──────────────────────────────────
export async function DELETE() {
  const res = NextResponse.json({ ok: true });

  res.cookies.set(COOKIE_NAME,        '', cookieOptions(0));
  res.cookies.set(LEGACY_COOKIE_NAME, '', cookieOptions(0));

  return res;
}