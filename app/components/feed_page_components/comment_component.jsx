'use client';

/**
 * comment_component.jsx
 * Path: app/components/feed_page_components/comment_component.jsx
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import UserAvatar from '@/app/components/shared/user_avatar';
import { moderateComment } from '@/app/utils/comment_moderation';
import { db, auth } from '@/app/lib/firebase';
import {
  collection, addDoc, deleteDoc, updateDoc,
  doc, getDocs, onSnapshot, query, orderBy, where,
  serverTimestamp, arrayUnion, arrayRemove, increment,
} from 'firebase/firestore';
import { deleteUser, signOut } from 'firebase/auth';

// ── Module-level offense counter ──────────────────────────────────────────────
let _offenseCount = 0;

const INLINE_OFFENSE_LIMIT  = 2;
const MODAL_OFFENSE_LIMIT   = 5;
const MODAL_COUNTDOWN_START = 3;

const STRIKE_LABELS = {
  3: 'FIRST WARNING',
  4: 'SECOND WARNING',
  5: 'FINAL WARNING',
};

const COMMUNITY_VIOLATION_MSG =
  'Your comment violates our community guidelines! Please promote a healthy relationship with others at all times.';

// ── Reactions — image-based ───────────────────────────────────────────────────
const REACTIONS = [
  { id: 'heart', img: '/assets/reactions/support.png',     label: 'Support'     },
  { id: 'fire',  img: '/assets/reactions/inspired.png',    label: 'Inspired'    },
  { id: 'clap',  img: '/assets/reactions/celebration.png', label: 'Celebration' },
  { id: 'bulb',  img: '/assets/reactions/insightful.png',  label: 'Insightful'  },
  { id: 'leaf',  img: '/assets/reactions/growth.png',      label: 'Growth'      },
];

// ── Force-delete helper ───────────────────────────────────────────────────────
async function _forceDeleteAccount(uid) {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  try {
    const postsSnap = await getDocs(
      query(collection(db, 'posts'), where('user.uid', '==', uid))
    );
    await Promise.all(
      postsSnap.docs.map(async (postDoc) => {
        const commentsSnap = await getDocs(
          collection(db, 'posts', postDoc.id, 'comments')
        );
        await Promise.all(commentsSnap.docs.map(c => deleteDoc(c.ref)));
        await deleteDoc(postDoc.ref);
      })
    );
  } catch (err) {
    if (err.code !== 'permission-denied' && err.code !== 'firestore/permission-denied') {
      console.error('[forceDelete] posts cleanup error:', err.code, err.message);
    }
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    if (err.code !== 'permission-denied' && err.code !== 'firestore/permission-denied') {
      console.error('[forceDelete] user doc error:', err.code, err.message);
    }
  }

  try {
    await deleteUser(currentUser);
  } catch (err) {
    console.error('[forceDelete] deleteUser error:', err.code, err.message);
    try { await signOut(auth); } catch { /* already invalid */ }
  }

  try { await fetch('/api/auth/session', { method: 'DELETE' }); } catch { /* non-fatal */ }
}

// ── Warning Modal ─────────────────────────────────────────────────────────────
function WarningModal({ offense, uid, onCountdownDone }) {
  const strikeLabel = STRIKE_LABELS[offense] ?? 'WARNING';
  const isFinal     = offense >= MODAL_OFFENSE_LIMIT;
  const [seconds, setSeconds] = useState(MODAL_COUNTDOWN_START);

  useEffect(() => {
    if (seconds <= 0) { onCountdownDone(); return; }
    const id = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds, onCountdownDone]);

  const radius        = 28;
  const circumference = 2 * Math.PI * radius;
  const dashOffset    = circumference * (1 - seconds / MODAL_COUNTDOWN_START);
  const ringColor     = isFinal ? '#ef4444' : seconds <= 1 ? '#f97316' : '#f59e0b';

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)',
      animation: 'modalFadeIn 0.2s ease',
    }}>
      <div style={{
        background: 'var(--card-bg)',
        border: `2px solid ${isFinal ? '#ef4444' : '#f59e0b'}`,
        borderRadius: 'var(--radius-lg, 16px)',
        padding: '2rem 2.2rem 1.8rem',
        maxWidth: 380, width: '90vw',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
        boxShadow: `0 0 40px ${isFinal ? 'rgba(239,68,68,0.35)' : 'rgba(245,158,11,0.3)'}`,
        animation: 'modalSlideUp 0.22s cubic-bezier(.34,1.56,.64,1)',
      }}>
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 800,
          letterSpacing: '0.12em',
          color: isFinal ? '#ef4444' : '#f59e0b',
          background: isFinal ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
          border: `1px solid ${isFinal ? 'rgba(239,68,68,0.3)' : 'rgba(245,158,11,0.3)'}`,
          borderRadius: '999px', padding: '0.25rem 0.75rem',
        }}>
          {strikeLabel} — OFFENSE {offense} OF {MODAL_OFFENSE_LIMIT}
        </div>

        <div style={{
          width: 52, height: 52,
          background: isFinal ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
          borderRadius: '50%', display: 'grid', placeItems: 'center',
        }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none"
            stroke={isFinal ? '#ef4444' : '#f59e0b'}
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <circle cx="12" cy="16" r="0.6" fill={isFinal ? '#ef4444' : '#f59e0b'}/>
          </svg>
        </div>

        <div style={{ textAlign: 'center' }}>
          <p style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)', margin: '0 0 0.35rem' }}>
            {isFinal ? 'Account Deletion Imminent' : 'Community Guideline Violation'}
          </p>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
            {isFinal
              ? 'You have reached the maximum number of violations. Your account and all associated content will be permanently deleted.'
              : 'Your comment contained inappropriate language. Continued violations will result in permanent account removal.'
            }
          </p>
        </div>

        <div style={{ position: 'relative', width: 72, height: 72, display: 'grid', placeItems: 'center' }}>
          <svg width="72" height="72" style={{ position: 'absolute', top: 0, left: 0, transform: 'rotate(-90deg)' }}>
            <circle cx="36" cy="36" r={radius} fill="none" stroke="var(--card-border)" strokeWidth="4"/>
            <circle
              cx="36" cy="36" r={radius} fill="none"
              stroke={ringColor} strokeWidth="4"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
              style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.3s' }}
            />
          </svg>
          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.6rem', color: ringColor, lineHeight: 1, zIndex: 1, transition: 'color 0.3s' }}>
            {seconds}
          </span>
        </div>

        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>
          {isFinal
            ? 'This action cannot be undone.'
            : `${MODAL_OFFENSE_LIMIT - offense} more violation${MODAL_OFFENSE_LIMIT - offense === 1 ? '' : 's'} will result in permanent account deletion.`
          }
        </p>
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function getUid(user) { return user?.uid ?? user?.email ?? null; }

function displayName(user) {
  if (!user) return 'Anonymous';
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email || 'Anonymous';
}

function relativeTime(dateInput) {
  if (!dateInput) return '';
  const d    = dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
  const diff = Math.max(0, Date.now() - d.getTime());
  const s    = Math.floor(diff / 1000);
  const m    = Math.floor(s / 60);
  const h    = Math.floor(m / 60);
  const day  = Math.floor(h / 24);
  if (s  <  5) return 'Just now';
  if (s  < 60) return `${s}s`;
  if (m  < 60) return `${m}m`;
  if (h  < 24) return `${h}h`;
  if (day < 7) return `${day}d`;
  return d.toLocaleDateString();
}

// ── Reactor Tooltip — shared by comments & replies ────────────────────────────
// Mirrors the ReactionSummaryTooltip from post_card_component exactly.
function ReactorTooltip({ reactorUsers, meUid, onMouseEnter, onMouseLeave }) {
  if (!reactorUsers?.length) return null;

  const MAX_VISIBLE = 6;
  const overflow    = reactorUsers.length - MAX_VISIBLE;

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position:     'absolute',
        bottom:       'calc(100% + 4px)',
        left:         0,
        zIndex:       300,
        background:   'var(--card-bg, #fff)',
        border:       '1.5px solid var(--card-border, #e5e7eb)',
        borderRadius: '14px',
        boxShadow:    '0 10px 30px rgba(0,0,0,0.18)',
        padding:      '0.7rem 0.9rem',
        minWidth:     220,
        maxWidth:     270,
        animation:    'reactorTipIn 0.16s ease-out forwards',
        pointerEvents: 'auto',
      }}
    >
      {/* invisible bridge so cursor doesn't lose hover crossing the gap */}
      <div style={{ position: 'absolute', bottom: -8, left: 0, right: 0, height: 8 }} />

      <div style={{
        fontFamily:    'var(--font-body)',
        fontSize:      '0.67rem',
        fontWeight:    700,
        color:         'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        marginBottom:  '0.45rem',
      }}>
        Reactions
      </div>

      <div style={{
        maxHeight:      '200px',
        overflowY:      overflow > 0 ? 'auto' : 'visible',
        overflowX:      'hidden',
        display:        'flex',
        flexDirection:  'column',
        gap:            '0.3rem',
        scrollbarWidth: 'thin',
        scrollbarColor: 'var(--card-border) transparent',
      }}>
        {reactorUsers.map((reactor, i) => {
          const isMe     = reactor.uid === meUid;
          const fullName = `${reactor.firstName ?? ''} ${reactor.lastName ?? ''}`.trim();
          const initials = `${reactor.firstName?.[0] ?? ''}${reactor.lastName?.[0] ?? ''}`.toUpperCase() || '?';
          const name     = isMe ? 'You' : (fullName || 'Someone');
          const rxDef    = REACTIONS.find(r => r.id === reactor.reactionId);

          return (
            <div key={`${reactor.uid ?? 'u'}-${i}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
              <div style={{
                width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                border: `1.5px solid ${isMe ? 'var(--brand-primary)' : 'var(--card-border)'}`,
                background: 'rgba(77,184,154,0.12)', overflow: 'hidden',
                display: 'grid', placeItems: 'center',
              }}>
                {reactor.photoURL
                  ? <img src={reactor.photoURL} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}/>
                  : <span style={{ fontSize: '0.55rem', fontWeight: 700, color: 'var(--brand-primary)', lineHeight: 1 }}>{initials}</span>
                }
              </div>
              <span style={{
                flex: 1, fontFamily: 'var(--font-body)', fontSize: '0.78rem',
                fontWeight:   isMe ? 700 : 500,
                color:        isMe ? 'var(--brand-primary)' : 'var(--text-primary)',
                whiteSpace:   'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>{name}</span>
              {rxDef && (
                <img src={rxDef.img} alt={rxDef.label} width={16} height={16}
                  style={{ objectFit: 'contain', flexShrink: 0 }}/>
              )}
            </div>
          );
        })}
      </div>

      {overflow > 0 && (
        <div style={{
          fontFamily:  'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)',
          marginTop:   '0.4rem', paddingTop: '0.35rem',
          borderTop:   '1px solid var(--card-border)',
        }}>
          +{overflow} more · scroll to see all
        </div>
      )}
    </div>
  );
}

// ── Inline Reaction Picker — image-based ──────────────────────────────────────
function InlineReactionPicker({ reactions = {}, reactorUsers = [], currentUser, onReact }) {
  const [open, setOpen] = useState(false);
  const [showTip, setShowTip] = useState(false);

  const timerRef    = useRef(null);
  const tipTimer    = useRef(null);
  const pickerRef   = useRef(null);
  const overBtn     = useRef(false);
  const overTooltip = useRef(false);

  const uid          = getUid(currentUser);
  const meUid        = currentUser?.uid ?? null;
  const myReactionId = uid ? REACTIONS.find(r => (reactions[r.id] ?? []).includes(uid))?.id ?? null : null;
  const totalCount   = REACTIONS.reduce((acc, r) => acc + (reactions[r.id]?.length ?? 0), 0);
  const dominant     = myReactionId ? REACTIONS.find(r => r.id === myReactionId) : null;

  // close picker on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => () => {
    clearTimeout(timerRef.current);
    clearTimeout(tipTimer.current);
  }, []);

  function scheduleHideTip() {
    clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => {
      if (!overBtn.current && !overTooltip.current) setShowTip(false);
    }, 100);
  }

  const hasReactors = reactorUsers.length > 0;

  return (
    <div ref={pickerRef} style={{ position: 'relative', display: 'inline-flex' }}>
      {/* React button */}
      <button
        onMouseEnter={() => {
          clearTimeout(timerRef.current);
          setOpen(true);
          // also show reactor tooltip if there are reactors
          if (hasReactors) {
            overBtn.current = true;
            clearTimeout(tipTimer.current);
            tipTimer.current = setTimeout(() => setShowTip(true), 160);
          }
        }}
        onMouseLeave={() => {
          timerRef.current = setTimeout(() => setOpen(false), 280);
          overBtn.current = false;
          scheduleHideTip();
        }}
        onClick={() => myReactionId ? onReact(myReactionId) : setOpen(p => !p)}
        title="React"
        style={{
          background:  myReactionId ? 'rgba(77,184,154,0.12)' : 'transparent',
          border:      'none', borderRadius: '999px', padding: '0.18rem 0.45rem',
          display:     'flex', alignItems: 'center', gap: '0.25rem',
          fontFamily:  'var(--font-body)', fontSize: '0.72rem', fontWeight: 600,
          color:       myReactionId ? 'var(--brand-primary)' : 'var(--text-muted)',
          cursor:      'pointer', transition: 'all 0.13s',
        }}
      >
        {dominant ? (
          <img src={dominant.img} alt={dominant.label} width={16} height={16}
            style={{ objectFit: 'contain', display: 'block' }}/>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <path d="M8 13s1.5 2 4 2 4-2 4-2"/>
            <line x1="9"  y1="9"  x2="9.01"  y2="9"/>
            <line x1="15" y1="9"  x2="15.01" y2="9"/>
          </svg>
        )}
        {totalCount > 0 && <span>{totalCount}</span>}
      </button>

      {/* Reaction picker flyout */}
      {open && (
        <div
          onMouseEnter={() => { clearTimeout(timerRef.current); }}
          onMouseLeave={() => { timerRef.current = setTimeout(() => setOpen(false), 280); }}
          style={{
            position:  'absolute', bottom: 'calc(100% + 6px)', left: 0,
            display:   'flex', gap: '2px', alignItems: 'center',
            background:   'var(--card-bg)',
            border:       '1.5px solid var(--card-border)',
            borderRadius: '999px',
            padding:      '6px 9px',
            boxShadow:    '0 6px 20px rgba(0,0,0,0.18)',
            zIndex:       300,
            animation:    'reactionPopIn 0.17s cubic-bezier(.34,1.56,.64,1)',
            whiteSpace:   'nowrap',
          }}
        >
          {REACTIONS.map(r => {
            const isActive = (reactions[r.id] ?? []).includes(uid);
            return (
              <button
                key={r.id}
                title={r.label}
                onClick={() => { onReact(r.id); setOpen(false); }}
                style={{
                  background:   isActive ? 'rgba(77,184,154,0.15)' : 'transparent',
                  border:       `1.5px solid ${isActive ? 'var(--brand-primary)' : 'transparent'}`,
                  borderRadius: '50%',
                  width: 54, height: 54,
                  display:    'grid', placeItems: 'center',
                  cursor:     'pointer', flexShrink: 0,
                  transform:  isActive ? 'scale(1.15)' : 'scale(1)',
                  transition: 'transform 0.1s, background 0.1s, border-color 0.1s',
                  padding: 0,
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.3)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = isActive ? 'scale(1.15)' : 'scale(1)'; }}
              >
                <img src={r.img} alt={r.label} width={33} height={33}
                  style={{ objectFit: 'contain', display: 'block', pointerEvents: 'none' }}/>
              </button>
            );
          })}
        </div>
      )}

      {/* Reactor tooltip — who reacted */}
      {showTip && hasReactors && (
        <ReactorTooltip
          reactorUsers={reactorUsers}
          meUid={meUid}
          onMouseEnter={() => {
            overTooltip.current = true;
            clearTimeout(tipTimer.current);
          }}
          onMouseLeave={() => {
            overTooltip.current = false;
            scheduleHideTip();
          }}
        />
      )}
    </div>
  );
}

// ── Reaction Row — image-based ─────────────────────────────────────────────────
// Now passes reactorUsers into the hover tooltip.
function ReactionRow({ reactions = {}, reactorUsers = [], meUid }) {
  const [showTip,   setShowTip]   = useState(false);
  const overRow     = useRef(false);
  const overTooltip = useRef(false);
  const hideTimer   = useRef(null);

  function scheduleHide() {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!overRow.current && !overTooltip.current) setShowTip(false);
    }, 100);
  }

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const active = REACTIONS.filter(r => (reactions[r.id] ?? []).length > 0);
  if (active.length === 0) return null;

  return (
    <div
      style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.3rem', position: 'relative' }}
      onMouseEnter={() => {
        overRow.current = true;
        clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => setShowTip(true), 120);
      }}
      onMouseLeave={() => {
        overRow.current = false;
        scheduleHide();
      }}
    >
      {active.map(r => (
        <span
          key={r.id}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.22rem',
            background:   'var(--surface-alt)',
            border:       '1px solid var(--card-border)',
            borderRadius: '999px',
            padding:      '0.1rem 0.45rem',
            fontFamily:   'var(--font-body)', fontSize: '0.7rem',
            color:        'var(--text-muted)', fontWeight: 600,
            cursor: 'default',
          }}
        >
          <img src={r.img} alt={r.label} width={14} height={14}
            style={{ objectFit: 'contain', display: 'block', flexShrink: 0 }}/>
          {(reactions[r.id] ?? []).length}
        </span>
      ))}

      {/* Reactor tooltip */}
      {showTip && reactorUsers.length > 0 && (
        <ReactorTooltip
          reactorUsers={reactorUsers}
          meUid={meUid}
          onMouseEnter={() => {
            overTooltip.current = true;
            clearTimeout(hideTimer.current);
          }}
          onMouseLeave={() => {
            overTooltip.current = false;
            scheduleHide();
          }}
        />
      )}
    </div>
  );
}

// ── Comment Input ─────────────────────────────────────────────────────────────
function CommentInput({ currentUser, placeholder = 'Write a comment…', onSubmit, autoFocus = false, compact = false }) {
  const [text,           setText]           = useState('');
  const [loading,        setLoading]        = useState(false);
  const [violationError, setViolationError] = useState('');
  const [modalOffense,   setModalOffense]   = useState(null);
  const textareaRef                         = useRef(null);
  const uid                                 = getUid(currentUser);

  useEffect(() => { if (autoFocus) setTimeout(() => textareaRef.current?.focus(), 80); }, [autoFocus]);

  const handleChange = (e) => {
    setText(e.target.value);
    if (violationError) setViolationError('');
  };

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setViolationError('');

    try {
      const { safeContent, reason } = await moderateComment(trimmed);

      if (!safeContent) {
        _offenseCount += 1;
        if (_offenseCount <= INLINE_OFFENSE_LIMIT) {
          setViolationError(reason || COMMUNITY_VIOLATION_MSG);
        } else {
          setModalOffense(_offenseCount);
        }
        return;
      }

      await onSubmit(trimmed);
      setText('');
      setViolationError('');
    } catch (err) {
      console.error('[CommentInput] submit error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
    if (e.key === 'Escape') { setText(''); setViolationError(''); textareaRef.current?.blur(); }
  };

  const handleModalCountdownDone = useCallback(async () => {
    setModalOffense(null);
    if (_offenseCount >= MODAL_OFFENSE_LIMIT && uid) {
      await _forceDeleteAccount(uid);
    }
  }, [uid]);

  if (!currentUser) {
    return (
      <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, padding: compact ? '0.5rem 0' : '0.75rem 0' }}>
        Sign in to comment.
      </p>
    );
  }

  return (
    <>
      {modalOffense !== null && (
        <WarningModal offense={modalOffense} uid={uid} onCountdownDone={handleModalCountdownDone} />
      )}

      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
        <div style={{ flexShrink: 0, marginTop: '2px' }}>
          <UserAvatar
            photoURL={currentUser?.photoURL ?? null}
            firstName={currentUser?.firstName ?? ''}
            lastName={currentUser?.lastName ?? ''}
            size={compact ? 28 : 34}
          />
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKey}
            placeholder={placeholder}
            rows={1}
            style={{
              width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
              border: `1.5px solid ${violationError ? '#ef4444' : 'var(--card-border)'}`,
              borderRadius: '999px',
              padding:      compact ? '0.35rem 0.85rem' : '0.5rem 1rem',
              fontFamily:   'var(--font-body)', fontSize: compact ? '0.78rem' : '0.82rem',
              color:        'var(--text-primary)', background: 'var(--surface-alt)',
              outline: 'none', lineHeight: 1.5, transition: 'border-color 0.15s, border-radius 0.15s',
            }}
            onFocus={e => {
              e.currentTarget.style.borderRadius = 'var(--radius-md)';
              if (!violationError) e.currentTarget.style.borderColor = 'var(--border-strong)';
              e.currentTarget.rows = 3;
            }}
            onBlur={e => {
              if (!text.trim()) { e.currentTarget.style.borderRadius = '999px'; e.currentTarget.rows = 1; }
              if (!violationError) e.currentTarget.style.borderColor = 'var(--card-border)';
            }}
          />

          {violationError && (
            <p style={{
              fontFamily: 'var(--font-body)', fontSize: compact ? '0.7rem' : '0.73rem',
              color: '#ef4444', margin: 0, lineHeight: 1.4,
              display: 'flex', alignItems: 'flex-start', gap: '0.3rem',
            }}>
              <svg style={{ flexShrink: 0, marginTop: '1px' }} width="13" height="13"
                viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                <line x1="12" y1="8" x2="12" y2="12"/>
                <circle cx="12" cy="16" r="0.5" fill="currentColor"/>
              </svg>
              {violationError}
            </p>
          )}

          {text.trim() && (
            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setText(''); setViolationError(''); }}
                style={{ background: 'transparent', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', cursor: 'pointer', borderRadius: '999px', padding: '0.3rem 0.7rem' }}
              >Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={loading}
                style={{ background: 'var(--brand-primary)', border: 'none', borderRadius: '999px', padding: '0.3rem 0.85rem', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 700, color: '#fff', cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.7 : 1, transition: 'opacity 0.15s' }}
              >{loading ? '…' : 'Post'}</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ── Reply Item ────────────────────────────────────────────────────────────────
function ReplyItem({ reply, currentUser, postId, commentId, onDelete }) {
  const [localReactions,    setLocalReactions]    = useState(reply.reactions    ?? {});
  const [localReactorUsers, setLocalReactorUsers] = useState(reply.reactorUsers ?? []);

  const uid     = getUid(currentUser);
  const meUid   = currentUser?.uid ?? null;
  const isOwner = uid && reply.user && (reply.user.uid === uid || reply.user.email === uid);

  // keep in sync with incoming prop changes (e.g. parent re-renders)
  useEffect(() => { setLocalReactions(reply.reactions       ?? {}); }, [reply.reactions]);
  useEffect(() => { setLocalReactorUsers(reply.reactorUsers ?? []); }, [reply.reactorUsers]);

  const handleReact = async (reactionId) => {
    if (!uid || !postId || !commentId) return;

    const prevReactions    = { ...localReactions };
    const prevReactorUsers = [...localReactorUsers];

    // optimistic reactions map update
    const nextReactions = { ...localReactions };
    REACTIONS.forEach(r => {
      const arr = [...(nextReactions[r.id] ?? [])];
      nextReactions[r.id] = r.id === reactionId
        ? (arr.includes(uid) ? arr.filter(u => u !== uid) : [...arr, uid])
        : arr.filter(u => u !== uid);
    });

    // optimistic reactorUsers update — store full user snapshot so tooltip works instantly
    const isAdding = !(localReactions[reactionId] ?? []).includes(uid);
    const userSnapshot = {
      uid:        meUid ?? uid,
      firstName:  currentUser?.firstName ?? '',
      lastName:   currentUser?.lastName  ?? '',
      photoURL:   currentUser?.photoURL  ?? null,
      reactionId,
    };
    const nextReactorUsers = isAdding
      ? [...localReactorUsers.filter(u => u.uid !== (meUid ?? uid)), userSnapshot]
      : localReactorUsers.filter(u => u.uid !== (meUid ?? uid));

    setLocalReactions(nextReactions);
    setLocalReactorUsers(nextReactorUsers);

    try {
      const commentRef = doc(db, 'posts', postId, 'comments', commentId);
      const { getDoc } = await import('firebase/firestore');
      const snap = await getDoc(commentRef);
      if (!snap.exists()) return;

      const updatedReplies = (snap.data().replies ?? []).map(rp =>
        rp.id === reply.id
          ? { ...rp, reactions: nextReactions, reactorUsers: nextReactorUsers }
          : rp
      );
      await updateDoc(commentRef, { replies: updatedReplies });
    } catch (err) {
      console.error('[ReplyItem] react failed:', err.message);
      setLocalReactions(prevReactions);
      setLocalReactorUsers(prevReactorUsers);
    }
  };

  return (
    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
      <div style={{ flexShrink: 0, marginTop: '2px' }}>
        <UserAvatar
          photoURL={reply.user?.photoURL ?? null}
          firstName={reply.user?.firstName ?? ''}
          lastName={reply.user?.lastName ?? ''}
          size={26}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          background:   'var(--surface-alt)', borderRadius: 'var(--radius-md)',
          padding:      '0.45rem 0.7rem', display: 'inline-block', maxWidth: '100%',
        }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginRight: '0.4rem' }}>
            {displayName(reply.user)}
          </span>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {reply.text}
          </span>
        </div>

        {/* Reaction row with tooltip */}
        <ReactionRow reactions={localReactions} reactorUsers={localReactorUsers} meUid={meUid} />

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginTop: '0.2rem' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
            {relativeTime(reply.createdAt)}
          </span>

          {/* Reaction picker with tooltip */}
          <InlineReactionPicker
            reactions={localReactions}
            reactorUsers={localReactorUsers}
            currentUser={currentUser}
            onReact={handleReact}
          />

          {isOwner && (
            <button
              onClick={() => onDelete(reply.id)}
              style={{ background: 'none', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: '#ef4444', cursor: 'pointer', padding: 0, opacity: 0.75, transition: 'opacity 0.13s' }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '0.75'; }}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Comment Item ──────────────────────────────────────────────────────────────
function CommentItem({ comment, currentUser, postId, onDeleted }) {
  const [showReplyInput,    setShowReplyInput]    = useState(false);
  const [showReplies,       setShowReplies]       = useState(false);
  const [localReactions,    setLocalReactions]    = useState(comment.reactions    ?? {});
  const [localReactorUsers, setLocalReactorUsers] = useState(comment.reactorUsers ?? []);
  const [localReplies,      setLocalReplies]      = useState(comment.replies      ?? []);

  const uid     = getUid(currentUser);
  const meUid   = currentUser?.uid ?? null;
  const isOwner = uid && comment.user && (comment.user.uid === uid || comment.user.email === uid);

  useEffect(() => { setLocalReactions(comment.reactions       ?? {}); }, [comment.reactions]);
  useEffect(() => { setLocalReactorUsers(comment.reactorUsers ?? []); }, [comment.reactorUsers]);
  useEffect(() => { setLocalReplies(comment.replies           ?? []); }, [comment.replies]);

  const handleReact = async (reactionId) => {
    if (!uid || !postId || !comment.id) return;

    const prevReactions    = { ...localReactions };
    const prevReactorUsers = [...localReactorUsers];

    // optimistic reactions map update
    const nextReactions = { ...localReactions };
    REACTIONS.forEach(r => {
      const arr = [...(nextReactions[r.id] ?? [])];
      nextReactions[r.id] = r.id === reactionId
        ? (arr.includes(uid) ? arr.filter(u => u !== uid) : [...arr, uid])
        : arr.filter(u => u !== uid);
    });

    // optimistic reactorUsers update
    const isAdding = !(localReactions[reactionId] ?? []).includes(uid);
    const userSnapshot = {
      uid:        meUid ?? uid,
      firstName:  currentUser?.firstName ?? '',
      lastName:   currentUser?.lastName  ?? '',
      photoURL:   currentUser?.photoURL  ?? null,
      reactionId,
    };
    const nextReactorUsers = isAdding
      ? [...localReactorUsers.filter(u => u.uid !== (meUid ?? uid)), userSnapshot]
      : localReactorUsers.filter(u => u.uid !== (meUid ?? uid));

    setLocalReactions(nextReactions);
    setLocalReactorUsers(nextReactorUsers);

    try {
      const commentRef = doc(db, 'posts', postId, 'comments', comment.id);
      const updates    = { reactorUsers: nextReactorUsers };

      REACTIONS.forEach(r => {
        const wasIn = (prevReactions[r.id] ?? []).includes(uid);
        if (r.id === reactionId)
          updates[`reactions.${r.id}`] = wasIn ? arrayRemove(uid) : arrayUnion(uid);
        else if (wasIn)
          updates[`reactions.${r.id}`] = arrayRemove(uid);
      });

      await updateDoc(commentRef, updates);
    } catch (err) {
      console.error('[CommentItem] react failed:', err.message);
      setLocalReactions(prevReactions);
      setLocalReactorUsers(prevReactorUsers);
    }
  };

  const handleAddReply = async (text) => {
    if (!currentUser || !postId || !comment.id) return;
    const replyObj = {
      id:           crypto.randomUUID(),
      text,
      user: {
        uid:       currentUser?.uid       ?? null,
        email:     currentUser?.email     ?? null,
        firstName: currentUser?.firstName ?? null,
        lastName:  currentUser?.lastName  ?? null,
        photoURL:  currentUser?.photoURL  ?? null,
        campus:    currentUser?.campus    ?? null,
      },
      createdAt:    new Date().toISOString(),
      reactions:    {},
      reactorUsers: [],   // ← initialised so tooltip works immediately
    };
    setLocalReplies(prev => [...prev, replyObj]);
    setShowReplies(true);
    setShowReplyInput(false);
    try {
      await updateDoc(doc(db, 'posts', postId, 'comments', comment.id), { replies: arrayUnion(replyObj) });
      await updateDoc(doc(db, 'posts', postId), { commentCount: increment(1) });
    } catch (err) {
      console.error('[CommentItem] add reply failed:', err.message);
      setLocalReplies(prev => prev.filter(r => r.id !== replyObj.id));
    }
  };

  const handleDeleteReply = async (replyId) => {
    const prev = [...localReplies];
    setLocalReplies(p => p.filter(r => r.id !== replyId));
    try {
      const commentRef = doc(db, 'posts', postId, 'comments', comment.id);
      const { getDoc } = await import('firebase/firestore');
      const snap = await getDoc(commentRef);
      if (!snap.exists()) return;
      await updateDoc(commentRef, { replies: (snap.data().replies ?? []).filter(r => r.id !== replyId) });
      await updateDoc(doc(db, 'posts', postId), { commentCount: increment(-1) });
    } catch (err) {
      console.error('[CommentItem] delete reply failed:', err.message);
      setLocalReplies(prev);
    }
  };

  return (
    <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start' }}>
      <div style={{ flexShrink: 0, marginTop: '2px' }}>
        <UserAvatar
          photoURL={comment.user?.photoURL ?? null}
          firstName={comment.user?.firstName ?? ''}
          lastName={comment.user?.lastName ?? ''}
          size={32}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          background:   'var(--surface-alt)', borderRadius: 'var(--radius-md)',
          padding:      '0.55rem 0.8rem', display: 'inline-block', maxWidth: '100%',
        }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginRight: '0.45rem' }}>
            {displayName(comment.user)}
          </span>
          {comment.user?.campus && (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', marginRight: '0.45rem' }}>
              · {comment.user.campus}
            </span>
          )}
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--text-primary)', lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word', display: 'block', marginTop: '0.2rem' }}>
            {comment.text}
          </span>
        </div>

        {/* Reaction row with who-reacted tooltip */}
        <ReactionRow reactions={localReactions} reactorUsers={localReactorUsers} meUid={meUid} />

        <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center', marginTop: '0.25rem', flexWrap: 'wrap' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {relativeTime(comment.createdAt)}
          </span>

          {/* Reaction picker with who-reacted tooltip on hover */}
          <InlineReactionPicker
            reactions={localReactions}
            reactorUsers={localReactorUsers}
            currentUser={currentUser}
            onReact={handleReact}
          />

          <button
            onClick={() => { setShowReplyInput(p => !p); setShowReplies(true); }}
            style={{ background: 'none', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: showReplyInput ? 'var(--brand-primary)' : 'var(--text-muted)', cursor: 'pointer', padding: 0, transition: 'color 0.13s' }}
          >
            Reply
          </button>
          {localReplies.length > 0 && (
            <button
              onClick={() => setShowReplies(p => !p)}
              style={{ background: 'none', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary)', cursor: 'pointer', padding: 0 }}
            >
              {showReplies ? '▲ Hide' : `▼ ${localReplies.length} ${localReplies.length === 1 ? 'reply' : 'replies'}`}
            </button>
          )}
          {isOwner && (
            <button
              onClick={() => onDeleted(comment.id)}
              style={{ background: 'none', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 600, color: '#ef4444', cursor: 'pointer', padding: 0, opacity: 0.75, transition: 'opacity 0.13s' }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '0.75'; }}
            >
              Delete
            </button>
          )}
        </div>

        {showReplyInput && (
          <div style={{ marginTop: '0.6rem' }}>
            <CommentInput
              currentUser={currentUser}
              placeholder={`Reply to ${displayName(comment.user)}…`}
              onSubmit={handleAddReply}
              autoFocus
              compact
            />
          </div>
        )}

        {showReplies && localReplies.length > 0 && (
          <div style={{
            marginTop:    '0.6rem',
            display:      'flex',
            flexDirection:'column',
            gap:          '0.6rem',
            paddingLeft:  '0.25rem',
            borderLeft:   '2px solid var(--card-border)',
            marginLeft:   '0.15rem',
          }}>
            {localReplies.map(reply => (
              <ReplyItem
                key={reply.id}
                reply={reply}
                currentUser={currentUser}
                postId={postId}
                commentId={comment.id}
                onDelete={handleDeleteReply}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────
export default function CommentSection({ postId, currentUser, onCommentCountChange, onCommentAdded }) {
  const [comments, setComments] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    if (!postId) return;
    const q     = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setComments(docs);
      setLoading(false);
      onCommentCountChange?.(docs.reduce((acc, c) => acc + 1 + (c.replies?.length ?? 0), 0));
    }, (err) => {
      console.error('[CommentSection] onSnapshot error:', err.message);
      setLoading(false);
    });
    return () => unsub();
  }, [postId]);

  const handleAddComment = useCallback(async (text) => {
    if (!currentUser || !postId) return;
    try {
      await addDoc(collection(db, 'posts', postId, 'comments'), {
        text,
        user: {
          uid:       currentUser?.uid       ?? null,
          email:     currentUser?.email     ?? null,
          firstName: currentUser?.firstName ?? null,
          lastName:  currentUser?.lastName  ?? null,
          photoURL:  currentUser?.photoURL  ?? null,
          campus:    currentUser?.campus    ?? null,
        },
        createdAt:    serverTimestamp(),
        reactions:    {},
        reactorUsers: [],   // ← store reactorUsers from creation so tooltip works
        replies:      [],
      });
      await updateDoc(doc(db, 'posts', postId), { commentCount: increment(1) });
      onCommentAdded?.();
    } catch (err) {
      console.error('[CommentSection] add comment failed:', err.message);
    }
  }, [currentUser, postId, onCommentAdded]);

  const handleDeleteComment = useCallback(async (commentId) => {
    const comment    = comments.find(c => c.id === commentId);
    const replyCount = comment?.replies?.length ?? 0;
    try {
      await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
      await updateDoc(doc(db, 'posts', postId), { commentCount: increment(-(1 + replyCount)) });
    } catch (err) {
      console.error('[CommentSection] delete failed:', err.message);
    }
  }, [postId, comments]);

  return (
    <div style={{
      borderTop:  '1.5px solid var(--card-border)',
      padding:    '0.85rem 1rem 1rem',
      display:    'flex', flexDirection: 'column', gap: '0.9rem',
      background: 'var(--card-bg)',
    }}>
      <CommentInput currentUser={currentUser} placeholder="Write a comment…" onSubmit={handleAddComment} />

      {loading ? (
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
          Loading comments…
        </p>
      ) : comments.length === 0 ? (
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
          No comments yet. Be the first!
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {comments.map(comment => (
            <CommentItem
              key={comment.id}
              comment={comment}
              currentUser={currentUser}
              postId={postId}
              onDeleted={handleDeleteComment}
            />
          ))}
        </div>
      )}

      <style>{`
        @keyframes reactionPopIn {
          from { opacity: 0; transform: scale(0.82) translateY(5px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);   }
        }
        @keyframes reactorTipIn {
          from { opacity: 0; transform: translateY(4px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)   scale(1);    }
        }
        @keyframes modalFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes modalSlideUp {
          from { opacity: 0; transform: scale(0.9) translateY(12px); }
          to   { opacity: 1; transform: scale(1)   translateY(0);    }
        }
      `}</style>
    </div>
  );
}