/**
 * notification_handler.js
 * Path: app/utils/notification_handler.js
 *
 * Handles reading, writing, and managing notifications in Firestore.
 * Notifications are written whenever logActivity is called (firebase_activity.js),
 * and also when a user successfully joins a trend (see notifyTrendOwner below).
 * They live at: /notifications/{recipientUid}/items/{notificationId}
 *
 * Each notification doc shape:
 * {
 *   id:          string,
 *   type:        'react' | 'boost' | 'comment' | 'share' | 'join',
 *   actorUid:    string,
 *   actorName:   string,
 *   actorPhoto:  string | null,
 *   postId:      string,
 *   postText:    string,          // snippet (first 80 chars) — trend caption for 'join'
 *   reactionId:  string | null,   // only for 'react' type
 *   trendId:     string | null,   // only for 'join' type
 *   createdAt:   Timestamp,
 *   read:        boolean,
 * }
 *
 * ── Required Firestore rules ─────────────────────────────────────────────────
 * match /notifications/{uid}/items/{notifId} {
 *   allow read, update: if request.auth.uid == uid;
 *   allow create: if request.auth != null;       // any logged-in user can write
 *   allow delete: if request.auth.uid == uid;
 * }
 */

import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  updateDoc,
  writeBatch,
  getDocs,
  deleteDoc,
  where,
  serverTimestamp,
  addDoc,
} from 'firebase/firestore';
import { db } from '@/app/lib/firebase';

// ── Constants ────────────────────────────────────────────────────────────────
const NOTIFICATION_LIMIT = 50;

// ── Notification type metadata ────────────────────────────────────────────────
export const NOTIFICATION_META = {
  react:   { verb: 'reacted to',   icon: '😊' },
  boost:   { verb: 'boosted',      icon: '🚀' },
  comment: { verb: 'commented on', icon: '💬' },
  share:   { verb: 'shared',       icon: '↗️'  },
  join:    { verb: 'joined',       icon: '🌱' },
};

// ── Write a notification ──────────────────────────────────────────────────────
/**
 * Called by logActivity whenever a user interacts with another user's post,
 * and by notifyTrendOwner when a user successfully joins a trend.
 * Skips self-notifications automatically.
 *
 * @param {Object} params
 * @param {string} params.recipientUid     - Post/trend author's UID (receives the notif)
 * @param {string} params.actorUid         - UID of the user who acted
 * @param {string} params.actorName        - Display name of the actor
 * @param {string|null} params.actorPhoto  - Photo URL of the actor
 * @param {'react'|'boost'|'comment'|'share'|'join'} params.type
 * @param {string} params.postId           - For 'join': the trend's postId
 * @param {string} params.postText         - Raw post/trend caption (truncated to 80 chars)
 * @param {string|null} [params.reactionId] - Only for type === 'react'
 * @param {string|null} [params.trendId]   - Only for type === 'join'
 */
export async function writeNotification({
  recipientUid,
  actorUid,
  actorName,
  actorPhoto = null,
  type,
  postId,
  postText = '',
  reactionId = null,
  trendId = null,
}) {
  // Never notify yourself
  if (!recipientUid || !actorUid || recipientUid === actorUid) return;

  try {
    const colRef = collection(db, 'notifications', recipientUid, 'items');
    await addDoc(colRef, {
      type,
      actorUid,
      actorName:  actorName  || 'Someone',
      actorPhoto: actorPhoto || null,
      postId,
      postText:   postText.slice(0, 80),
      reactionId: reactionId || null,
      trendId:    trendId    || null,
      createdAt:  serverTimestamp(),
      read:       false,
    });
  } catch (err) {
    console.error('[notification_handler] writeNotification failed:', err.message);
  }
}

// ── Notify trend owner when someone joins ────────────────────────────────────
/**
 * Call this after a user successfully joins a trend (i.e. validation passed
 * and the join has been committed to Firestore).
 *
 * Usage example (in your join-trend route/action):
 *
 *   import { notifyTrendOwner } from '@/app/utils/notification_handler';
 *
 *   // After validation passes and the story is saved:
 *   await notifyTrendOwner({
 *     trendOwnerUid:  trend.ownerUid,
 *     actorUid:       currentUser.uid,
 *     actorName:      currentUser.displayName,
 *     actorPhoto:     currentUser.photoURL,
 *     trendId:        trend.id,
 *     trendPostId:    trend.postId,
 *     trendCaption:   trend.caption,
 *   });
 *
 * @param {Object} params
 * @param {string} params.trendOwnerUid  - UID of the user who created the trend
 * @param {string} params.actorUid       - UID of the user who just joined
 * @param {string} params.actorName      - Display name of the joining user
 * @param {string|null} params.actorPhoto
 * @param {string} params.trendId        - Firestore ID of the trend document
 * @param {string} params.trendPostId    - postId associated with the trend
 * @param {string} params.trendCaption   - Trend caption / theme (used as postText snippet)
 */
export async function notifyTrendOwner({
  trendOwnerUid,
  actorUid,
  actorName,
  actorPhoto = null,
  trendId,
  trendPostId,
  trendCaption = '',
}) {
  await writeNotification({
    recipientUid: trendOwnerUid,
    actorUid,
    actorName,
    actorPhoto,
    type:    'join',
    postId:  trendPostId,
    postText: trendCaption,
    trendId,
  });
}

// ── Subscribe to notifications (real-time) ───────────────────────────────────
/**
 * Attaches a Firestore real-time listener to the user's notifications.
 * Returns an unsubscribe function — call it on component unmount.
 *
 * @param {string} uid
 * @param {(notifications: Object[], unreadCount: number) => void} onChange
 * @returns {() => void} unsubscribe
 */
export function subscribeToNotifications(uid, onChange) {
  if (!uid) return () => {};

  const q = query(
    collection(db, 'notifications', uid, 'items'),
    orderBy('createdAt', 'desc'),
    limit(NOTIFICATION_LIMIT)
  );

  return onSnapshot(
    q,
    (snap) => {
      const notifications = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const unreadCount   = notifications.filter(n => !n.read).length;
      onChange(notifications, unreadCount);
    },
    (err) => {
      console.error('[notification_handler] subscribeToNotifications error:', err.message);
    }
  );
}

// ── Mark a single notification as read ───────────────────────────────────────
/**
 * @param {string} uid
 * @param {string} notificationId
 */
export async function markNotificationRead(uid, notificationId) {
  if (!uid || !notificationId) return;
  try {
    await updateDoc(
      doc(db, 'notifications', uid, 'items', notificationId),
      { read: true }
    );
  } catch (err) {
    console.error('[notification_handler] markNotificationRead failed:', err.message);
  }
}

// ── Mark ALL unread notifications as read ────────────────────────────────────
/**
 * Batch-updates every unread notification to read: true.
 * @param {string} uid
 */
export async function markAllNotificationsRead(uid) {
  if (!uid) return;
  try {
    const q    = query(
      collection(db, 'notifications', uid, 'items'),
      where('read', '==', false)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;

    const batch = writeBatch(db);
    snap.docs.forEach(d => batch.update(d.ref, { read: true }));
    await batch.commit();
  } catch (err) {
    console.error('[notification_handler] markAllNotificationsRead failed:', err.message);
  }
}

// ── Delete a single notification ─────────────────────────────────────────────
/**
 * @param {string} uid
 * @param {string} notificationId
 */
export async function deleteNotification(uid, notificationId) {
  if (!uid || !notificationId) return;
  try {
    await deleteDoc(doc(db, 'notifications', uid, 'items', notificationId));
  } catch (err) {
    console.error('[notification_handler] deleteNotification failed:', err.message);
  }
}

// ── Format relative time ─────────────────────────────────────────────────────
/**
 * Converts a Firestore Timestamp or Date to a short relative string.
 * Mirrors the useRelativeTime hook in post_card_component.
 */
export function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const date  = timestamp?.toDate?.() ?? new Date(timestamp);
  const diff  = Math.max(0, Date.now() - date.getTime());
  const secs  = Math.floor(diff / 1000);
  const mins  = Math.floor(secs  / 60);
  const hours = Math.floor(mins  / 60);
  const days  = Math.floor(hours / 24);
  const weeks = Math.floor(days  / 7);

  if (secs  <  5) return 'Just now';
  if (secs  < 60) return `${secs}s`;
  if (mins  < 60) return `${mins}m`;
  if (hours < 24) return `${hours}h`;
  if (days  <  7) return `${days}d`;
  if (weeks <  5) return `${weeks}w`;
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

// ── Get human-readable notification label ────────────────────────────────────
/**
 * Returns a display string for the notification.
 * e.g. "Maria Santos reacted to your post"
 *      "Juan dela Cruz joined your trend"
 *
 * @param {Object} notification
 * @returns {string}
 */
export function getNotificationLabel(notification) {
  const meta = NOTIFICATION_META[notification.type] ?? { verb: 'interacted with' };
  const target = notification.type === 'join' ? 'your trend' : 'your post';
  return `${notification.actorName} ${meta.verb} ${target}`;
}