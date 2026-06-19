/**
 * acc_creation.js
 * app/lib/acc_creation.js
 *
 * Server-side helper for creating campus admin accounts.
 * Called exclusively from the API route:
 *   POST /api/admin/create-campus-admin
 *
 * What it does:
 *   1. Creates a Firebase Auth user with the provided email + password.
 *   2. Writes the admin profile document to Firestore at:
 *        campusAdmins/{uid}
 *   3. On any failure, attempts to clean up the Auth user so we don't
 *      leave orphaned Auth records with no Firestore profile.
 *
 * Dependencies:
 *   - app/lib/firebase_admin.js   (getAdminAuth, getAdminFirestore)
 *
 * Never import this file in a Client Component or page — it uses the
 * Firebase Admin SDK which is server-side only.
 */

import { getAdminAuth, getAdminFirestore } from '@/app/lib/firebase-admin';
import { FieldValue }                       from 'firebase-admin/firestore';

// ── Email format ──────────────────────────────────────────────────────────────
// Campus admins use the non-students subdomain: name@national-u.edu.ph
// This is validated here AND enforced in Firestore rules via isAdmin().
const ADMIN_EMAIL_REGEX = /^[a-zA-Z][a-zA-Z0-9._]*@national-u\.edu\.ph$/;

/**
 * Validates that the supplied email matches the campus admin format.
 * @param {string} email
 * @returns {boolean}
 */
function isValidAdminEmail(email) {
  return ADMIN_EMAIL_REGEX.test(email.trim().toLowerCase());
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Creates a campus admin account in Firebase Auth + Firestore.
 *
 * @param {object} params
 * @param {string}   params.email         - Must be @national-u.edu.ph format
 * @param {string}   params.password      - Plain-text password (≥8 chars recommended)
 * @param {string}   params.firstName
 * @param {string}   params.lastName
 * @param {string}   params.collegeDept   - e.g. 'CCIT'
 * @param {string}   params.facultyId     - Institutional faculty ID
 * @param {string[]} params.contacts      - [contact1, contact2?]
 * @param {string[]} params.emails        - [altEmail1, altEmail2?]
 * @param {string|null} params.campusId   - ID of the campus doc
 * @param {string|null} params.campusLabel- Human-readable campus name
 * @param {object|null} params.profilePicture - { url, publicId } or null
 * @param {string}   params.createdByUid  - Super-admin UID performing the action
 *
 * @returns {Promise<{ uid: string, email: string } | { error: string }>}
 */
export async function createCampusAdminAccount({
  email,
  password,
  firstName,
  lastName,
  collegeDept,
  facultyId,
  contacts  = [],
  emails    = [],
  campusId   = null,
  campusLabel = null,
  profilePicture = null,
  createdByUid,
}) {
  const normalizedEmail = email.trim().toLowerCase();

  // ── 1. Validate email format ─────────────────────────────────────────────
  if (!isValidAdminEmail(normalizedEmail)) {
    return {
      error:
        'Admin email must use the @national-u.edu.ph domain ' +
        '(e.g. juand@national-u.edu.ph).',
    };
  }

  // ── 2. Validate required fields ──────────────────────────────────────────
  if (!password?.trim())     return { error: 'Password is required.'      };
  if (!firstName?.trim())    return { error: 'First name is required.'     };
  if (!lastName?.trim())     return { error: 'Last name is required.'      };
  if (!collegeDept?.trim())  return { error: 'College department is required.' };
  if (!facultyId?.trim())    return { error: 'Faculty ID is required.'     };
  if (!contacts[0]?.trim())  return { error: 'At least one contact number is required.' };
  if (!emails[0]?.trim())    return { error: 'At least one alternative email is required.' };

  const adminAuth = getAdminAuth();
  const db        = getAdminFirestore();

  let createdUid = null;

  try {
    // ── 3. Create Firebase Auth user ───────────────────────────────────────
    const userRecord = await adminAuth.createUser({
      email:         normalizedEmail,
      password:      password.trim(),
      displayName:   `${firstName.trim()} ${lastName.trim()}`,
      emailVerified: true, // Admin accounts are pre-verified by the super-admin
    });

    createdUid = userRecord.uid;

    // ── 4. Build Firestore document ────────────────────────────────────────
    const adminDoc = {
      uid:          createdUid,
      email:        normalizedEmail,
      displayName:  `${firstName.trim()} ${lastName.trim()}`,
      firstName:    firstName.trim(),
      lastName:     lastName.trim(),
      collegeDept:  collegeDept.trim(),
      facultyId:    facultyId.trim(),
      contacts:     contacts.filter(Boolean).map(c => c.trim()),
      altEmails:    emails.filter(Boolean).map(e => e.trim()),
      campusId,
      campusLabel,
      profilePicture: profilePicture ?? null,
      role:         'campus_admin',
      createdAt:    FieldValue.serverTimestamp(),
      createdByUid: createdByUid ?? null,
    };

    // ── 5. Write to Firestore ──────────────────────────────────────────────
    await db
      .collection('campusAdmins')
      .doc(createdUid)
      .set(adminDoc);

    return { uid: createdUid, email: normalizedEmail };

  } catch (err) {
    console.error('[createCampusAdminAccount] error:', err.code, err.message);

    // ── 6. Rollback: delete the Auth user if Firestore write failed ────────
    // This prevents orphaned Auth accounts that have no Firestore profile.
    if (createdUid) {
      try {
        await adminAuth.deleteUser(createdUid);
        console.warn(
          `[createCampusAdminAccount] Rolled back Auth user ${createdUid} after Firestore failure.`
        );
      } catch (rollbackErr) {
        console.error(
          '[createCampusAdminAccount] Rollback failed — orphaned Auth UID:',
          createdUid,
          rollbackErr.message
        );
      }
    }

    return { error: mapAdminAuthError(err.code) ?? err.message ?? 'Account creation failed.' };
  }
}

// ── Error mapping ─────────────────────────────────────────────────────────────

/**
 * Maps Firebase Admin SDK error codes to user-facing messages.
 * Returns null for unrecognised codes so the caller can fall back to
 * err.message.
 *
 * @param {string} code - Firebase error code, e.g. 'auth/email-already-exists'
 * @returns {string|null}
 */
function mapAdminAuthError(code) {
  switch (code) {
    case 'auth/email-already-exists':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'The email address is not valid.';
    case 'auth/invalid-password':
      return 'Password must be at least 6 characters.';
    case 'auth/uid-already-exists':
      return 'A user with this ID already exists.';
    case 'auth/operation-not-allowed':
      return 'Email/password accounts are not enabled in this project.';
    case 'auth/project-not-found':
      return 'Firebase project configuration error. Contact support.';
    default:
      return null;
  }
}