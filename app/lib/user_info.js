'use client';

/**
 * user_info.js
 *
 * Central user-state module. Provides:
 *   - useCurrentUser()     → React hook (re-renders on change)
 *   - getCurrentUser()     → synchronous snapshot (for non-React code)
 *   - refreshCurrentUser() → force a Firestore re-fetch
 *
 * Data shape stored / returned:
 * {
 *   uid            : string,
 *   email          : string,
 *   firstName      : string,
 *   lastName       : string,
 *   campus         : string,
 *   role           : string,          // 'student' | 'faculty' | 'staff' | 'org_officer'
 *   sdgInterests   : number[],        // e.g. [4, 13, 15]
 *   timeCommitment : string,
 *   photoURL       : string|null,     // Cloudinary secure_url, null until uploaded
 *   photoPublicId  : string|null,     // Cloudinary public_id — needed for deletion/replace
 *   points         : number,          // default 0
 *   streaks        : number,          // default 0
 *   createdAt      : Timestamp | null,
 *   shownBadgeIds  : string[],        // badge/tier ids already shown — never show again
 *
 *   // ── Derived from pointing_system — NOT stored in Firestore ──────────────
 *   tierIndex      : number,          // 0 = Rising Star … 4 = Catalyst
 *   tier           : StatusTier,      // Full tier object (id, label, src, unlocks, …)
 *   nextTier       : StatusTier|null, // Next tier, or null at max level
 *   tierProgress   : number,          // 0–100 — progress % towards next tier
 *   pointsToNext   : number,          // Points remaining to reach next tier (0 at max)
 * }
 *
 * While auth is resolving → undefined
 * Confirmed not signed in → null
 * Signed in + data loaded → object
 */

import { useState, useEffect } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import {
  getCurrentTierIndex,
  getCurrentTier,
  getNextTier,
  getTierProgressPercent,
  getPointsToNextTier,
} from '@/app/utils/pointing_system';

// ── Internal singleton state ─────────────────────────────────────────────────

let _currentUser          = undefined;
let _listeners            = new Set();
let _unsubscribeFirestore = null;
let _unsubscribeAuth      = null;

function _notify() {
  _listeners.forEach(fn => fn(_currentUser));
}

function _setUser(userData) {
  _currentUser = userData;
  _notify();
}

function _teardownFirestore() {
  if (_unsubscribeFirestore) {
    _unsubscribeFirestore();
    _unsubscribeFirestore = null;
  }
}

// ── Shape builder ────────────────────────────────────────────────────────────

function _buildUser(firebaseUser, data) {
  const points = data.points ?? 0;

  return {
    // ── Raw Firestore fields ────────────────────────────────────────────────
    uid:            firebaseUser.uid,
    email:          data.email          ?? firebaseUser.email ?? '',
    firstName:      data.firstName      ?? '',
    lastName:       data.lastName       ?? '',
    campus:         data.campus         ?? '',
    role:           data.role           ?? '',
    sdgInterests:   data.sdgInterests   ?? [],
    timeCommitment: data.timeCommitment ?? '',
    photoURL:       data.photoURL       ?? null,
    photoPublicId:  data.photoPublicId  ?? null,
    points,
    streaks:        data.streaks        ?? 0,
    createdAt:      data.createdAt      ?? null,
    // Badge IDs that have already been shown to this user — persisted in
    // Firestore so they are never shown again across sessions or devices.
    shownBadgeIds:  Array.isArray(data.shownBadgeIds) ? data.shownBadgeIds : [],

    // ── Tier fields — derived from pointing_system (single source of truth) ─
    tierIndex:    getCurrentTierIndex(points),
    tier:         getCurrentTier(points),
    nextTier:     getNextTier(points),
    tierProgress: getTierProgressPercent(points),
    pointsToNext: getPointsToNextTier(points),
  };
}

// ── Bootstrap ────────────────────────────────────────────────────────────────

function _bootstrap() {
  if (_unsubscribeAuth) return;

  _unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
    _teardownFirestore();

    if (!firebaseUser) {
      _setUser(null);
      return;
    }

    const userRef = doc(db, 'users', firebaseUser.uid);

    _unsubscribeFirestore = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) {
          _setUser(undefined);
          return;
        }
        _setUser(_buildUser(firebaseUser, snap.data()));
      },
      (err) => {
        console.error('[user_info] Firestore snapshot error:', err);
      }
    );
  });
}

if (typeof window !== 'undefined') {
  _bootstrap();
}

// ── Public API ───────────────────────────────────────────────────────────────

export function getCurrentUser() {
  return _currentUser;
}

export async function refreshCurrentUser() {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser) return null;

  try {
    const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (!snap.exists()) return null;

    const updated = _buildUser(firebaseUser, snap.data());
    _setUser(updated);
    return updated;
  } catch (err) {
    console.error('[user_info] refreshCurrentUser error:', err);
    return null;
  }
}

/**
 * React hook — subscribe to user state.
 * Re-renders whenever Firestore or auth changes, including after a photoURL update.
 *
 * @returns {object|undefined|null}
 *   undefined  → auth still resolving
 *   null       → signed out
 *   object     → user data including photoURL, tier fields, shownBadgeIds, etc.
 */
export function useCurrentUser() {
  const [user, setUser] = useState(_currentUser);

  useEffect(() => {
    setUser(_currentUser);
    _listeners.add(setUser);
    return () => { _listeners.delete(setUser); };
  }, []);

  return user;
}