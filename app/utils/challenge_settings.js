/**
 * challenge_settings.js
 * Path: app/utils/challenge_settings.js
 *
 * All challenge lifecycle actions:
 *   pauseChallenge        – sets status:'paused',   disables entry submissions
 *   resumeChallenge       – sets status:'active',   re-enables submissions
 *   archiveChallenge      – sets status:'archived', hides from active list (data kept)
 *   unarchiveChallenge    – sets status:'active',   restores from archived state
 *   deleteChallenge       – hard-deletes the Firestore doc + Cloudinary cover image
 *   updateChallengeDetails– partial update of editable fields (name, points, dates, etc.)
 *                           (super-admin / campus-admin only — enforced server-side
 *                            via Firestore Security Rules AND client-side guard here)
 *
 * Status lifecycle:
 *   active ──pause──▶ paused ──resume──▶ active
 *   active / paused ──archive──▶ archived ──unarchive──▶ active
 *   active / paused / archived ──delete──▶ (gone)
 *   upcoming ──edit──▶ upcoming (details updated)
 *
 * Every function returns  { success: true }  or  { error: string }.
 */

import { db }              from '@/app/lib/firebase';
import { isAdminEmail }    from '@/app/lib/firebase';
import {
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Guard: only admins may perform destructive actions.
 * Students are blocked client-side here; Firestore Security Rules enforce it
 * server-side as the actual safety net.
 *
 * @param {object} currentUser  - user object from useCurrentUser()
 * @returns {string|null}        - error string, or null if authorised
 */
function requireAdmin(currentUser) {
  if (!currentUser?.email) return 'You must be signed in.';
  if (!isAdminEmail(currentUser.email)) {
    return 'Only campus admins or super-admins can perform this action.';
  }
  return null;
}

/**
 * Shared updater — writes a partial update to challenges/{challengeId}.
 *
 * @param {string} challengeId
 * @param {object} fields
 * @returns {Promise<{ success: true } | { error: string }>}
 */
async function updateChallenge(challengeId, fields) {
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (err) {
    console.error('[challenge_settings] updateDoc failed:', err.message);
    return { error: err.message || 'Failed to update challenge.' };
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Pause a challenge.
 * Sets status → 'paused' and submissionsEnabled → false.
 * Users will see the challenge but cannot submit entries.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 */
export async function pauseChallenge(challengeId, currentUser) {
  const err = requireAdmin(currentUser);
  if (err) return { error: err };

  return updateChallenge(challengeId, {
    status:             'paused',
    submissionsEnabled: false,
    pausedAt:           serverTimestamp(),
    pausedBy:           currentUser.uid ?? currentUser.email,
  });
}

/**
 * Resume a paused challenge.
 * Sets status → 'active' and submissionsEnabled → true.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 */
export async function resumeChallenge(challengeId, currentUser) {
  const err = requireAdmin(currentUser);
  if (err) return { error: err };

  return updateChallenge(challengeId, {
    status:             'active',
    submissionsEnabled: true,
    resumedAt:          serverTimestamp(),
    resumedBy:          currentUser.uid ?? currentUser.email,
  });
}

/**
 * Archive a challenge.
 * Sets status → 'archived'. Challenge is removed from active listings
 * but all Firestore data and Cloudinary assets are preserved.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 */
export async function archiveChallenge(challengeId, currentUser) {
  const err = requireAdmin(currentUser);
  if (err) return { error: err };

  return updateChallenge(challengeId, {
    status:             'archived',
    submissionsEnabled: false,
    archivedAt:         serverTimestamp(),
    archivedBy:         currentUser.uid ?? currentUser.email,
  });
}

/**
 * Unarchive a challenge.
 * Restores status → 'active' and re-enables submissions.
 * The challenge will reappear in the campus container's active listing.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 */
export async function unarchiveChallenge(challengeId, currentUser) {
  const err = requireAdmin(currentUser);
  if (err) return { error: err };

  return updateChallenge(challengeId, {
    status:             'active',
    submissionsEnabled: true,
    unarchivedAt:       serverTimestamp(),
    unarchivedBy:       currentUser.uid ?? currentUser.email,
  });
}

/**
 * Hard-delete a challenge.
 * Removes the Firestore document entirely. Also attempts to delete the
 * Cloudinary cover image via the API route if a publicId is present.
 * Super-admin / campus-admin only — students are blocked here and by
 * Firestore Security Rules.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 * @param {string|null} coverPublicId  - Cloudinary publicId, if any
 */
export async function deleteChallenge(challengeId, currentUser, coverPublicId = null) {
  const authErr = requireAdmin(currentUser);
  if (authErr) return { error: authErr };

  try {
    // 1. Delete Cloudinary asset first (best-effort — don't block on failure)
    if (coverPublicId) {
      try {
        await fetch('/api/media/delete', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ publicId: coverPublicId }),
        });
      } catch (mediaErr) {
        // Non-fatal: log and continue with Firestore deletion
        console.warn('[challenge_settings] Cloudinary delete failed:', mediaErr.message);
      }
    }

    // 2. Delete Firestore document
    await deleteDoc(doc(db, 'challenges', challengeId));
    return { success: true };

  } catch (err) {
    console.error('[challenge_settings] deleteDoc failed:', err.message);
    return { error: err.message || 'Failed to delete challenge.' };
  }
}

/**
 * Update editable details of an upcoming challenge.
 * Allowed fields: name, type, points, startDate, endDate, description,
 * frequency, difficulty, instructions, tags, qrMode, coverImage.
 *
 * Only permitted when the challenge has not yet started (upcoming status).
 * Admins may call this regardless — the UI restricts the Edit option to
 * upcoming challenges only.
 *
 * @param {string} challengeId
 * @param {object} currentUser
 * @param {object} details        - Partial set of editable challenge fields
 * @param {string|null} oldCoverPublicId - If cover image changed, delete the old one
 */
export async function updateChallengeDetails(challengeId, currentUser, details, oldCoverPublicId = null) {
  const authErr = requireAdmin(currentUser);
  if (authErr) return { error: authErr };

  // If the cover image was replaced, clean up the old Cloudinary asset (best-effort)
  if (oldCoverPublicId && details.coverImage?.publicId && oldCoverPublicId !== details.coverImage.publicId) {
    try {
      await fetch('/api/media/delete', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ publicId: oldCoverPublicId }),
      });
    } catch (mediaErr) {
      console.warn('[challenge_settings] Old cover delete failed (non-fatal):', mediaErr.message);
    }
  }

  const allowed = [
    'name', 'type', 'points', 'startDate', 'endDate',
    'description', 'frequency', 'difficulty', 'instructions',
    'tags', 'qrMode', 'coverImage',
  ];

  const sanitised = {};
  for (const key of allowed) {
    if (key in details) sanitised[key] = details[key];
  }

  return updateChallenge(challengeId, {
    ...sanitised,
    editedAt: serverTimestamp(),
    editedBy: currentUser.uid ?? currentUser.email,
  });
}

/**
 * Convenience: returns the human-readable status label + intent colour
 * for a given challenge status string.
 *
 * @param {'active'|'paused'|'archived'|string} status
 * @returns {{ label: string, color: string }}
 */
export function getChallengeStatusMeta(status) {
  switch (status) {
    case 'active':   return { label: 'Active',   color: '#22c55e' };
    case 'paused':   return { label: 'Paused',   color: '#f59e0b' };
    case 'archived': return { label: 'Archived', color: '#6b7280' };
    default:         return { label: 'Active',   color: '#22c55e' };
  }
}