/**
 * app/utils/challenge_submissions.js  (or app/lib/challenge_submissions.js)
 *
 * KEY FIX — logout permission-denied errors:
 *   The previous `withAuth` helper used onAuthStateChanged with a `settled`
 *   flag so it only ever acted on the *first* emission.  This meant that when
 *   a user logged out mid-session, the already-attached snapshot listeners
 *   kept running under a now-unauthenticated context and Firestore immediately
 *   returned permission-denied.
 *
 *   The replacement `withAuthListener` watches *every* auth state change:
 *     • User signs in  → attach the inner snapshot listener.
 *     • User signs out → tear down the inner listener immediately so no
 *                        further Firestore reads are attempted unauthenticated.
 *     • User signs in again → re-attach the inner listener cleanly.
 *
 *   This covers every session-lifecycle scenario without leaking listeners.
 */

import {
  collection,
  doc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  onSnapshot,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';

import { db } from '@/app/lib/firebase';

// ─────────────────────────────────────────────────────────────────────────────
// Internal auth helper — PERSISTENT (reacts to every auth state change)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Watches Firebase Auth state continuously.
 *
 * • When a user is signed in:  calls `fn(user)` and stores the returned
 *   unsubscribe function (if any) as the "inner" listener.
 * • When the user signs out:   immediately calls the inner unsubscribe so
 *   no Firestore reads are made while unauthenticated.
 * • When the user signs in again: re-calls `fn(user)` to re-attach.
 *
 * Returns a master cleanup function that stops everything.
 *
 * @param {(user: import('firebase/auth').User) => Function | void} fn
 * @param {Function} [onError]
 * @returns {Function} unsubscribe
 */
function withAuthListener(fn, onError) {
  const auth = getAuth();
  let innerUnsub = null;
  let destroyed  = false;

  const unsubAuth = onAuthStateChanged(auth, (user) => {
    if (destroyed) return;

    // Always tear down any existing inner listener first.
    if (innerUnsub) {
      innerUnsub();
      innerUnsub = null;
    }

    if (!user) {
      // Signed out — notify caller if they care, then do nothing more.
      // Do NOT call onError here for a normal logout; that would surface a
      // spurious error toast.  We simply leave the inner listener detached.
      return;
    }

    // Signed in — attach the snapshot listener.
    const result = fn(user);
    if (typeof result === 'function') {
      innerUnsub = result;
      // Guard against component unmounting between auth callback and here.
      if (destroyed) {
        innerUnsub();
        innerUnsub = null;
      }
    }
  });

  return () => {
    destroyed = true;
    unsubAuth();
    if (innerUnsub) {
      innerUnsub();
      innerUnsub = null;
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared utility
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Recursively removes any key whose value is `undefined` from a plain object.
 * Firestore's addDoc / updateDoc will throw "Unsupported field value: undefined"
 * if any key — even a nested one — is undefined.
 */
function stripUndefined(obj) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  return Object.fromEntries(
    Object.entries(obj)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [
        k,
        v !== null && typeof v === 'object' && !Array.isArray(v)
          ? stripUndefined(v)
          : v,
      ])
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Challenge CRUD
// ─────────────────────────────────────────────────────────────────────────────

export async function publishChallenge(challenge, adminUid) {
  try {
    const { id: _clientId, ...rest } = challenge;

    const safeRest = stripUndefined(rest);

    const docRef = await addDoc(collection(db, 'challenges'), {
      ...safeRest,
      publishedBy:     adminUid,
      publishedAt:     serverTimestamp(),
      publishedAtMs:   Date.now(),
      submissionCount: 0,
      scope:           safeRest.scope ?? 'all',
      coverImage:      challenge.coverImage ? { url: challenge.coverImage.url } : null,
    });
    return { id: docRef.id };
  } catch (err) {
    console.error('[publishChallenge]', err.code, err.message);
    return { error: `${err.code}: ${err.message}` };
  }
}

export async function fetchChallenges() {
  try {
    const snapshot   = await getDocs(query(collection(db, 'challenges')));
    const challenges = snapshot.docs
      .map(d => ({
        id: d.id,
        ...d.data(),
        publishedAt: d.data().publishedAt?.toMillis?.() ?? d.data().publishedAtMs ?? null,
      }))
      .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
    return { challenges };
  } catch (err) {
    console.error('[fetchChallenges]', err.code, err.message);
    return { error: 'Failed to load challenges.' };
  }
}

/**
 * Subscribes to all challenges.
 * Uses withAuthListener so the snapshot is torn down on logout and
 * re-attached on the next login — no more permission-denied on sign-out.
 *
 * @param {Function} onData   - called with { challenges: object[] }
 * @param {Function} [onError]
 * @returns {Function} unsubscribe
 */
export function subscribeToChallenges(onData, onError) {
  return withAuthListener(
    () => {
      const unsub = onSnapshot(
        query(collection(db, 'challenges')),
        (snapshot) => {
          const challenges = snapshot.docs
            .map(d => ({
              id: d.id,
              ...d.data(),
              publishedAt: d.data().publishedAt?.toMillis?.() ?? d.data().publishedAtMs ?? null,
            }))
            .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
          onData({ challenges });
        },
        (err) => {
          console.error('[subscribeToChallenges]', err.code, err.message);
          onError?.({ error: 'Failed to listen to challenges.', code: err.code });
        }
      );
      return unsub;
    },
    onError,
  );
}

export async function updateChallenge(challengeId, updates) {
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      ...stripUndefined(updates),
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (err) {
    console.error('[updateChallenge]', err.message);
    return { error: 'Failed to update challenge.' };
  }
}

export async function deleteChallenge(challengeId) {
  try {
    // 1. Delete subcollection submissions
    const submissionsSnap = await getDocs(
      collection(db, 'challenges', challengeId, 'submissions')
    );
    await Promise.all(submissionsSnap.docs.map(d => deleteDoc(d.ref)));

    // 2. Delete all top-level challengeEntries for this challenge
    const entriesSnap = await getDocs(
      query(
        collection(db, 'challengeEntries'),
        where('challengeId', '==', challengeId)
      )
    );
    await Promise.all(entriesSnap.docs.map(d => deleteDoc(d.ref)));

    // 3. Delete the challenge document itself
    await deleteDoc(doc(db, 'challenges', challengeId));
    return { success: true };
  } catch (err) {
    console.error('[deleteChallenge]', err.message);
    return { error: 'Failed to delete challenge.' };
  }
}

export async function submitEntry(challengeId, submission) {
  try {
    const subRef = await addDoc(
      collection(db, 'challenges', challengeId, 'submissions'),
      {
        ...stripUndefined(submission),
        submittedAt:   serverTimestamp(),
        submittedAtMs: Date.now(),
        status:        'pending',
      }
    );
    await updateDoc(doc(db, 'challenges', challengeId), {
      submissionCount: increment(1),
    });
    return { id: subRef.id };
  } catch (err) {
    console.error('[submitEntry]', err.message);
    return { error: 'Failed to submit entry. Please try again.' };
  }
}

export async function fetchSubmissions(challengeId) {
  try {
    const snapshot    = await getDocs(query(
      collection(db, 'challenges', challengeId, 'submissions'),
      orderBy('submittedAtMs', 'desc')
    ));
    const submissions = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data(),
      submittedAt: d.data().submittedAt?.toMillis?.() ?? d.data().submittedAtMs ?? null,
    }));
    return { submissions };
  } catch (err) {
    console.error('[fetchSubmissions]', err.message);
    return { error: 'Failed to load submissions.' };
  }
}

export async function fetchUserSubmissions(uid) {
  try {
    const { collectionGroup } = await import('firebase/firestore');
    const q = query(
      collectionGroup(db, 'submissions'),
      where('uid', '==', uid),
      orderBy('submittedAtMs', 'desc')
    );
    const snapshot    = await getDocs(q);
    const submissions = snapshot.docs.map(d => ({
      id:          d.id,
      challengeId: d.ref.parent.parent.id,
      ...d.data(),
      submittedAt: d.data().submittedAt?.toMillis?.() ?? d.data().submittedAtMs ?? null,
    }));
    return { submissions };
  } catch (err) {
    console.error('[fetchUserSubmissions]', err.message);
    return { error: 'Failed to load your submissions.' };
  }
}

export async function updateSubmissionStatus(challengeId, submissionId, status) {
  try {
    await updateDoc(
      doc(db, 'challenges', challengeId, 'submissions', submissionId),
      { status, reviewedAt: serverTimestamp() }
    );
    return { success: true };
  } catch (err) {
    console.error('[updateSubmissionStatus]', err.message);
    return { error: 'Failed to update submission status.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Top-level challengeEntries collection
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Writes an approved challenge entry to the top-level challengeEntries
 * collection and increments the challenge's submissionCount.
 */
export async function submitChallengeEntry(entry) {
  try {
    const rawUser = entry.user ?? {};

    if (!rawUser.uid) {
      console.error('[submitChallengeEntry] missing uid — aborting write');
      return { error: 'Could not identify your account. Please sign out and back in.' };
    }

    const safeUser = {
      uid:       rawUser.uid,
      firstName: typeof rawUser.firstName === 'string' && rawUser.firstName.trim()
                   ? rawUser.firstName.trim()
                   : '',
      lastName:  typeof rawUser.lastName  === 'string' && rawUser.lastName.trim()
                   ? rawUser.lastName.trim()
                   : '',
      photoURL:  typeof rawUser.photoURL  === 'string' && rawUser.photoURL
                   ? rawUser.photoURL
                   : null,
      campus:    typeof rawUser.campus    === 'string' && rawUser.campus.trim()
                   ? rawUser.campus.trim()
                   : (entry.campusId ?? ''),
    };

    const docRef = await addDoc(collection(db, 'challengeEntries'), {
      challengeId:   entry.challengeId,
      challengeName: entry.challengeName,
      campusId:      entry.campusId      ?? '',
      caption:       entry.caption       ?? '',
      mediaItems:    entry.mediaItems    ?? [],
      user:          safeUser,
      pointsAwarded: entry.pointsAwarded ?? 0,
      submittedAt:   serverTimestamp(),
      submittedAtMs: Date.now(),
      status:        'approved',
    });

    await updateDoc(doc(db, 'challenges', entry.challengeId), {
      submissionCount: increment(1),
    });

    return { id: docRef.id };
  } catch (err) {
    console.error('[submitChallengeEntry]', err.message);
    return { error: 'Failed to save your entry. Please try again.' };
  }
}

/**
 * Returns how many times a specific user has submitted a specific challenge
 * within the current Mon–Sun week window.
 */
export async function fetchWeeklySubmissionCount(challengeId, uid) {
  if (!getAuth().currentUser) {
    console.warn('[fetchWeeklySubmissionCount] No authenticated user — returning 0.');
    return 0;
  }

  try {
    const { Timestamp } = await import('firebase/firestore');

    const now    = new Date();
    const day    = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((day + 6) % 7));
    monday.setHours(0, 0, 0, 0);

    const snap = await getDocs(query(
      collection(db, 'challengeEntries'),
      where('challengeId', '==', challengeId),
      where('user.uid',    '==', uid),
      where('submittedAt', '>=', Timestamp.fromDate(monday)),
    ));

    return snap.size;
  } catch (err) {
    console.error('[fetchWeeklySubmissionCount]', err.message);
    return 0;
  }
}

/**
 * Subscribes to all challengeEntries for a given campus,
 * ordered by submittedAtMs descending.
 *
 * Uses withAuthListener so the snapshot is torn down on logout and
 * re-attached on the next login — no more permission-denied on sign-out.
 *
 * Required Firestore composite index:
 *   Collection: challengeEntries
 *   Fields:     campusId ASC, submittedAtMs DESC
 *
 * @param {string}   campusId
 * @param {Function} onData   - called with { entries: object[] }
 * @param {Function} [onError]
 * @returns {Function} unsubscribe
 */
export function subscribeToCampusEntries(campusId, onData, onError) {
  return withAuthListener(
    () => {
      const q = query(
        collection(db, 'challengeEntries'),
        where('campusId', '==', campusId),
        orderBy('submittedAtMs', 'desc'),
      );

      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const entries = snapshot.docs.map(d => ({
            id: d.id,
            ...d.data(),
            submittedAt: d.data().submittedAt?.toMillis?.() ?? d.data().submittedAtMs ?? null,
          }));
          onData({ entries });
        },
        (err) => {
          console.error('[subscribeToCampusEntries]', err.code, err.message);
          onError?.({ error: 'Failed to load student entries.', code: err.code });
        }
      );

      return unsub;
    },
    onError,
  );
}