'use client';

/**
 * notification_component.jsx
 * Path: app/components/shared/notification_component.jsx
 *
 * CHANGES IN THIS VERSION:
 *  - Clicking a non-join notification navigates to ?tab=feed&postId=<id>
 *  - Clicking a join notification navigates to ?tab=feed&storyId=<postId>
 *    so ViewStoryModal auto-opens on the trend story the user joined.
 *    (postId on a join notification = trendPostId = the story's Firestore doc ID)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  subscribeToNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  formatRelativeTime,
  NOTIFICATION_META,
} from '@/app/utils/notification_handler';

// ── Reaction image map ────────────────────────────────────────────────────────
const REACTION_IMGS = {
  heart: '/assets/reactions/support.png',
  fire:  '/assets/reactions/inspired.png',
  clap:  '/assets/reactions/celebration.png',
  bulb:  '/assets/reactions/insightful.png',
  leaf:  '/assets/reactions/growth.png',
};

// ── Icons ─────────────────────────────────────────────────────────────────────
function BellIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

function CloseIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="18" y1="6"  x2="6"  y2="18"/>
      <line x1="6"  y1="6"  x2="18" y2="18"/>
    </svg>
  );
}

function TrashIcon({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
      <path d="M10 11v6"/><path d="M14 11v6"/>
      <path d="M9 6V4h6v2"/>
    </svg>
  );
}

// ── Notification type badge ───────────────────────────────────────────────────
function NotifTypeBadge({ type, reactionId, size = 16 }) {
  if (type === 'react' && reactionId && REACTION_IMGS[reactionId]) {
    return (
      <img src={REACTION_IMGS[reactionId]} alt={reactionId}
        width={size} height={size}
        style={{ objectFit: 'contain', display: 'block' }}
      />
    );
  }
  const map = { boost: '🚀', comment: '💬', share: '↗️', react: '😊', join: '🌱' };
  return <span style={{ fontSize: size * 0.75, lineHeight: 1 }}>{map[type] ?? '🔔'}</span>;
}

// ── Actor avatar ──────────────────────────────────────────────────────────────
function ActorAvatar({ photoURL, name, size = 38 }) {
  const initials = name
    ? name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
      background: 'rgba(77,184,154,0.12)',
      overflow: 'hidden', flexShrink: 0,
      display: 'grid', placeItems: 'center',
    }}>
      {photoURL
        ? <img src={photoURL} alt={name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}/>
        : <span style={{ fontSize: size * 0.36, fontWeight: 700,
            color: 'var(--brand-primary, #4db89a)', lineHeight: 1 }}>
            {initials}
          </span>
      }
    </div>
  );
}

// ── Single notification row ───────────────────────────────────────────────────
function NotificationRow({ notification, onRead, onDelete, onNavigate }) {
  const [hovered,  setHovered]  = useState(false);
  const [deleting, setDeleting] = useState(false);

  const meta      = NOTIFICATION_META[notification.type] ?? { verb: 'interacted with' };
  const timeLabel = formatRelativeTime(notification.createdAt);
  const isUnread  = !notification.read;
  const isJoin    = notification.type === 'join';

  // Join notifications: navigate to the story (postId = trendPostId = story doc ID).
  // All others: navigate to the post via postId.
  const hasDestination = !!notification.postId;

  const snippetRaw = notification.postText ?? '';
  const snippet    = snippetRaw
    ? `"${snippetRaw}${snippetRaw.length >= 80 ? '…' : ''}"`
    : null;

  const target = isJoin ? 'your trend' : 'your post';

  // Hint text shown on hover
  const hintLabel = isJoin ? 'View story' : 'View post';

  const handleClick = () => {
    if (isUnread) onRead(notification.id);
    if (hasDestination) onNavigate(notification);
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    setDeleting(true);
    onDelete(notification.id);
  };

  return (
    <div
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display:    'flex',
        alignItems: 'flex-start',
        gap:        '0.65rem',
        padding:    '0.75rem 1rem',
        cursor:     isUnread || hasDestination ? 'pointer' : 'default',
        background: hovered
          ? 'rgba(255,255,255,0.05)'
          : isUnread
            ? isJoin
              ? 'rgba(77,184,154,0.10)'
              : 'rgba(77,184,154,0.07)'
            : 'transparent',
        borderLeft:  isUnread
          ? '3px solid var(--brand-primary, #4db89a)'
          : '3px solid transparent',
        transition:  'background 0.15s',
        opacity:     deleting ? 0.35 : 1,
        position:    'relative',
      }}
    >
      {/* Avatar + type badge */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <ActorAvatar photoURL={notification.actorPhoto} name={notification.actorName} size={38}/>
        <div style={{
          position: 'absolute', bottom: -2, right: -4,
          width: 18, height: 18, borderRadius: '50%',
          background: 'var(--nav-bg, #1a2e23)',
          border: '1.5px solid rgba(255,255,255,0.1)',
          display: 'grid', placeItems: 'center',
        }}>
          <NotifTypeBadge type={notification.type} reactionId={notification.reactionId} size={12}/>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          margin: 0, lineHeight: 1.45,
          fontFamily: 'var(--font-body, sans-serif)',
          fontSize: '0.8rem',
          color: 'var(--text-primary, #fff)',
          fontWeight: isUnread ? 500 : 400,
        }}>
          <span style={{ fontWeight: 700 }}>{notification.actorName}</span>
          {' '}{meta.verb} {target}
        </p>

        {snippet && (
          <p style={{
            margin: '0.18rem 0 0',
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize: '0.71rem',
            color: 'var(--text-muted, rgba(255,255,255,0.45))',
            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
          }}>
            {snippet}
          </p>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.18rem' }}>
          <span style={{
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize: '0.68rem',
            color: isUnread ? 'var(--brand-primary, #4db89a)' : 'var(--text-muted, rgba(255,255,255,0.4))',
            fontWeight: isUnread ? 600 : 400,
          }}>
            {timeLabel}
          </span>

          {/* Contextual hint on hover */}
          {hovered && hasDestination && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
              fontFamily: 'var(--font-body, sans-serif)',
              fontSize: '0.63rem', fontWeight: 600,
              color: 'var(--brand-primary, #4db89a)',
              opacity: 0.85,
            }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
              {hintLabel}
            </span>
          )}
        </div>
      </div>

      {/* Right side: unread dot + delete */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: '0.35rem', flexShrink: 0, paddingTop: '2px' }}>
        {isUnread && (
          <div style={{ width: 7, height: 7, borderRadius: '50%',
            background: 'var(--brand-primary, #4db89a)' }}/>
        )}
        {hovered && (
          <button
            onClick={handleDelete}
            title="Dismiss"
            style={{
              width: 22, height: 22, borderRadius: '50%',
              background: 'transparent',
              border: '1.5px solid rgba(255,255,255,0.15)',
              display: 'grid', placeItems: 'center',
              cursor: 'pointer',
              color: 'var(--text-muted, rgba(255,255,255,0.45))',
              transition: 'background 0.12s, color 0.12s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(239,68,68,0.15)';
              e.currentTarget.style.color      = '#ef4444';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color      = 'var(--text-muted)';
            }}
          >
            <TrashIcon size={11}/>
          </button>
        )}
      </div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyState() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '3rem 1.5rem', gap: '0.75rem' }}>
      <div style={{
        width: 52, height: 52, borderRadius: '50%',
        background: 'rgba(255,255,255,0.05)',
        border: '1.5px solid rgba(255,255,255,0.1)',
        display: 'grid', placeItems: 'center',
        color: 'var(--text-muted, rgba(255,255,255,0.35))',
      }}>
        <BellIcon size={22}/>
      </div>
      <p style={{
        fontFamily: 'var(--font-body, sans-serif)', fontSize: '0.82rem',
        color: 'var(--text-muted, rgba(255,255,255,0.4))',
        textAlign: 'center', margin: 0, lineHeight: 1.6,
      }}>
        No notifications yet.<br/>
        <span style={{ fontSize: '0.73rem', opacity: 0.7 }}>
          When someone reacts, boosts, comments on your posts, or joins your trend, you'll see it here.
        </span>
      </p>
    </div>
  );
}

// ── Notification Panel (portal) ───────────────────────────────────────────────
function NotificationPanel({ notifications, uid, unreadCount, onClose, onRead, onDelete, onMarkAll, onNavigate }) {
  const [closing, setClosing] = useState(false);
  const panelRef  = useRef(null);
  const readyRef  = useRef(false);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 220);
  }, [onClose]);

  // Escape key
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [close]);

  // Outside click with 120ms guard
  useEffect(() => {
    const attachId = setTimeout(() => {
      readyRef.current = true;
      const h = (e) => {
        if (!readyRef.current) return;
        if (panelRef.current && !panelRef.current.contains(e.target)) close();
      };
      document.addEventListener('pointerdown', h);
      panelRef.current._outsideHandler = h;
    }, 120);

    return () => {
      clearTimeout(attachId);
      if (panelRef.current?._outsideHandler) {
        document.removeEventListener('pointerdown', panelRef.current._outsideHandler);
      }
    };
  }, [close]);

  // Group by recency
  const oneDayMs = 86_400_000;
  const now      = Date.now();
  const today    = notifications.filter(n => now - (n.createdAt?.toDate?.()?.getTime?.() ?? 0) <  oneDayMs);
  const earlier  = notifications.filter(n => now - (n.createdAt?.toDate?.()?.getTime?.() ?? 0) >= oneDayMs);

  const SectionLabel = ({ children }) => (
    <div style={{
      padding: '0.55rem 1rem 0.2rem',
      fontFamily: 'var(--font-body, sans-serif)',
      fontSize: '0.63rem', fontWeight: 700,
      textTransform: 'uppercase', letterSpacing: '0.08em',
      color: 'var(--text-muted, rgba(255,255,255,0.35))',
    }}>
      {children}
    </div>
  );

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        onPointerDown={close}
        style={{
          position: 'fixed', inset: 0,
          zIndex: 8999,
          background: 'rgba(0,0,0,0.3)',
          backdropFilter: 'blur(2px)',
          WebkitBackdropFilter: 'blur(2px)',
          animation: closing
            ? 'nbBdOut 0.22s ease forwards'
            : 'nbBdIn  0.18s ease forwards',
        }}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        style={{
          position:      'fixed',
          top:           '80px',
          right:         '1.25rem',
          zIndex:        9000,
          width:         '360px',
          maxWidth:      'calc(100vw - 1.5rem)',
          maxHeight:     'calc(100vh - 96px)',
          background:    'var(--nav-bg, #1a2e23)',
          border:        '1px solid rgba(64,186,124,0.22)',
          borderRadius:  '16px',
          boxShadow:     '0 24px 64px rgba(0,0,0,0.5)',
          display:       'flex',
          flexDirection: 'column',
          overflow:      'hidden',
          animation:     closing
            ? 'nbOut 0.22s cubic-bezier(0.4,0,1,1)    forwards'
            : 'nbIn  0.28s cubic-bezier(0.34,1.4,0.64,1) forwards',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center',
          padding: '0.9rem 1rem 0.75rem',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          flexShrink: 0, gap: '0.5rem',
        }}>
          <h2 style={{
            flex: 1, margin: 0,
            fontFamily: "'Batangas', var(--font-body, sans-serif)",
            fontSize: '1rem', fontWeight: 700,
            color: 'var(--text-primary, #fff)',
            letterSpacing: '0.02em',
          }}>
            Notifications
            {unreadCount > 0 && (
              <span style={{
                marginLeft: '0.45rem',
                background: 'var(--brand-primary, #4db89a)',
                color: '#fff', fontSize: '0.62rem', fontWeight: 800,
                borderRadius: '999px', padding: '0.1rem 0.38rem',
                verticalAlign: 'middle',
              }}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </h2>

          {unreadCount > 0 && (
            <button
              onClick={onMarkAll}
              style={{
                background: 'transparent',
                border: '1.5px solid rgba(77,184,154,0.3)',
                borderRadius: '999px', padding: '0.22rem 0.6rem',
                cursor: 'pointer',
                fontFamily: 'var(--font-body, sans-serif)',
                fontSize: '0.67rem', fontWeight: 600,
                color: 'var(--brand-primary, #4db89a)',
                transition: 'background 0.15s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(77,184,154,0.1)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              Mark all read
            </button>
          )}

          <button
            onClick={close}
            aria-label="Close notifications"
            style={{
              width: 28, height: 28, borderRadius: '50%',
              background: 'transparent',
              border: '1.5px solid rgba(255,255,255,0.1)',
              display: 'grid', placeItems: 'center',
              cursor: 'pointer',
              color: 'var(--text-muted, rgba(255,255,255,0.45))',
              transition: 'background 0.15s, color 0.15s',
              flexShrink: 0,
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
              e.currentTarget.style.color      = '#fff';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color      = 'var(--text-muted)';
            }}
          >
            <CloseIcon size={13}/>
          </button>
        </div>

        {/* List */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {notifications.length === 0 && <EmptyState/>}

          {today.length > 0 && (
            <>
              <SectionLabel>Today</SectionLabel>
              {today.map(n => (
                <NotificationRow
                  key={n.id}
                  notification={n}
                  onRead={onRead}
                  onDelete={onDelete}
                  onNavigate={onNavigate}
                />
              ))}
            </>
          )}

          {earlier.length > 0 && (
            <>
              <SectionLabel>Earlier</SectionLabel>
              {earlier.map(n => (
                <NotificationRow
                  key={n.id}
                  notification={n}
                  onRead={onRead}
                  onDelete={onDelete}
                  onNavigate={onNavigate}
                />
              ))}
            </>
          )}
        </div>
      </div>

      <style>{`
        @font-face {
          font-family: 'Batangas';
          src: url('/assets/fonts/Batangas Bold 700.woff2') format('woff2');
          font-weight: 700;
          font-style: normal;
          font-display: swap;
        }
        @keyframes nbIn  {
          from { opacity: 0; transform: translateY(-10px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)      scale(1);   }
        }
        @keyframes nbOut {
          from { opacity: 1; transform: translateY(0)    scale(1);    }
          to   { opacity: 0; transform: translateY(-6px) scale(0.97); }
        }
        @keyframes nbBdIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes nbBdOut { from { opacity: 1; } to { opacity: 0; } }
      `}</style>
    </>,
    document.body
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function NotificationBell({ currentUser }) {
  const router = useRouter();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount,   setUnreadCount]   = useState(0);
  const [panelOpen,     setPanelOpen]     = useState(false);
  const [mounted,       setMounted]       = useState(false);
  const uid = currentUser?.uid ?? null;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!uid) return;
    const unsub = subscribeToNotifications(uid, (notifs, count) => {
      setNotifications(notifs);
      setUnreadCount(count);
    });
    return () => unsub();
  }, [uid]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleBellPress = (e) => {
    e.stopPropagation();
    setPanelOpen(v => !v);
  };

  const handleClose = useCallback(() => setPanelOpen(false), []);

  const handleRead = useCallback(async (notifId) => {
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, read: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
    await markNotificationRead(uid, notifId);
  }, [uid]);

  const handleDelete = useCallback(async (notifId) => {
    const target = notifications.find(n => n.id === notifId);
    setNotifications(prev => prev.filter(n => n.id !== notifId));
    if (target && !target.read) setUnreadCount(prev => Math.max(0, prev - 1));
    await deleteNotification(uid, notifId);
  }, [uid, notifications]);

  const handleMarkAll = useCallback(async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
    await markAllNotificationsRead(uid);
  }, [uid]);

  // ── Navigation ────────────────────────────────────────────────────────────
  // join notifications  → ?tab=feed&storyId=<postId>
  //                       StoryComponent watches for storyId and auto-opens ViewStoryModal.
  //                       postId on a join notification = trendPostId = the story's Firestore doc ID.
  // all other types     → ?tab=feed&postId=<postId>
  const handleNavigate = useCallback((notification) => {
    setPanelOpen(false);
    if (notification.type === 'join') {
      if (notification.postId) {
        router.push(`?tab=feed&storyId=${notification.postId}`, { scroll: false });
      }
    } else if (notification.postId) {
      router.push(`?tab=feed&postId=${notification.postId}`, { scroll: false });
    }
  }, [router]);

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <>
      {/* Bell button */}
      <div style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
        <button
          aria-label="Notifications"
          aria-expanded={panelOpen}
          onPointerDown={handleBellPress}
          style={{
            background:   'var(--surface-alt)',
            border:       `1px solid ${panelOpen ? 'var(--brand-primary, #4db89a)' : 'var(--border)'}`,
            borderRadius: 'var(--radius-pill)',
            width:        40,
            height:       40,
            display:      'grid',
            placeItems:   'center',
            cursor:       'pointer',
            color:        panelOpen
              ? 'var(--brand-primary, #4db89a)'
              : 'var(--text-secondary)',
            transition:   'background 0.15s, border-color 0.15s, color 0.15s',
            position:     'relative',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--border)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; }}
        >
          <BellIcon size={18}/>
        </button>

        {/* Badge */}
        {unreadCount > 0 && (
          <div
            aria-label={`${unreadCount} unread notifications`}
            style={{
              position:       'absolute',
              top:            -5,
              right:          -5,
              minWidth:       17,
              height:         17,
              borderRadius:   '999px',
              background:     '#ef4444',
              border:         '2px solid var(--nav-bg, #1a2e23)',
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
              padding:        '0 3px',
              fontFamily:     'var(--font-body, sans-serif)',
              fontSize:       '0.58rem',
              fontWeight:     800,
              color:          '#fff',
              lineHeight:     1,
              pointerEvents:  'none',
              animation:      'nbBadgePop 0.3s cubic-bezier(0.34,1.56,0.64,1)',
            }}
          >
            {badgeLabel}
          </div>
        )}
      </div>

      {/* Panel via portal */}
      {mounted && panelOpen && (
        <NotificationPanel
          notifications={notifications}
          uid={uid}
          unreadCount={unreadCount}
          onClose={handleClose}
          onRead={handleRead}
          onDelete={handleDelete}
          onMarkAll={handleMarkAll}
          onNavigate={handleNavigate}
        />
      )}

      <style>{`
        @keyframes nbBadgePop {
          from { transform: scale(0); }
          to   { transform: scale(1); }
        }
      `}</style>
    </>
  );
}