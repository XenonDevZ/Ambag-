'use strict';

/**
 * firebase_activity.js
 * Path: app/lib/firebase_activity.js
 *
 * Logs a user-generated engagement event to:
 *   users/{actorUid}/activity/{autoId}
 *
 * Each document has the shape:
 * {
 *   type:           'react' | 'boost' | 'comment' | 'share',
 *   reactionImg:    '/assets/reactions/support.png' | ... | null,
 *   reactionId:     'heart' | 'fire' | 'clap' | 'bulb' | 'leaf' | null,
 *   postId:         string,
 *   postAuthorName: string,
 *   postSnippet:    string,   // first 60 chars of post.text
 *   createdAt:      Timestamp,
 * }
 *
 * Also writes a notification to the post author's notification subcollection:
 *   notifications/{postAuthorUid}/items/{autoId}
 *
 * A TTL cap keeps the subcollection lean:
 *   - We store at most MAX_ACTIVITY entries per user.
 *   - After addDoc succeeds we query for the oldest docs beyond that cap
 *     and delete them in a single batch.
 *
 * Self-interactions (actor === postAuthor) are silently skipped.
 */

import { db }          from '@/app/lib/firebase';
import {
  collection, addDoc, query, orderBy,
  limit, getDocs, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { writeNotification } from '@/app/utils/notification_handler';

const MAX_ACTIVITY = 50;

// ── Reaction image paths — mirrors REACTIONS array in post_card_component ────
const REACTION_IMG = {
  heart: '/assets/reactions/support.png',
  fire:  '/assets/reactions/inspired.png',
  clap:  '/assets/reactions/celebration.png',
  bulb:  '/assets/reactions/insightful.png',
  leaf:  '/assets/reactions/growth.png',
};

/**
 * logActivity — fire-and-forget; never throws to the caller.
 *
 * @param {object} params
 * @param {string}      params.actorUid        — UID of the person who acted
 * @param {string}      params.postAuthorUid   — UID of the post owner
 * @param {'react'|'boost'|'comment'|'share'} params.type
 * @param {string|null} [params.reactionId]    — 'heart' | 'fire' | 'clap' | 'bulb' | 'leaf'
 * @param {string}      params.postId
 * @param {string}      [params.postAuthorName]
 * @param {string}      [params.postText]      — raw post text; truncated to 60 chars
 * @param {string|null} [params.actorName]     — display name of the actor (for notifications)
 * @param {string|null} [params.actorPhoto]    — photo URL of the actor (for notifications)
 */
export async function logActivity({
  actorUid,
  postAuthorUid,
  type,
  reactionId     = null,
  postId,
  postAuthorName = '',
  postText       = '',
  actorName      = '',
  actorPhoto     = null,
}) {
  // Guard: never log self-interactions
  if (!actorUid || actorUid === postAuthorUid) return;

  try {
    const colRef = collection(db, 'users', actorUid, 'activity');

    // ── 1. Write activity log entry ──────────────────────────────────────────
    await addDoc(colRef, {
      type,
      reactionId:     reactionId ?? null,
      reactionImg:    reactionId ? (REACTION_IMG[reactionId] ?? null) : null,
      postId,
      postAuthorName: postAuthorName.trim() || 'someone',
      postSnippet:    postText.trim().slice(0, 60) || '(no text)',
      createdAt:      serverTimestamp(),
    });

    // ── 2. Write notification to post author ─────────────────────────────────
    // Fire-and-forget — notification failure must never block activity logging.
    writeNotification({
      recipientUid: postAuthorUid,
      actorUid,
      actorName:    actorName.trim() || 'Someone',
      actorPhoto:   actorPhoto ?? null,
      type,
      postId,
      postText,
      reactionId:   reactionId ?? null,
    }).catch(err => console.warn('[logActivity] writeNotification failed:', err.message));

    // ── 3. Prune oldest docs beyond the cap ──────────────────────────────────
    const pruneQ = query(colRef, orderBy('createdAt', 'asc'), limit(MAX_ACTIVITY + 10));
    const snap   = await getDocs(pruneQ);

    if (snap.size > MAX_ACTIVITY) {
      const toDelete = snap.docs.slice(0, snap.size - MAX_ACTIVITY);
      await Promise.all(toDelete.map(d => deleteDoc(d.ref)));
    }
  } catch (err) {
    // Activity logging must never crash the UI; swallow silently.
    console.warn('[logActivity] failed:', err.message);
  }
}