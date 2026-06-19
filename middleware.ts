/**
 * middleware.ts  (project root — next to package.json)
 *
 * Redirect rules:
 *
 *  ┌──────────────────────────────┬──────────────────────────────────────────┐
 *  │ Route                        │ Action                                   │
 *  ├──────────────────────────────┼──────────────────────────────────────────┤
 *  │ / (root)                     │ → /landing_page (always)                 │
 *  │ Everything else              │ pass through — client handles auth       │
 *  └──────────────────────────────┴──────────────────────────────────────────┘
 *
 * WHY SIMPLIFIED:
 *   Cookie-based auth protection in middleware requires SameSite=None + Secure,
 *   which browsers silently refuse to set over HTTP (localhost dev). This caused
 *   the mobile preview extension (an iframe on HTTP localhost) to lose the session
 *   cookie on every request, so middleware redirected logged-in users back to
 *   /landing_page even after a successful login.
 *
 *   Auth protection is now handled client-side where Firebase Auth's IndexedDB
 *   persistence works correctly in all contexts including iframes:
 *
 *   • feed_page/page.js    — onAuthStateChanged → router.push('/') if no user
 *   • landing_page/page.js — onAuthStateChanged → router.push('/feed_page') if user
 *
 * PRODUCTION NOTE:
 *   In production (HTTPS), the session cookie works correctly everywhere and
 *   could be used to restore middleware protection if desired. The client-side
 *   fallback is safe in both environments so no change is needed on deploy.
 */

import { NextRequest, NextResponse } from 'next/server';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Root always goes to landing_page — the landing page itself immediately
  // redirects to /feed_page if Firebase Auth detects an active session.
  if (pathname === '/') {
    return NextResponse.redirect(new URL('/landing_page', req.url));
  }

  return NextResponse.next();
}

export const config = {
  /*
   * Match every route EXCEPT:
   *   - Next.js internals (_next/static, _next/image)
   *   - All API routes  (api/)
   *   - Common static assets (favicon, images, fonts, etc.)
   *
   * Keeping API routes out of the matcher is critical — the session
   * POST/DELETE endpoint must always be reachable regardless of cookie state.
   */
  matcher: [
    '/((?!_next/static|_next/image|api/|favicon.ico|assets/).*)',
  ],
};