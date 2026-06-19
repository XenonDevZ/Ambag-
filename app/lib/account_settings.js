/**
 * account_settings.js
 * Ambag+ — Account lifecycle management
 * Path: app/lib/account_settings.js
 *
 * Handles destructive account operations:
 *   - deleteAccount     → wipes all user Firestore data + Firebase Auth record
 *   - deactivateAccount → (Phase 2) soft-disable without data erasure
 *
 * DELETION ORDER (avoids orphaned data / permission errors):
 *   1. Delete all posts authored by the user (+ their comments subcollections)
 *   2. Delete the user's Firestore document
 *   3. Re-authenticate the user (Firebase requires a recent login before deleteUser)
 *   4. Delete the Firebase Auth user record
 *   5. Clear the session cookie
 *
 * WHY the try/catch is split into two separate blocks:
 *   When Firestore documents are deleted in Steps 1–2, any open onSnapshot
 *   listeners on the feed page immediately fire with permission-denied (the
 *   auth token is still valid but the documents are gone). Previously, a
 *   single try/catch wrapped all five steps — so this permission-denied would
 *   be caught before Steps 3–4 ever ran, the catch block would return
 *   { ok: true }, and deleteUser() was never called. Splitting into two
 *   try/catch blocks isolates this: the first block handles Firestore errors
 *   only, and the second block handles Auth errors only. The permission-denied
 *   race from the feed listeners can no longer short-circuit deleteUser().
 *
 * WHY Auth last:
 *   Firestore security rules use request.auth.uid. Deleting the Auth record
 *   first would make steps 1–2 fail with PERMISSION_DENIED. Keeping auth
 *   alive until the very end ensures all Firestore writes succeed.
 *
 * WHY navigation is the caller's responsibility:
 *   deleteAccount() returns { ok: true } on success and the caller
 *   (user_profile_component.jsx → handleDeleteConfirm) immediately calls
 *   router.push('/landing_page'). This is faster and more deterministic than
 *   waiting for onAuthStateChanged to propagate. The landing page auth guard
 *   still works correctly because deleteUser() has already run by the time
 *   the redirect lands, so onAuthStateChanged returns null there.
 *
 * WRONG PASSWORD LOCKOUT:
 *   After 3 consecutive wrong-password attempts the user is forcibly signed
 *   out. onAuthStateChanged then delivers null and the auth guard redirects
 *   to /landing_page.
 */

import { db, auth } from '@/app/lib/firebase';
import {
  collection,
  doc,
  getDocs,
  deleteDoc,
  query,
  where,
} from 'firebase/firestore';
import {
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut,
} from 'firebase/auth';

// ─── Wrong-password attempt counter ──────────────────────────────────────────

const MAX_DELETE_ATTEMPTS = 3;
let _deleteAttempts = 0;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Deletes all documents in a Firestore subcollection.
 * Firestore does NOT cascade-delete subcollections automatically.
 *
 * @param {import('firebase/firestore').CollectionReference} colRef
 */
async function _deleteSubcollection(colRef) {
  const snap = await getDocs(colRef);
  const deletes = snap.docs.map(d => deleteDoc(d.ref));
  await Promise.all(deletes);
}

/**
 * Forcibly signs the user out and clears the session cookie.
 * Does NOT redirect — the caller or onAuthStateChanged drives navigation.
 */
async function _forceSignOut() {
  try { await signOut(auth); } catch { /* already invalid, safe to ignore */ }
  try { await fetch('/api/auth/session', { method: 'DELETE' }); } catch { /* non-fatal */ }
  _deleteAttempts = 0;
}

// ─── Delete Account ───────────────────────────────────────────────────────────

/**
 * Permanently deletes the user's account and all associated data.
 *
 * Navigation after success is the caller's responsibility:
 *   const result = await deleteAccount(uid, password);
 *   if (result.ok) router.push('/landing_page');
 *
 * @param {string} uid      - Firestore / Auth user ID
 * @param {string} password - The user's current password for re-authentication
 * @returns {Promise<{ ok: boolean, error?: string, code?: string, attemptsRemaining?: number }>}
 */
export async function deleteAccount(uid, password) {
  if (!uid)      return { ok: false, error: 'No uid provided.' };
  if (!password) return { ok: false, error: 'Password is required to delete your account.' };

  const currentUser = auth.currentUser;

  if (!currentUser || currentUser.uid !== uid) {
    return {
      ok:    false,
      error: 'Authentication mismatch. Please sign out and sign back in, then try again.',
    };
  }

  // ── BLOCK A: Firestore deletions ─────────────────────────────────────────
  // Isolated in its own try/catch so that permission-denied errors fired by
  // feed onSnapshot listeners (a known race after doc deletion) cannot
  // short-circuit the Auth deletion steps that follow.
  try {
    // Step 1: Delete user's posts + comments subcollections
    const postsQuery = query(
      collection(db, 'posts'),
      where('user.uid', '==', uid)
    );
    const postsSnap = await getDocs(postsQuery);

    await Promise.all(
      postsSnap.docs.map(async (postDoc) => {
        await _deleteSubcollection(
          collection(db, 'posts', postDoc.id, 'comments')
        );
        await deleteDoc(postDoc.ref);
      })
    );

    // Step 2: Delete the user's Firestore document
    await deleteDoc(doc(db, 'users', uid));

  } catch (firestoreErr) {
    // Only suppress the permission-denied race from onSnapshot listeners.
    // Any other Firestore error is a real failure — surface it.
    if (
      firestoreErr.code !== 'permission-denied' &&
      firestoreErr.code !== 'firestore/permission-denied'
    ) {
      console.error('[deleteAccount] Firestore deletion failed:', firestoreErr.code, firestoreErr.message);
      return { ok: false, error: 'Failed to delete account data. Please try again.' };
    }
  }

  // ── BLOCK B: Re-authentication + Auth record deletion ────────────────────
  // Separate try/catch — permission-denied from Block A can never reach here.
  try {
    // Step 3: Re-authenticate (Firebase requires a recent login before deleteUser)
    const credential = EmailAuthProvider.credential(currentUser.email, password);
    await reauthenticateWithCredential(currentUser, credential);

    // Step 4: Delete the Firebase Auth record entirely
    await deleteUser(currentUser);

    // Step 5: Clear session cookie (best-effort)
    try {
      await fetch('/api/auth/session', { method: 'DELETE' });
    } catch (cookieErr) {
      console.warn('[deleteAccount] session cookie clear failed (non-fatal):', cookieErr.message);
    }

    _deleteAttempts = 0;
    return { ok: true };

  } catch (authErr) {
    // Wrong password / invalid credential
    if (authErr.code === 'auth/wrong-password' || authErr.code === 'auth/invalid-credential') {
      _deleteAttempts += 1;
      const remaining = MAX_DELETE_ATTEMPTS - _deleteAttempts;

      if (_deleteAttempts >= MAX_DELETE_ATTEMPTS) {
        await _forceSignOut();
        return {
          ok:    false,
          error: 'Cannot process request (Invalid credentials). You have been signed out.',
          code:  'locked-out',
        };
      }

      return {
        ok:                false,
        error:             `Cannot process request (Invalid credentials). ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        code:              'wrong-password',
        attemptsRemaining: remaining,
      };
    }

    if (authErr.code === 'auth/requires-recent-login') {
      return {
        ok:    false,
        error: 'Session expired. Please sign out and sign back in, then try again.',
        code:  'requires-recent-login',
      };
    }

    if (authErr.code === 'auth/too-many-requests') {
      return {
        ok:    false,
        error: 'Too many attempts. Please wait a moment and try again.',
        code:  'too-many-requests',
      };
    }

    if (authErr.code === 'auth/network-request-failed') {
      return {
        ok:    false,
        error: 'Network error. Please check your connection and try again.',
        code:  'network-error',
      };
    }

    console.error('[deleteAccount] Auth deletion failed:', authErr.code, authErr.message);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}

// ─── Deactivate Account (Phase 2) ────────────────────────────────────────────

/**
 * Soft-disables the user's account without erasing data.
 * Sets a `deactivated: true` flag and `deactivatedAt` timestamp on the user doc.
 *
 * @param {string} uid
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
export async function deactivateAccount(uid) {
  if (!uid) return { ok: false, error: 'No uid provided.' };

  try {
    const { updateDoc, serverTimestamp } = await import('firebase/firestore');
    await updateDoc(doc(db, 'users', uid), {
      deactivated:   true,
      deactivatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    console.error('[deactivateAccount] failed:', err.message);
    return { ok: false, error: err.message };
  }
}