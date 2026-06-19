/**
 * firebase_admin.js
 * app/lib/firebase_admin.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * Initializes the Firebase Admin SDK using a service account.
 * Uses a singleton pattern so the app is only initialized once,
 * even across multiple hot-reloads in Next.js dev mode.
 *
 * Used by:
 *   - upload_rate_limiter.js  (Firestore read/write for daily upload quotas)
 *   - Any future server-side Firestore, Auth, or Storage Admin operations
 *
 * Setup:
 *   1. Go to Firebase Console → Project Settings → Service Accounts
 *   2. Click "Generate new private key" → download the JSON file
 *   3. Copy the three values below into your .env.local:
 *
 *      FIREBASE_ADMIN_PROJECT_ID=your-project-id
 *      FIREBASE_ADMIN_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
 *      FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
 *
 *   IMPORTANT: The private key must be wrapped in double quotes in .env.local
 *   because it contains newlines. Next.js will handle the quoting correctly.
 *
 * Install dependency (if not already installed):
 *   npm install firebase-admin
 */

import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getFirestore }                          from 'firebase-admin/firestore';
import { getAuth }                               from 'firebase-admin/auth';

// ── Singleton initializer ─────────────────────────────────────────────────────

/**
 * Returns the initialized Firebase Admin app instance.
 * Safe to call multiple times — only initializes once per process.
 *
 * @returns {import('firebase-admin/app').App}
 */
export function getAdminApp() {
  // If already initialized (e.g. during Next.js hot-reload), reuse it
  if (getApps().length > 0) return getApp();

  const projectId   = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey  = process.env.FIREBASE_ADMIN_PRIVATE_KEY;

  // ── Validate env vars at startup so misconfiguration is obvious ───────────
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      '[firebase_admin] Missing required environment variables.\n' +
      'Ensure FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, ' +
      'and FIREBASE_ADMIN_PRIVATE_KEY are set in .env.local.\n' +
      'See app/lib/firebase_admin.js for setup instructions.',
    );
  }

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      // .env.local stores \n as a literal string — replace with real newlines
      privateKey: privateKey.replace(/\\n/g, '\n'),
    }),
  });
}

// ── Pre-built service accessors ───────────────────────────────────────────────
// These call getAdminApp() internally so callers don't have to.

/**
 * Returns the Admin Firestore instance.
 * Use this for server-side reads/writes (rate limiting, admin operations, etc.)
 *
 * @returns {import('firebase-admin/firestore').Firestore}
 */
export function getAdminFirestore() {
  return getFirestore(getAdminApp());
}

/**
 * Returns the Admin Auth instance.
 * Use this for server-side token verification, user management, etc.
 *
 * @returns {import('firebase-admin/auth').Auth}
 */
export function getAdminAuth() {
  return getAuth(getAdminApp());
}