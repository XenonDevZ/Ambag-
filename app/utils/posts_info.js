'use client';

/**
 * posts_info.js
 * Central post-state module. Provides:
 * - usePosts()               → React hook (re-renders on any post change globally)
 * - createPost()             → Write a new post with current user snapshot
 * - deletePost()             → Remove a post
 * - toggleReaction()         → Add/remove a reaction emoji and award 1 CP to actor
 * - toggleBoost()            → Boost/un-boost a post and award 3 CP to actor
 * - incrementCommentCount()  → Increment comment count and award 3 CP to actor
 *
 * POINTS INTEGRATION:
 * Each interaction function calls awardPoints() from firebase_points.js AFTER
 * the Firestore post write succeeds. Points are only awarded on the "add" action
 * (not on undo/remove), and only when the acting user is not the post author
 * (to prevent self-farming). awardPoints() is internally deduplicated within 2s
 * so double-clicks and StrictMode double-invokes are safe.
 */

import { useState, useEffect } from 'react';
import {
  collection,
  addDoc,
  doc,
  deleteDoc,
  updateDoc,
  increment,
  arrayUnion,
  arrayRemove,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '@/app/lib/firebase';
import { awardPoints } from '@/app/lib/firebase_points';

// ── Internal singleton state ─────────────────────────────────────────────────

let _posts            = [];
let _listeners        = new Set();
let _unsubscribePosts = null;
let _bootstrapped     = false;

function _notify() {
  _listeners.forEach(fn => fn([..._posts]));
}

// ── Bootstrap: Real-time Sync ────────────────────────────────────────────────

function _bootstrap() {
  if (_bootstrapped) return;
  _bootstrapped = true;

  onAuthStateChanged(auth, (user) => {
    if (_unsubscribePosts) {
      _unsubscribePosts();
      _unsubscribePosts = null;
    }

    if (!user) {
      _posts = [];
      _notify();
      return;
    }

    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));

    _unsubscribePosts = onSnapshot(
      q,
      (snap) => {
        _posts = snap.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data(),
          createdAt: docSnap.data().createdAt?.toDate() || new Date(),
        }));
        _notify();
      },
      (err) => {
        console.error('[posts_info] Firestore subscription error:', err);
      }
    );
  });
}

// ── Public API ───────────────────────────────────────────────────────────────

export function usePosts() {
  const [posts, setPosts] = useState(_posts);

  useEffect(() => {
    _bootstrap();
    setPosts([..._posts]);
    _listeners.add(setPosts);
    return () => { _listeners.delete(setPosts); };
  }, []);

  return posts;
}

export async function createPost(user, text, mediaItems = [], hashtags = []) {
  if (!user) throw new Error('User must be logged in to post');

  const newPost = {
    text,
    hashtags,
    mediaItems,
    user: {
      uid:       user.uid,
      firstName: user.firstName,
      lastName:  user.lastName,
      photoURL:  user.photoURL,
      campus:    user.campus,
      email:     user.email,
    },
    tier: user.tier ? {
      label:     user.tier.label,
      src:       user.tier.src,
      tierColor: user.tier.tierColor || '#4DB89A',
    } : null,
    reactions: {
      heart: [], fire: [], clap: [], bulb: [], leaf: [],
    },
    boostCount:     0,
    boostedBy:      [],
    boostedByUsers: [],
    commentCount:   0,
    createdAt:      serverTimestamp(),
  };

  return await addDoc(collection(db, 'posts'), newPost);
}

export async function deletePost(postId) {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (err) {
    console.error('[posts_info] Error deleting post:', err);
    throw err;
  }
}

// ── Interaction: Reactions ───────────────────────────────────────────────────

/**
 * Toggles a reaction on a post and awards 1 CP (LIKE) to the acting user.
 *
 * Points rules:
 *  - Only awarded when ADDING a reaction (not on removal).
 *  - Not awarded when the actor is the post author (no self-farming).
 *  - awardPoints() internally deduplicates within 2s, so rapid taps are safe.
 *
 * @param {string} postId        - Firestore post document ID
 * @param {string} reactionKey   - One of: 'heart' | 'fire' | 'clap' | 'bulb' | 'leaf'
 * @param {string} actorUid      - UID of the user reacting
 * @param {string} postAuthorUid - UID of the post's author
 * @returns {Promise<{ added: boolean, pointsResult?: object, error?: string }>}
 */
export async function toggleReaction(postId, reactionKey, actorUid, postAuthorUid) {
  const VALID_REACTIONS = ['heart', 'fire', 'clap', 'bulb', 'leaf'];
  if (!VALID_REACTIONS.includes(reactionKey)) {
    return { added: false, error: `Invalid reaction key: "${reactionKey}"` };
  }
  if (!postId || !actorUid) {
    return { added: false, error: 'postId and actorUid are required' };
  }

  try {
    const postRef    = doc(db, 'posts', postId);
    const fieldPath  = `reactions.${reactionKey}`;

    // Check if actor already reacted by scanning the in-memory snapshot first
    // (avoids a Firestore read on every tap)
    const cachedPost = _posts.find(p => p.id === postId);
    const alreadyReacted = cachedPost?.reactions?.[reactionKey]?.includes(actorUid) ?? false;

    if (alreadyReacted) {
      // ── Remove reaction ──────────────────────────────────────────────────
      await updateDoc(postRef, {
        [fieldPath]: arrayRemove(actorUid),
      });
      return { added: false };
    } else {
      // ── Add reaction ─────────────────────────────────────────────────────
      await updateDoc(postRef, {
        [fieldPath]: arrayUnion(actorUid),
      });

      // Award 1 CP for LIKE — skip if actor is reacting to their own post
      let pointsResult;
      if (actorUid !== postAuthorUid) {
        pointsResult = await awardPoints(actorUid, 'LIKE');
        if (!pointsResult.ok) {
          console.warn('[toggleReaction] Points award failed:', pointsResult.error);
        }
      }

      return { added: true, pointsResult };
    }
  } catch (err) {
    console.error('[posts_info] toggleReaction error:', err);
    return { added: false, error: err.message };
  }
}

// ── Interaction: Boost ───────────────────────────────────────────────────────

/**
 * Toggles a boost on a post and awards 3 CP (BOOST) to the acting user.
 *
 * Boost stores both the uid array (boostedBy) and a denormalized user snapshot
 * array (boostedByUsers) so the UI can render avatars without extra lookups.
 *
 * Points rules:
 *  - Only awarded when BOOSTING (not on un-boost).
 *  - Not awarded when the actor is the post author.
 *
 * @param {string} postId        - Firestore post document ID
 * @param {object} actorUser     - Full user object from useCurrentUser()
 * @param {string} postAuthorUid - UID of the post's author
 * @returns {Promise<{ boosted: boolean, pointsResult?: object, error?: string }>}
 */
export async function toggleBoost(postId, actorUser, postAuthorUid) {
  if (!postId || !actorUser?.uid) {
    return { boosted: false, error: 'postId and actorUser are required' };
  }

  const actorUid = actorUser.uid;

  try {
    const postRef      = doc(db, 'posts', postId);
    const cachedPost   = _posts.find(p => p.id === postId);
    const alreadyBoost = cachedPost?.boostedBy?.includes(actorUid) ?? false;

    // Minimal user snapshot to store in boostedByUsers
    const actorSnapshot = {
      uid:       actorUser.uid,
      firstName: actorUser.firstName,
      lastName:  actorUser.lastName,
      photoURL:  actorUser.photoURL ?? null,
    };

    if (alreadyBoost) {
      // ── Un-boost ─────────────────────────────────────────────────────────
      await updateDoc(postRef, {
        boostedBy:      arrayRemove(actorUid),
        boostedByUsers: arrayRemove(actorSnapshot),
        boostCount:     increment(-1),
      });
      return { boosted: false };
    } else {
      // ── Boost ─────────────────────────────────────────────────────────────
      await updateDoc(postRef, {
        boostedBy:      arrayUnion(actorUid),
        boostedByUsers: arrayUnion(actorSnapshot),
        boostCount:     increment(1),
      });

      let pointsResult;
      if (actorUid !== postAuthorUid) {
        pointsResult = await awardPoints(actorUid, 'BOOST');
        if (!pointsResult.ok) {
          console.warn('[toggleBoost] Points award failed:', pointsResult.error);
        }
      }

      return { boosted: true, pointsResult };
    }
  } catch (err) {
    console.error('[posts_info] toggleBoost error:', err);
    return { boosted: false, error: err.message };
  }
}

// ── Interaction: Comments ────────────────────────────────────────────────────

/**
 * Increments the commentCount on a post and awards 3 CP (COMMENT) to the actor.
 *
 * Call this AFTER successfully writing the comment document to its own
 * subcollection (or wherever your app stores comments). This function only
 * handles the counter on the parent post and the point award.
 *
 * Points rules:
 *  - Always awarded on comment (comments cannot be "un-commented").
 *  - Not awarded when the actor is the post author.
 *
 * @param {string} postId        - Firestore post document ID
 * @param {string} actorUid      - UID of the user commenting
 * @param {string} postAuthorUid - UID of the post's author
 * @returns {Promise<{ ok: boolean, pointsResult?: object, error?: string }>}
 */
export async function incrementCommentCount(postId, actorUid, postAuthorUid) {
  if (!postId || !actorUid) {
    return { ok: false, error: 'postId and actorUid are required' };
  }

  try {
    const postRef = doc(db, 'posts', postId);

    await updateDoc(postRef, {
      commentCount: increment(1),
    });

    let pointsResult;
    if (actorUid !== postAuthorUid) {
      pointsResult = await awardPoints(actorUid, 'COMMENT');
      if (!pointsResult.ok) {
        console.warn('[incrementCommentCount] Points award failed:', pointsResult.error);
      }
    }

    return { ok: true, pointsResult };
  } catch (err) {
    console.error('[posts_info] incrementCommentCount error:', err);
    return { ok: false, error: err.message };
  }
}