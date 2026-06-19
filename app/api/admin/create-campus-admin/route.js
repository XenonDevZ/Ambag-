/**
 * app/api/admin/create-campus-admin/route.js
 *
 * POST /api/admin/create-campus-admin
 *
 * Creates a new campus admin account via Firebase Auth + Firestore.
 * Only callable by authenticated super-admins.
 *
 * Request body (JSON):
 * {
 *   email:          string   — must be @national-u.edu.ph
 *   password:       string
 *   firstName:      string
 *   lastName:       string
 *   collegeDept:    string
 *   facultyId:      string
 *   contacts:       string[]  — [contact1, contact2?]
 *   emails:         string[]  — [altEmail1, altEmail2?]
 *   campusId:       string | null
 *   campusLabel:    string | null
 *   profilePicture: { url: string, publicId: string } | null
 * }
 *
 * Success response (200):
 * { success: true, uid: string, email: string }
 *
 * Error response (4xx / 5xx):
 * { error: string }
 *
 * Auth:
 *   Reads the session cookie from the incoming request directly.
 *   Supports both 'session' (legacy) and 'ambag_session' (current) cookie
 *   names so the route works regardless of which was set during sign-in.
 */

import { NextResponse }               from 'next/server';
import { createCampusAdminAccount }   from '@/app/lib/acc_creation';
import { getAdminAuth }               from '@/app/lib/firebase-admin';

// ── Admin email guard ─────────────────────────────────────────────────────────
const ADMIN_EMAIL_REGEX = /^[a-zA-Z][a-zA-Z0-9._]*@national-u\.edu\.ph$/;

function isAdminEmail(email) {
  return ADMIN_EMAIL_REGEX.test((email ?? '').trim().toLowerCase());
}

/**
 * Parses a raw Cookie header string and returns the value for `name`,
 * or undefined if not present.
 *
 * Using the raw header avoids any caching / context issues with
 * next/headers `cookies()` that can cause it to miss freshly-set cookies
 * in some Next.js / Turbopack dev-mode scenarios.
 */
function getCookieFromHeader(cookieHeader, name) {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key.trim() === name) return rest.join('=').trim();
  }
  return undefined;
}

// ── POST handler ──────────────────────────────────────────────────────────────
export async function POST(request) {
  try {
    // ── 1. Verify caller is an authenticated super-admin ───────────────────
    //
    // Read directly from the request's Cookie header rather than using
    // next/headers `cookies()`. This is more reliable in dev (Turbopack)
    // and works identically in production.
    //
    // We accept both cookie names:
    //   'session'       — written by the legacy JS session route
    //   'ambag_session' — written by the current TS session route
    //
    const cookieHeader = request.headers.get('cookie') ?? '';
    const sessionUid   =
      getCookieFromHeader(cookieHeader, 'session') ||
      getCookieFromHeader(cookieHeader, 'ambag_session');

    if (!sessionUid) {
      console.error(
        '[create-campus-admin] No session cookie found. Cookie header:',
        cookieHeader || '(empty)'
      );
      return NextResponse.json(
        { error: 'Unauthorized: no active session.' },
        { status: 401 }
      );
    }

    // Fetch the caller's Auth record to confirm their email domain
    const adminAuth = getAdminAuth();
    let callerRecord;

    try {
      callerRecord = await adminAuth.getUser(sessionUid);
    } catch (err) {
      console.error('[create-campus-admin] getUser failed for uid:', sessionUid, err);
      return NextResponse.json(
        { error: 'Unauthorized: could not verify session.' },
        { status: 401 }
      );
    }

    if (!isAdminEmail(callerRecord.email)) {
      return NextResponse.json(
        { error: 'Forbidden: only super-admins can create campus admin accounts.' },
        { status: 403 }
      );
    }

    // ── 2. Parse + validate request body ──────────────────────────────────
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body.' },
        { status: 400 }
      );
    }

    const {
      email,
      password,
      firstName,
      lastName,
      collegeDept,
      facultyId,
      contacts       = [],
      emails         = [],
      campusId       = null,
      campusLabel    = null,
      profilePicture = null,
    } = body;

    // Quick surface-level check before handing off to the library
    if (!email || !password || !firstName || !lastName || !collegeDept || !facultyId) {
      return NextResponse.json(
        { error: 'Missing required fields: email, password, firstName, lastName, collegeDept, facultyId.' },
        { status: 400 }
      );
    }

    // ── 3. Delegate account creation to the library ────────────────────────
    const result = await createCampusAdminAccount({
      email,
      password,
      firstName,
      lastName,
      collegeDept,
      facultyId,
      contacts,
      emails,
      campusId,
      campusLabel,
      profilePicture,
      createdByUid: sessionUid,
    });

    if (result.error) {
      // Distinguish known client errors (duplicate email, etc.) from
      // unexpected server errors using a simple heuristic: known errors
      // come back as strings we compose ourselves; anything else is 500.
      const isClientError =
        result.error.includes('already exists') ||
        result.error.includes('required')       ||
        result.error.includes('not valid')       ||
        result.error.includes('domain');

      return NextResponse.json(
        { error: result.error },
        { status: isClientError ? 400 : 500 }
      );
    }

    // ── 4. Success ──────────────────────────────────────────────────────────
    return NextResponse.json(
      { success: true, uid: result.uid, email: result.email },
      { status: 200 }
    );

  } catch (err) {
    console.error('[POST /api/admin/create-campus-admin] Unhandled error:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    );
  }
}