'use client';

/**
 * story_component_modal.jsx
 * Path: app/components/feed_page_components/story_component_modal.jsx
 *
 * CHANGES:
 *  • Media preview card is always centered inside its panel.
 *  • User can drag (pan) and scroll/pinch-zoom to frame their shot —
 *    the resulting { offsetX, offsetY, scale } transform is stored in the
 *    story payload so StoryTile and ViewStoryModal render it identically.
 *  • Reset-pan button appears whenever the user has moved/zoomed.
 *  • All other logic (trend validation, SDG check, points, etc.) unchanged.
 *
 * MOBILE FIX:
 *  • Media panel now uses a proper story aspect ratio (9:16) on mobile
 *    with a min/max height that keeps it visible without dominating.
 *  • Media inner element uses object-fit: cover so it fills the frame
 *    without letterboxing/pillarboxing.
 *  • Right panel uses flex: 1 + minHeight: 0 so it scrolls correctly
 *    without fighting the media panel for vertical space.
 *  • Overall modal maxHeight on mobile raised to 98dvh and uses
 *    dynamic viewport units where supported.
 *
 * BADGE MODAL:
 *  After awardPoints() resolves, the result is dispatched via the global
 *  'ambag:award-result' CustomEvent. page.js listens for this event and
 *  runs it through handleAwardResult / the shownBadgeIds guard, so the
 *  badge modal fires automatically on any sub-rank or major-tier promotion.
 *  The existing PointsToast (inline CP earned notification) is kept as-is.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useCurrentUser } from '@/app/lib/user_info';
import { getHashtags } from '@/app/utils/sdg_hashtags';
import { containsProfanity } from '@/app/utils/profanity';
import { db } from '@/app/lib/firebase';
import {
  collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot,
  query, orderBy, where, getDocs, serverTimestamp, arrayUnion, increment, Timestamp,
} from 'firebase/firestore';
import { awardPoints } from '@/app/lib/firebase_points';
import { notifyTrendOwner } from '@/app/utils/notification_handler';
import { incrementStreak } from '@/app/utils/streak_tracker';

// ── Constants ─────────────────────────────────────────────────────────────────
const STORY_TTL_MS   = 24 * 60 * 60 * 1000;
const MAX_VIDEO_SECS = 15;
const MIN_SCALE      = 1;
const MAX_SCALE      = 4;

// ── Helper: dispatch award result to the global badge modal listener ──────────
/**
 * Fires 'ambag:award-result' on window so FeedPageInner.handleAwardResult
 * can pick it up, run the shownBadgeIds guard, and show the badge modal.
 *
 * @param {object} result — direct return value of awardPoints()
 */
function dispatchAwardResult(result) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('ambag:award-result', { detail: result }));
}

// ── Tag list ──────────────────────────────────────────────────────────────────
function buildTagList() {
  return getHashtags().map((label, idx) => ({ id: idx, label }));
}
const DEFAULT_VISIBLE = 10;

// ── Emoji palette ─────────────────────────────────────────────────────────────
const EMOJI_PALETTE = [
  '😀','😂','🥹','😍','🤩','😎','🥳','😢','😡','🤔',
  '👍','👏','🙌','❤️','🔥','✨','🌟','💯','🎉','🎊',
  '🌱','🌿','🌍','☀️','🌈','🐾','💪','🤝','📸','🎵',
];

function fmtCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return `${n}`;
}

// ── Mobile detection hook ─────────────────────────────────────────────────────
function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const handler = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [breakpoint]);
  return isMobile;
}

// ── Avatar ────────────────────────────────────────────────────────────────────
function AvatarSmall({ photoURL, firstName = '', lastName = '', size = 38 }) {
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      overflow: 'hidden', border: '2px solid var(--brand-primary)',
      background: 'rgba(77,184,154,0.18)', display: 'grid', placeItems: 'center',
    }}>
      {photoURL
        ? <img src={photoURL} alt={`${firstName} ${lastName}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: size * 0.36, color: 'var(--brand-primary)', lineHeight: 1 }}>{initials}</span>
      }
    </div>
  );
}

// ── Tier Badge ────────────────────────────────────────────────────────────────
function TierBadge({ tier }) {
  if (!tier) return null;
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
      background: `${tier.tierColor}18`, border: `1px solid ${tier.tierColor}55`,
      borderRadius: '999px', padding: '0.1rem 0.45rem 0.1rem 0.25rem',
    }}>
      {tier.src && (
        <div style={{ width: 12, height: 12, borderRadius: '3px', overflow: 'hidden', flexShrink: 0 }}>
          <img src={tier.src} alt={tier.label} width={12} height={12} style={{ objectFit: 'contain', display: 'block' }} />
        </div>
      )}
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700, color: tier.tierColor }}>{tier.label}</span>
    </div>
  );
}

// ── Section Label ─────────────────────────────────────────────────────────────
function SectionLabel({ children }) {
  return (
    <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
      {children}
    </p>
  );
}

// ── Points Toast ──────────────────────────────────────────────────────────────
function PointsToast({ pts, tieredUp, newTier, onDone }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => { setVisible(false); setTimeout(onDone, 300); }, 2800);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div style={{
      position: 'fixed', bottom: '2rem', left: '50%', transform: 'translateX(-50%)',
      zIndex: 99999,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem',
      opacity: visible ? 1 : 0, transition: 'opacity 0.3s', pointerEvents: 'none',
    }}>
      <div style={{
        background: 'rgba(10,30,20,0.92)', border: '1.5px solid var(--brand-primary)',
        borderRadius: '999px', padding: '0.45rem 1.1rem',
        display: 'flex', alignItems: 'center', gap: '0.5rem',
        backdropFilter: 'blur(8px)', boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      }}>
        <span style={{ fontSize: '1rem' }}>✨</span>
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--brand-primary)' }}>
          +{pts} CP earned for your story!
        </span>
      </div>
      {tieredUp && newTier && (
        <div style={{
          background: `${newTier.tierColor ?? '#4db89a'}22`,
          border: `1.5px solid ${newTier.tierColor ?? '#4db89a'}`,
          borderRadius: '999px', padding: '0.35rem 1rem',
          fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
          color: newTier.tierColor ?? 'var(--brand-primary)', backdropFilter: 'blur(8px)',
        }}>
          🎉 Tier up! You're now {newTier.label}
        </div>
      )}
    </div>
  );
}

// ── Validation Spinner Overlay ────────────────────────────────────────────────
const SPINNER_LABELS = {
  validating: 'Checking your story against the trend…',
  sdg_check:  'Verifying SDG alignment for your new trend…',
  uploading:  'Uploading your media…',
  posting:    'Publishing your story…',
  deleting:   'Deleting trend and all entries…',
};

function ValidationSpinner({ stage }) {
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 200,
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
      display: 'grid', placeItems: 'center', borderRadius: 'var(--radius-lg)',
    }}>
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
        background: 'var(--card-bg)', border: '2px solid var(--card-border)',
        borderRadius: 'var(--radius-lg)', padding: '1.75rem 2rem',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)', minWidth: 240, textAlign: 'center',
      }}>
        <div style={{
          width: 44, height: 44,
          border: '4px solid var(--card-border)', borderTopColor: 'var(--brand-primary)',
          borderRadius: '50%', animation: 'smSpin 0.75s linear infinite',
        }} />
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', maxWidth: 200, lineHeight: 1.45 }}>
          {SPINNER_LABELS[stage] ?? SPINNER_LABELS.posting}
        </span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', maxWidth: 200, lineHeight: 1.4 }}>
          This may take a few seconds
        </span>
      </div>
    </div>
  );
}

// ── Delete Trend Confirm Dialog ───────────────────────────────────────────────
function DeleteTrendDialog({ trend, onConfirm, onCancel, deleting }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999,
      background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
      display: 'grid', placeItems: 'center', padding: '1rem',
    }}>
      <div style={{
        background: 'var(--card-bg)', border: '2px solid rgba(239,68,68,0.35)',
        borderRadius: 'var(--radius-lg)', padding: '1.75rem 1.75rem 1.5rem',
        boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
        maxWidth: 400, width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
            background: 'rgba(239,68,68,0.1)', border: '1.5px solid rgba(239,68,68,0.3)',
            display: 'grid', placeItems: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
          </div>
          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
            Delete Trend?
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
            You are about to permanently delete the trend:
          </p>
          <div style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.55rem 0.75rem' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--brand-primary)', wordBreak: 'break-word' }}>
              {trend.caption}
            </span>
          </div>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#ef4444', lineHeight: 1.5 }}>
            This will also delete <strong>all {trend.participantCount ?? 0} stories</strong> that joined this trend. This action cannot be undone.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel} disabled={deleting}
            style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.48rem 1rem', cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.5 : 1 }}
          >Cancel</button>
          <button
            onClick={onConfirm} disabled={deleting}
            style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: '#fff', background: deleting ? 'rgba(239,68,68,0.5)' : '#ef4444', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)', padding: '0.48rem 1rem', cursor: deleting ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            {deleting ? (
              <><div style={{ width: 12, height: 12, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', borderRadius: '50%', animation: 'smSpin 0.7s linear infinite' }} />Deleting…</>
            ) : (
              <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>Delete Trend</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Share Button ──────────────────────────────────────────────────────────────
function ShareButton({ onClick, disabled, loading, fullWidth = false }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick} disabled={disabled || loading}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      style={{
        padding: '0.52rem 1.1rem',
        background: 'var(--brand-primary)', border: '1.5px solid var(--brand-primary)',
        borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontWeight: 700,
        fontSize: '0.82rem', color: '#fff', cursor: disabled || loading ? 'not-allowed' : 'pointer',
        flexShrink: fullWidth ? 0 : 1, width: fullWidth ? '100%' : undefined,
        opacity: disabled || loading ? 0.65 : 1,
        filter: hovered && !disabled ? 'brightness(1.1)' : 'brightness(1)',
        transform: hovered && !disabled ? 'scale(1.03)' : 'scale(1)',
        transition: 'filter 0.15s, transform 0.15s, opacity 0.15s',
      }}
    >
      {loading ? '…' : 'Share'}
    </button>
  );
}

// ── Trend Row ─────────────────────────────────────────────────────────────────
function TrendRow({ trend, selected, locked, currentUserUid, onSelect, onDelete }) {
  const [hovered, setHovered] = useState(false);
  const active  = selected || hovered;
  const isOwner = trend.createdBy?.uid === currentUserUid;
  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => onSelect(trend.id)}
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: isOwner ? '0.6rem 2.6rem 0.6rem 0.75rem' : '0.6rem 0.75rem',
          background: selected ? 'rgba(77,184,154,0.12)' : hovered ? 'var(--surface-alt)' : 'transparent',
          border: `1.5px solid ${active ? 'var(--brand-primary)' : 'var(--card-border)'}`,
          borderRadius: 'var(--radius-md)', cursor: 'pointer', flexShrink: 0,
          transition: 'background 0.15s, border-color 0.15s',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.15rem', minWidth: 0, flex: 1, marginRight: '0.5rem' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: selected ? 'var(--brand-primary)' : 'var(--text-primary)', textAlign: 'left', wordBreak: 'break-word' }}>
            {trend.caption}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
              by {trend.createdBy?.displayName ?? 'Anonymous'}
            </span>
            {isOwner && (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(77,184,154,0.12)', border: '1px solid rgba(77,184,154,0.35)', borderRadius: '999px', padding: '0.05rem 0.35rem' }}>
                Your trend
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.2rem', flexShrink: 0 }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            {fmtCount(trend.participantCount ?? 0)} participating
          </span>
          {selected && locked && (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(77,184,154,0.15)', border: '1px solid rgba(77,184,154,0.4)', borderRadius: '999px', padding: '0.1rem 0.4rem' }}>
              Locked
            </span>
          )}
        </div>
      </button>
      {isOwner && (
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(trend); }}
          title="Delete this trend"
          style={{
            position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)',
            width: 26, height: 26, borderRadius: '50%',
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
            display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#ef4444',
            transition: 'background 0.13s, border-color 0.13s', flexShrink: 0, zIndex: 5,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.18)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.5)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.08)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.25)'; }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
          </svg>
        </button>
      )}
    </div>
  );
}

// ── Hashtag Chip ──────────────────────────────────────────────────────────────
function HashtagChip({ tag, selected, highlighted, onToggle }) {
  const [hovered, setHovered] = useState(false);
  const isActive = selected || highlighted || hovered;
  return (
    <button
      onClick={() => onToggle(tag)}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      title={tag.label}
      style={{
        display: 'inline-flex', alignItems: 'center', padding: '0.22rem 0.6rem',
        background: selected ? 'rgba(77,184,154,0.18)' : highlighted ? 'rgba(77,184,154,0.1)' : hovered ? 'var(--surface-alt)' : 'transparent',
        border: `1.5px solid ${isActive ? 'var(--brand-primary)' : 'var(--card-border)'}`,
        borderRadius: '999px', cursor: 'pointer', flexShrink: 0,
        outline: highlighted ? '2px solid rgba(77,184,154,0.25)' : 'none',
        transition: 'background 0.13s, border-color 0.13s',
      }}
    >
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: selected || highlighted ? 700 : 600, color: isActive ? 'var(--brand-primary)' : 'var(--text-muted)', transition: 'color 0.13s' }}>
        {tag.label}
      </span>
    </button>
  );
}

// ── Suggestion Row ────────────────────────────────────────────────────────────
function SuggestionRow({ tag, highlighted, selected, onSelect, onHover }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onSelect(tag); }}
      onMouseEnter={onHover}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        width: '100%', padding: '0.48rem 0.85rem',
        background: highlighted ? 'rgba(77,184,154,0.1)' : 'transparent',
        border: 'none', borderBottom: '1px solid var(--card-border)',
        cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s',
      }}
    >
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: highlighted ? 700 : 500, color: highlighted ? 'var(--brand-primary)' : 'var(--text-primary)' }}>
        {tag.label}
      </span>
      {selected && (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      )}
    </button>
  );
}

// ── Draggable Overlay Item ────────────────────────────────────────────────────
function DraggableOverlay({ item, containerRef, onMove, onRemove }) {
  const ref      = useRef(null);
  const dragging = useRef(false);
  const offset   = useRef({ x: 0, y: 0 });

  const onMouseDown = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!containerRef.current) return;
    const itemRect = ref.current.getBoundingClientRect();
    dragging.current = true;
    offset.current = { x: e.clientX - itemRect.left, y: e.clientY - itemRect.top };
    const onMove_ = (e2) => {
      if (!dragging.current) return;
      const r = containerRef.current.getBoundingClientRect();
      onMove(item.id, Math.min(Math.max(((e2.clientX - offset.current.x - r.left) / r.width) * 100, 0), 90), Math.min(Math.max(((e2.clientY - offset.current.y - r.top) / r.height) * 100, 0), 90));
    };
    const onUp = () => { dragging.current = false; window.removeEventListener('mousemove', onMove_); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove_);
    window.addEventListener('mouseup', onUp);
  };

  const onTouchStart = (e) => {
    e.stopPropagation();
    if (!containerRef.current) return;
    const touch = e.touches[0];
    const itemRect = ref.current.getBoundingClientRect();
    dragging.current = true;
    offset.current = { x: touch.clientX - itemRect.left, y: touch.clientY - itemRect.top };
    const onTouchMove_ = (e2) => {
      if (!dragging.current) return;
      const t = e2.touches[0];
      const r = containerRef.current.getBoundingClientRect();
      onMove(item.id, Math.min(Math.max(((t.clientX - offset.current.x - r.left) / r.width) * 100, 0), 90), Math.min(Math.max(((t.clientY - offset.current.y - r.top) / r.height) * 100, 0), 90));
    };
    const onTouchEnd = () => { dragging.current = false; window.removeEventListener('touchmove', onTouchMove_); window.removeEventListener('touchend', onTouchEnd); };
    window.addEventListener('touchmove', onTouchMove_, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
  };

  return (
    <div ref={ref} onMouseDown={onMouseDown} onTouchStart={onTouchStart}
      style={{ position: 'absolute', left: `${item.x}%`, top: `${item.y}%`, cursor: 'grab', userSelect: 'none', zIndex: 20, display: 'flex', alignItems: 'center', gap: '0.2rem' }}
    >
      {item.type === 'text' ? (
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.85rem', color: '#fff', background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', padding: '0.2rem 0.5rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: 160, lineHeight: 1.4 }}>
          {item.content}
        </span>
      ) : (
        <span style={{ fontSize: '1.6rem', lineHeight: 1 }}>{item.content}</span>
      )}
      <button
        onMouseDown={(e) => { e.stopPropagation(); onRemove(item.id); }}
        style={{ width: 16, height: 16, borderRadius: '50%', background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.3)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', padding: 0, flexShrink: 0 }}
      >
        <svg width="7" height="7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  );
}

// ── Add Media Button ──────────────────────────────────────────────────────────
function AddMediaButton({ onAdd }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onAdd} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.55rem',
        width: '100%', height: '100%',
        background: hovered ? 'var(--surface-alt)' : 'transparent',
        border: `2px dashed ${hovered ? 'var(--brand-primary)' : 'var(--card-border)'}`,
        borderRadius: 'var(--radius-md)', cursor: 'pointer',
        transition: 'background 0.18s, border-color 0.18s',
      }}
    >
      <div style={{ width: 56, height: 56, borderRadius: '50%', background: hovered ? 'var(--brand-primary)' : 'var(--surface-alt)', border: `1.5px solid ${hovered ? 'var(--brand-primary)' : 'var(--card-border)'}`, display: 'grid', placeItems: 'center', transition: 'background 0.18s, border-color 0.18s' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={hovered ? '#fff' : 'var(--brand-primary)'} strokeWidth="2.5" strokeLinecap="round" style={{ transition: 'stroke 0.18s' }}>
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
      </div>
      <div style={{ textAlign: 'center' }}>
        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem', color: hovered ? 'var(--brand-primary)' : 'var(--text-primary)' }}>Add media</p>
        <p style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-body)', fontWeight: 400, fontSize: '0.72rem', color: 'var(--text-muted)' }}>Photo or video · max 15s</p>
      </div>
    </button>
  );
}

// ── Emoji Picker Popover ──────────────────────────────────────────────────────
function EmojiPickerPopover({ onSelect, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);
  return (
    <div ref={ref} style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, background: 'var(--card-bg)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '4px', width: 220, zIndex: 50, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
      {EMOJI_PALETTE.map(emoji => (
        <button key={emoji} onClick={() => { onSelect(emoji); onClose(); }}
          style={{ width: 34, height: 34, border: 'none', background: 'transparent', borderRadius: '6px', cursor: 'pointer', fontSize: '1.2rem', display: 'grid', placeItems: 'center', transition: 'background 0.1s' }}
          onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-alt)'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >{emoji}</button>
      ))}
    </div>
  );
}

// ── Text Overlay Input Popover ────────────────────────────────────────────────
function TextOverlayInput({ onAdd, onClose }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const ref    = useRef(null);
  const inputR = useRef(null);

  useEffect(() => { setTimeout(() => inputR.current?.focus(), 50); }, []);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);

  const handleAdd = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (containsProfanity(trimmed)) {
      setError('Your message violates our community guidelines. Please edit it before adding.');
      return;
    }
    const accepted = onAdd(trimmed);
    if (accepted !== false) onClose();
  };

  return (
    <div ref={ref} style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, background: 'var(--card-bg)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.6rem', width: 230, zIndex: 50, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>Add text overlay</p>
      <textarea
        ref={inputR} value={value}
        onChange={e => { setValue(e.target.value); if (error) setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); } if (e.key === 'Escape') onClose(); }}
        maxLength={80} rows={2} placeholder="Type your text…"
        style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', background: 'var(--surface-alt)', border: `1.5px solid ${error ? '#ef4444' : 'var(--card-border)'}`, borderRadius: 'var(--radius-md)', padding: '0.4rem 0.6rem', outline: 'none', resize: 'none', transition: 'border-color 0.15s' }}
        onFocus={e => { if (!error) e.target.style.borderColor = 'var(--brand-primary)'; }}
        onBlur={e => { if (!error) e.target.style.borderColor = 'var(--card-border)'; }}
      />
      {error && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.35rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '6px', padding: '0.35rem 0.5rem' }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.5" fill="#ef4444"/>
          </svg>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.67rem', color: '#ef4444', lineHeight: 1.4 }}>{error}</span>
        </div>
      )}
      <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
        <button onClick={onClose} style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem 0.5rem' }}>Cancel</button>
        <button onClick={handleAdd} disabled={!value.trim()} style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: '#fff', background: 'var(--brand-primary)', border: 'none', borderRadius: '999px', cursor: 'pointer', padding: '0.2rem 0.65rem', opacity: value.trim() ? 1 : 0.5 }}>Add</button>
      </div>
    </div>
  );
}

// ── Overlay Toolbar ───────────────────────────────────────────────────────────
function OverlayToolbar({ onAddText, onAddEmoji }) {
  const [showEmoji, setShowEmoji] = useState(false);
  const [showText,  setShowText]  = useState(false);
  return (
    <div style={{ position: 'absolute', bottom: '0.75rem', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '0.5rem', alignItems: 'center', zIndex: 30 }}>
      <div style={{ position: 'relative' }}>
        {showText && <TextOverlayInput onAdd={onAddText} onClose={() => setShowText(false)} />}
        <button onClick={() => { setShowText(p => !p); setShowEmoji(false); }} title="Add text"
          style={{ width: 38, height: 38, borderRadius: '50%', background: showText ? 'var(--brand-primary)' : 'rgba(0,0,0,0.48)', border: '1.5px solid rgba(255,255,255,0.22)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', backdropFilter: 'blur(4px)', transition: 'background 0.15s' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>
          </svg>
        </button>
      </div>
      <div style={{ position: 'relative' }}>
        {showEmoji && <EmojiPickerPopover onSelect={onAddEmoji} onClose={() => setShowEmoji(false)} />}
        <button onClick={() => { setShowEmoji(p => !p); setShowText(false); }} title="Add emoji"
          style={{ width: 38, height: 38, borderRadius: '50%', background: showEmoji ? 'var(--brand-primary)' : 'rgba(0,0,0,0.48)', border: '1.5px solid rgba(255,255,255,0.22)', display: 'grid', placeItems: 'center', cursor: 'pointer', fontSize: '1.1rem', backdropFilter: 'blur(4px)', transition: 'background 0.15s' }}>
          😊
        </button>
      </div>
    </div>
  );
}

// ── Validation Error Banner ───────────────────────────────────────────────────
function ValidationBanner({ message, onDismiss }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', background: 'rgba(239,68,68,0.08)', border: '1.5px solid rgba(239,68,68,0.3)', borderRadius: 'var(--radius-md)', padding: '0.55rem 0.75rem', marginTop: '0.4rem' }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.5" fill="#ef4444"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#ef4444', flex: 1, lineHeight: 1.45 }}>{message}</p>
      <button onClick={onDismiss} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 0, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  );
}

// ── Media Requirement Hint ────────────────────────────────────────────────────
function MediaRequiredHint({ isNewTrend }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', background: 'rgba(77,184,154,0.07)', border: '1.5px solid rgba(77,184,154,0.25)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.7rem' }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '1px' }}>
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--brand-primary)', flex: 1, lineHeight: 1.4 }}>
        {isNewTrend
          ? 'Attach a photo or video (max 15s) — media will be checked for SDG alignment before your trend is created.'
          : 'Attach a photo or video (max 15s) — media will be validated against this trend before posting.'}
      </p>
    </div>
  );
}

// ── Locked Caption Display ────────────────────────────────────────────────────
function LockedCaptionDisplay({ caption }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', background: 'rgba(77,184,154,0.07)', border: '1.5px solid rgba(77,184,154,0.3)', borderRadius: 'var(--radius-md)', padding: '0.6rem 0.75rem' }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: '2px' }}>
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
      </svg>
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ margin: '0 0 0.2rem', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Trend caption (locked)
        </p>
        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-word', lineHeight: 1.45 }}>
          {caption}
        </p>
      </div>
    </div>
  );
}

// ── Media Preview with Pan + Zoom ─────────────────────────────────────────────
function MediaPreviewPanZoom({ mediaPreview, videoRef, videoMuted, onMuteToggle, onClear, overlays, overlayContainerRef, onMoveOverlay, onRemoveOverlay, onAddText, onAddEmoji, onChange }) {
  const containerRef    = useRef(null);
  const isDragging      = useRef(false);
  const lastPointer     = useRef({ x: 0, y: 0 });
  const lastPinchDist   = useRef(null);

  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const [hasMoved, setHasMoved] = useState(false);

  const applyTransform = useCallback((x, y, scale, container) => {
    const el = container?.querySelector('[data-media-inner]');
    if (!el) return;
    el.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }, []);

  const clampAndApply = useCallback((rawX, rawY, rawScale) => {
    const container = containerRef.current;
    if (!container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;

    const scale = Math.min(Math.max(rawScale, MIN_SCALE), MAX_SCALE);

    const maxX = Math.max(0, (cw * scale - cw) / 2);
    const maxY = Math.max(0, (ch * scale - ch) / 2);
    const x = Math.min(Math.max(rawX, -maxX), maxX);
    const y = Math.min(Math.max(rawY, -maxY), maxY);

    transformRef.current = { x, y, scale };
    applyTransform(x, y, scale, container);

    const moved = x !== 0 || y !== 0 || scale !== 1;
    setHasMoved(moved);

    onChange?.({
      offsetX: cw ? x / cw : 0,
      offsetY: ch ? y / ch : 0,
      scale,
    });
  }, [applyTransform, onChange]);

  const resetTransform = useCallback(() => {
    clampAndApply(0, 0, 1);
  }, [clampAndApply]);

  useEffect(() => {
    resetTransform();
  }, [mediaPreview?.url, resetTransform]);

  const onMouseDown = useCallback((e) => {
    if (e.target.closest('[data-overlay-item]')) return;
    e.preventDefault();
    isDragging.current = true;
    lastPointer.current = { x: e.clientX, y: e.clientY };
  }, []);

  useEffect(() => {
    const onMouseMove = (e) => {
      if (!isDragging.current) return;
      const dx = e.clientX - lastPointer.current.x;
      const dy = e.clientY - lastPointer.current.y;
      lastPointer.current = { x: e.clientX, y: e.clientY };
      const { x, y, scale } = transformRef.current;
      clampAndApply(x + dx, y + dy, scale);
    };
    const onMouseUp = () => { isDragging.current = false; };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [clampAndApply]);

  const onWheel = useCallback((e) => {
    e.preventDefault();
    const { x, y, scale } = transformRef.current;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    clampAndApply(x, y, scale * delta);
  }, [clampAndApply]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  const onTouchStart = useCallback((e) => {
    if (e.touches.length === 1) {
      isDragging.current = true;
      lastPointer.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      lastPinchDist.current = null;
    } else if (e.touches.length === 2) {
      isDragging.current = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      lastPinchDist.current = Math.sqrt(dx * dx + dy * dy);
    }
  }, []);

  const onTouchMove = useCallback((e) => {
    if (e.touches.length === 1 && isDragging.current) {
      const dx = e.touches[0].clientX - lastPointer.current.x;
      const dy = e.touches[0].clientY - lastPointer.current.y;
      lastPointer.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      const { x, y, scale } = transformRef.current;
      clampAndApply(x + dx, y + dy, scale);
    } else if (e.touches.length === 2 && lastPinchDist.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const ratio = dist / lastPinchDist.current;
      lastPinchDist.current = dist;
      const { x, y, scale } = transformRef.current;
      clampAndApply(x, y, scale * ratio);
    }
  }, [clampAndApply]);

  const onTouchEnd = useCallback(() => {
    isDragging.current = false;
    lastPinchDist.current = null;
  }, []);

  if (!mediaPreview) return null;

  const isVideo = mediaPreview.type === 'video';

  return (
    <div
      ref={containerRef}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{
        position: 'absolute', inset: 0,
        background: '#000',
        overflow: 'hidden',
        cursor: 'grab',
        userSelect: 'none',
        touchAction: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        data-media-inner
        ref={overlayContainerRef}
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
          transition: 'none',
        }}
      >
        {isVideo ? (
          <video
            ref={videoRef}
            key={mediaPreview.url}
            src={mediaPreview.url}
            playsInline autoPlay muted loop
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
          />
        ) : (
          <img
            key={mediaPreview.url}
            src={mediaPreview.url}
            alt="Preview"
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', userSelect: 'none' }}
            draggable={false}
          />
        )}

        {overlays.map(item => (
          <DraggableOverlay
            key={item.id}
            item={item}
            containerRef={overlayContainerRef}
            onMove={onMoveOverlay}
            onRemove={onRemoveOverlay}
          />
        ))}
      </div>

      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, transparent 30%, transparent 65%, rgba(0,0,0,0.55) 100%)', pointerEvents: 'none', zIndex: 5 }} />

      {!hasMoved && (
        <div style={{ position: 'absolute', bottom: '3.5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 25, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 600, color: 'rgba(255,255,255,0.7)', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '999px', padding: '0.22rem 0.7rem' }}>
            Drag or scroll to frame · pinch to zoom
          </span>
        </div>
      )}

      {hasMoved && (
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={resetTransform}
          style={{ position: 'absolute', bottom: '3.5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 25, display: 'flex', alignItems: 'center', gap: '0.3rem', fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700, color: '#fff', background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '999px', padding: '0.22rem 0.7rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
          </svg>
          Reset frame
        </button>
      )}

      <button
        onMouseDown={(e) => e.stopPropagation()}
        onClick={onClear}
        style={{ position: 'absolute', top: '0.85rem', right: '0.85rem', width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.55)', border: '1.5px solid rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', zIndex: 25 }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>

      {isVideo && (
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={onMuteToggle}
          title={videoMuted ? 'Unmute' : 'Mute'}
          style={{ position: 'absolute', bottom: '0.85rem', right: '0.85rem', width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.55)', border: '1.5px solid rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', zIndex: 25 }}
        >
          {videoMuted ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
          )}
        </button>
      )}

      <OverlayToolbar onAddText={onAddText} onAddEmoji={onAddEmoji} />
    </div>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function StoryComponentModal({ onClose, lockedTrendId = null }) {
  const currentUser  = useCurrentUser();
  const isMobile     = useIsMobile(640);
  const ALL_TAGS     = useRef(buildTagList()).current;
  const fileInputRef = useRef(null);
  const mediaCardRef = useRef(null);
  const videoRef     = useRef(null);

  const [closing,           setClosing]           = useState(false);
  const [trends,            setTrends]            = useState([]);
  const [trendsLoading,     setTrendsLoading]     = useState(true);
  const [selectedTrend,     setSelectedTrend]     = useState(lockedTrendId);
  const [trendLocked,       setTrendLocked]       = useState(!!lockedTrendId);
  const [selectedTags,      setSelectedTags]      = useState(new Set());
  const [caption,           setCaption]           = useState('');
  const [mediaPreview,      setMediaPreview]      = useState(null);
  const [videoMuted,        setVideoMuted]        = useState(true);
  const [overlays,          setOverlays]          = useState([]);
  const [mediaTransform,    setMediaTransform]    = useState({ offsetX: 0, offsetY: 0, scale: 1 });
  const [sharing,           setSharing]           = useState(false);
  const [spinnerStage,      setSpinnerStage]      = useState('validating');
  const [validationErr,     setValidationErr]     = useState('');
  const [pointsToast,       setPointsToast]       = useState(null);
  const [deleteTrendTarget, setDeleteTrendTarget] = useState(null);
  const [deletingTrend,     setDeletingTrend]     = useState(false);
  const [hashQuery,         setHashQuery]         = useState(null);
  const [hashHighlight,     setHashHighlight]     = useState(0);

  const captionInputRef = useRef(null);
  const overlayRef      = useRef(null);

  useEffect(() => { setVideoMuted(true); }, [mediaPreview?.url]);
  useEffect(() => { if (videoRef.current) videoRef.current.muted = videoMuted; }, [videoMuted]);

  const handleMuteToggle = () => {
    const next = !videoMuted;
    setVideoMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  useEffect(() => {
    if (!currentUser) { setTrendsLoading(false); return; }
    let unsub = () => {};
    const timer = setTimeout(() => {
      const q = query(collection(db, 'trends'), orderBy('participantCount', 'desc'));
      unsub = onSnapshot(q, (snap) => {
        setTrends(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setTrendsLoading(false);
      }, (err) => { console.error('[StoryModal] trends snapshot error:', err.message); setTrendsLoading(false); });
    }, 100);
    return () => { clearTimeout(timer); unsub(); };
  }, [currentUser]);

  useEffect(() => {
    if (lockedTrendId) { setSelectedTrend(lockedTrendId); setTrendLocked(true); }
  }, [lockedTrendId]);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !deleteTrendTarget) handleClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [deleteTrendTarget]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };

  const handleSelectTrend = (id) => {
    if (trendLocked) return;
    setSelectedTrend(prev => prev === id ? null : id);
    setCaption('');
    setValidationErr('');
  };

  const handleUndoTrend = () => {
    if (lockedTrendId) return;
    setSelectedTrend(null); setTrendLocked(false); setCaption(''); setValidationErr('');
  };

  const handleDeleteTrendConfirm = async () => {
    if (!deleteTrendTarget || deletingTrend) return;
    setDeletingTrend(true);
    try {
      const storiesQuery = query(collection(db, 'stories'), where('trendId', '==', deleteTrendTarget.id));
      const storiesSnap  = await getDocs(storiesQuery);
      await Promise.all(storiesSnap.docs.map(d => deleteDoc(doc(db, 'stories', d.id))));
      await deleteDoc(doc(db, 'trends', deleteTrendTarget.id));
      if (selectedTrend === deleteTrendTarget.id) { setSelectedTrend(null); setTrendLocked(false); setCaption(''); }
      setDeleteTrendTarget(null);
    } catch (err) {
      console.error('[StoryModal] Delete trend error:', err.message);
      setDeleteTrendTarget(null);
    } finally { setDeletingTrend(false); }
  };

  const handleFileChange = (e) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    const type = rawFile.type.startsWith('video/') ? 'video' : 'image';
    const url  = URL.createObjectURL(rawFile);

    if (type === 'video') {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.src     = url;
      probe.onloadedmetadata = () => {
        const dur = probe.duration;
        const vw  = probe.videoWidth;
        const vh  = probe.videoHeight;
        if (!isFinite(dur) || dur > MAX_VIDEO_SECS) {
          URL.revokeObjectURL(url);
          setValidationErr(
            `Your video is ${isFinite(dur) ? `${Math.ceil(dur)} seconds` : 'too long'} — stories only support videos up to ${MAX_VIDEO_SECS} seconds. Please trim it externally before uploading.`
          );
          return;
        }
        const isLandscape = vw > 0 && vh > 0 && vw > vh;
        setMediaPreview({ url, type, file: rawFile, isLandscape });
        setMediaTransform({ offsetX: 0, offsetY: 0, scale: 1 });
        setValidationErr('');
      };
      probe.onerror = () => {
        URL.revokeObjectURL(url);
        setValidationErr('Could not read the video file. Please try a different file.');
      };
    } else {
      const img = new Image();
      img.onload = () => {
        const isLandscape = img.naturalWidth > img.naturalHeight;
        setMediaPreview({ url, type, file: rawFile, isLandscape });
        setMediaTransform({ offsetX: 0, offsetY: 0, scale: 1 });
        setValidationErr('');
      };
      img.onerror = () => {
        setMediaPreview({ url, type, file: rawFile, isLandscape: false });
        setMediaTransform({ offsetX: 0, offsetY: 0, scale: 1 });
        setValidationErr('');
      };
      img.src = url;
    }
  };

  const clearMedia = () => {
    if (mediaPreview?.url) URL.revokeObjectURL(mediaPreview.url);
    setMediaPreview(null);
    setOverlays([]);
    setVideoMuted(true);
    setMediaTransform({ offsetX: 0, offsetY: 0, scale: 1 });
  };

  const addTextOverlay  = (content) => { setOverlays(prev => [...prev, { id: crypto.randomUUID(), type: 'text',  content, x: 10, y: 10 }]); return true; };
  const addEmojiOverlay = (emoji)   => { setOverlays(prev => [...prev, { id: crypto.randomUUID(), type: 'emoji', content: emoji,   x: 20, y: 20 }]); };
  const moveOverlay     = useCallback((id, x, y) => setOverlays(prev => prev.map(o => o.id === id ? { ...o, x, y } : o)), []);
  const removeOverlay   = useCallback((id) => setOverlays(prev => prev.filter(o => o.id !== id)), []);

  const handleCaptionChange = (e) => {
    const val    = e.target.value;
    const cursor = e.target.selectionStart ?? val.length;
    setCaption(val);
    if (validationErr) setValidationErr('');
    const textToCursor = val.slice(0, cursor);
    const hashIndex    = textToCursor.lastIndexOf('#');
    if (hashIndex !== -1) {
      const token = textToCursor.slice(hashIndex + 1);
      if (!token.includes(' ')) { setHashQuery(token.toLowerCase()); setHashHighlight(0); return; }
    }
    setHashQuery(null);
  };

  const handleCaptionKeyDown = (e) => {
    if (hashQuery === null || !filteredTags?.length) return;
    if (e.key === 'ArrowDown')  { e.preventDefault(); setHashHighlight(h => Math.min(h + 1, Math.min(filteredTags.length, 8) - 1)); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); setHashHighlight(h => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && filteredTags[hashHighlight]) { e.preventDefault(); selectHashtag(filteredTags[hashHighlight]); }
    else if (e.key === 'Escape') setHashQuery(null);
  };

  const selectHashtag = useCallback((tag) => {
    setSelectedTags(prev => new Set([...prev, tag.id]));
    setCaption(prev => { const hi = prev.lastIndexOf('#'); return hi === -1 ? prev : prev.slice(0, hi).trimEnd(); });
    setHashQuery(null); setHashHighlight(0);
    setTimeout(() => captionInputRef.current?.focus(), 0);
  }, []);

  const handleChipToggle = (tag) => {
    setSelectedTags(prev => { const next = new Set(prev); next.has(tag.id) ? next.delete(tag.id) : next.add(tag.id); return next; });
  };

  const filteredTags       = hashQuery !== null ? ALL_TAGS.filter(t => t.label.toLowerCase().includes(hashQuery) || t.label.toLowerCase().slice(1).includes(hashQuery)) : null;
  const chipsToShow        = filteredTags ?? ALL_TAGS.slice(0, DEFAULT_VISIBLE);
  const hiddenCount        = filteredTags !== null ? 0 : Math.max(0, ALL_TAGS.length - DEFAULT_VISIBLE);
  const selectedTagObjects = [...selectedTags].map(id => ALL_TAGS.find(t => t.id === id)).filter(Boolean);
  const selectedTrendObj   = trends.find(t => t.id === selectedTrend) ?? null;
  const isJoiningExisting  = !!selectedTrend && !!selectedTrendObj;
  const currentUserUid     = currentUser?.uid ?? currentUser?.email;
  const effectiveCaption   = isJoiningExisting ? (selectedTrendObj?.caption ?? '') : caption.trim();

  // ── Share handler ─────────────────────────────────────────────────────────
  const handleShare = async () => {
    if (!currentUser || sharing) return;

    if (!effectiveCaption && !selectedTrend) { setValidationErr('Please write a caption or select a trend to join.'); return; }
    if (!mediaPreview?.file) {
      setValidationErr(isJoiningExisting
        ? 'Please attach a photo or video — your media is needed to verify it matches this trend.'
        : 'Please attach a photo or video — media is required to start a new trend.');
      return;
    }

    setSharing(true); setValidationErr('');

    try {
      const uid         = currentUserUid;
      const displayName = `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim() || currentUser.email || 'Anonymous';
      const hashtags    = selectedTagObjects.map(t => t.label);
      const trendTheme  = selectedTrendObj?.caption ?? effectiveCaption;
      const fileToUpload = mediaPreview.file;

      // ── JOIN existing trend ───────────────────────────────────────────────
      if (isJoiningExisting) {
        setSpinnerStage('validating');
        const formData = new FormData();
        formData.append('file',          fileToUpload);
        formData.append('trendCaption',  trendTheme);
        formData.append('trendHashtags', JSON.stringify(selectedTrendObj.hashtags ?? hashtags));
        formData.append('isNewTrend',    'false');

        let res, data;
        try {
          res  = await fetch('/api/story/validate-trend', { method: 'POST', body: formData });
          data = await res.json();
        } catch (fetchErr) {
          setValidationErr('Could not reach the validation server. Please try again.');
          setSharing(false);
          return;
        }

        if (!data.relevant) {
          setValidationErr(data.reason ?? "Your photo or video doesn't appear to match this trend. Please try a different one.");
          setSharing(false);
          return;
        }
      }

      // ── START new trend ───────────────────────────────────────────────────
      if (!isJoiningExisting) {
        setSpinnerStage('sdg_check');
        const formData = new FormData();
        formData.append('file',          fileToUpload);
        formData.append('trendCaption',  effectiveCaption);
        formData.append('trendHashtags', JSON.stringify(hashtags));
        formData.append('caption',       effectiveCaption);
        formData.append('isNewTrend',    'true');

        let res, data;
        try {
          res  = await fetch('/api/story/validate-trend', { method: 'POST', body: formData });
          data = await res.json();
        } catch (fetchErr) {
          setValidationErr('Could not reach the validation server. Please try again.');
          setSharing(false);
          return;
        }

        if (!data.relevant) {
          setValidationErr(data.reason ?? "Your photo or video doesn't appear to be related to any SDG activity.");
          setSharing(false);
          return;
        }
      }

      // ── Upload media ──────────────────────────────────────────────────────
      setSpinnerStage('uploading');
      let mediaURL  = null;
      let mediaType = mediaPreview?.type ?? null;
      try {
        const uploadForm = new FormData();
        uploadForm.append('file', fileToUpload);
        uploadForm.append('type', mediaType === 'video' ? 'post_video_short' : 'post_image');
        uploadForm.append('userId', uid);
        const uploadRes = await fetch('/api/media/upload', { method: 'POST', body: uploadForm });
        if (!uploadRes.ok) { const errData = await uploadRes.json().catch(() => ({})); throw new Error(errData.error ?? `Upload failed with status ${uploadRes.status}`); }
        const uploadData = await uploadRes.json();
        if (uploadData?.url) mediaURL = uploadData.url;
      } catch (uploadErr) { console.warn('[StoryModal] media upload failed:', uploadErr.message); }

      // ── Save to Firestore ─────────────────────────────────────────────────
      setSpinnerStage('posting');
      const storyPayload = {
        caption:   effectiveCaption,
        expiresAt: Timestamp.fromMillis(Date.now() + STORY_TTL_MS),
        hashtags, mediaURL, mediaType,
        mediaItems: mediaPreview?.file
          ? [{ mimeType: mediaPreview.file.type }]
          : [],
        overlays: overlays.map(({ id, type, content, x, y }) => ({ id, type, content, x, y })),
        mediaTransform: {
          offsetX: mediaTransform.offsetX,
          offsetY: mediaTransform.offsetY,
          scale:   mediaTransform.scale,
        },
        user: { uid, firstName: currentUser.firstName ?? null, lastName: currentUser.lastName ?? null, photoURL: currentUser.photoURL ?? null, campus: currentUser.campus ?? null },
        createdAt: serverTimestamp(),
      };

      let trendId = selectedTrend;

      if (isJoiningExisting) {
        storyPayload.trendId = trendId;
        await updateDoc(doc(db, 'trends', trendId), { participants: arrayUnion(uid), participantCount: increment(1) });
        await addDoc(collection(db, 'stories'), storyPayload);

        const trendOwnerUid = selectedTrendObj?.createdBy?.uid ?? null;
        if (trendOwnerUid) {
          notifyTrendOwner({
            trendOwnerUid, actorUid: uid, actorName: displayName,
            actorPhoto: currentUser.photoURL ?? null,
            trendId, trendPostId: trendId, trendCaption: trendTheme,
          }).catch(err => console.warn('[StoryModal] notifyTrendOwner failed:', err.message));
        }
      } else {
        const trendPayload = { caption: effectiveCaption, hashtags, createdBy: { uid, displayName, photoURL: currentUser.photoURL ?? null }, createdAt: serverTimestamp(), participants: [uid], participantCount: 1 };
        const trendRef = await addDoc(collection(db, 'trends'), trendPayload);
        trendId = trendRef.id;
        storyPayload.trendId = trendId;
        await addDoc(collection(db, 'stories'), storyPayload);
      }

      // ── Award points ──────────────────────────────────────────────────────
      let pointAction = 'STORY_UPDATE';
      if (mediaType === 'video') pointAction = 'VIDEO_POST';
      else if (mediaType === 'image') pointAction = 'PHOTO_POST';

     try {
      const result = await awardPoints(uid, pointAction);
      if (result.ok) {
        setPointsToast({ pts: result.awarded, tieredUp: result.tieredUp, newTier: result.newTier });
        dispatchAwardResult(result);

        // ── Streak increment ────────────────────────────────────────────────
        // Fire-and-forget — a streak failure should never block the post flow.
        incrementStreak(uid).then(streakResult => {
          if (streakResult.incremented) {
            console.log(
              `[StoryModal] Streak incremented → day ${streakResult.streaks}`,
              streakResult.stagedUp ? `(stage up! → ${streakResult.stage.label})` : ''
            );
          }
        }).catch(err => console.warn('[StoryModal] incrementStreak failed:', err.message));

        setClosing(true);
        setTimeout(() => onClose?.(), 3200);
        return;
      }
    } catch (ptErr) { console.warn('[StoryModal] points award failed:', ptErr.message); }

      handleClose();
    } catch (err) {
      console.error('[StoryModal] share error:', err.message);
      setValidationErr('Something went wrong. Please try again.');
    } finally { setSharing(false); }
  };

  const firstName = currentUser?.firstName ?? '';
  const lastName  = currentUser?.lastName  ?? '';
  const fullName  = `${firstName} ${lastName}`.trim() || currentUser?.email || 'Anonymous';
  const campus    = currentUser?.campus    ?? '';
  const photoURL  = currentUser?.photoURL  ?? null;
  const tier      = currentUser?.tier      ?? null;

  // ── Layout styles ─────────────────────────────────────────────────────────
  const modalStyle = isMobile
    ? {
        background: 'var(--card-bg)', border: '2px solid var(--card-border)',
        borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
        boxShadow: 'var(--card-shadow)',
        display: 'flex', flexDirection: 'column',
        width: '100%',
        height: 'min(98dvh, 98vh)',
        maxHeight: 'min(98dvh, 98vh)',
        overflow: 'hidden', position: 'relative',
        animation: closing ? 'smSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'smSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
      }
    : {
        background: 'var(--card-bg)', border: '2px solid var(--card-border)',
        borderRadius: 'var(--radius-lg)', boxShadow: 'var(--card-shadow)',
        display: 'grid', gridTemplateColumns: '1fr 1fr',
        gridTemplateRows: 'minmax(0, 1fr)',
        width: '100%', maxWidth: 820, maxHeight: '92vh',
        overflow: 'hidden', position: 'relative',
        animation: closing ? 'smSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'smSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
      };

  const mediaPanelStyle = isMobile
    ? {
        position: 'relative',
        flexShrink: 0,
        background: '#000',
        borderBottom: '1.5px solid var(--card-border)',
        overflow: 'hidden',
        height: 'clamp(220px, 42vh, 380px)',
        width: '100%',
      }
    : { display: 'flex', flexDirection: 'column', borderRight: '1.5px solid var(--card-border)', minHeight: 0, overflow: 'hidden' };

  const desktopCardStyle = { position: 'relative', flex: 1, background: '#000', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' };

  const rightPanelStyle = isMobile
    ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }
    : { display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' };

  const UserPill = () => (
    <div style={{ position: 'absolute', top: '0.85rem', left: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.55rem', background: 'rgba(0,0,0,0.42)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '999px', padding: '0.3rem 0.75rem 0.3rem 0.3rem', maxWidth: 'calc(100% - 1.7rem)', pointerEvents: 'none', zIndex: 15 }}>
      <AvatarSmall photoURL={photoURL} firstName={firstName} lastName={lastName} size={34} />
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fullName}</span>
          {tier && <TierBadge tier={tier} />}
        </div>
        {campus && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'rgba(255,255,255,0.72)', display: 'block', lineHeight: 1.2 }}>{campus}</span>}
      </div>
    </div>
  );

  return createPortal(
    <>
      {pointsToast && (
        <PointsToast pts={pointsToast.pts} tieredUp={pointsToast.tieredUp} newTier={pointsToast.newTier} onDone={() => setPointsToast(null)} />
      )}
      {deleteTrendTarget && (
        <DeleteTrendDialog
          trend={deleteTrendTarget}
          onConfirm={handleDeleteTrendConfirm}
          onCancel={() => { if (!deletingTrend) setDeleteTrendTarget(null); }}
          deleting={deletingTrend}
        />
      )}

      <div
        ref={overlayRef} onClick={handleOverlayClick}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent: 'center',
          padding: isMobile ? '0' : '1rem',
          animation: closing ? 'smFadeOut 0.22s ease forwards' : 'smFadeIn 0.22s ease forwards',
        }}
      >
        <input ref={fileInputRef} type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={handleFileChange} />

        <div style={modalStyle}>
          {sharing && <ValidationSpinner stage={spinnerStage} />}

          {/* ════ MEDIA PANEL ════ */}
          {isMobile ? (
            <div style={mediaPanelStyle}>
              <button
                onClick={handleClose}
                style={{
                  position: 'absolute', top: '0.65rem', right: '0.65rem',
                  width: 32, height: 32, borderRadius: '50%', zIndex: 50,
                  background: 'rgba(0,0,0,0.55)', border: '1.5px solid rgba(255,255,255,0.25)',
                  display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff',
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
              {mediaPreview ? (
                <>
                  <MediaPreviewPanZoom
                    mediaPreview={mediaPreview}
                    videoRef={videoRef}
                    videoMuted={videoMuted}
                    onMuteToggle={handleMuteToggle}
                    onClear={clearMedia}
                    overlays={overlays}
                    overlayContainerRef={mediaCardRef}
                    onMoveOverlay={moveOverlay}
                    onRemoveOverlay={removeOverlay}
                    onAddText={addTextOverlay}
                    onAddEmoji={addEmojiOverlay}
                    onChange={setMediaTransform}
                  />
                  <UserPill />
                </>
              ) : (
                <div style={{ position: 'absolute', inset: 0, padding: '0.75rem', background: 'var(--story-tile-bg, var(--surface-alt))' }}>
                  <AddMediaButton onAdd={() => fileInputRef.current?.click()} />
                </div>
              )}
            </div>
          ) : (
            <div style={mediaPanelStyle}>
              <div style={desktopCardStyle}>
                {mediaPreview ? (
                  <>
                    <MediaPreviewPanZoom
                      mediaPreview={mediaPreview}
                      videoRef={videoRef}
                      videoMuted={videoMuted}
                      onMuteToggle={handleMuteToggle}
                      onClear={clearMedia}
                      overlays={overlays}
                      overlayContainerRef={mediaCardRef}
                      onMoveOverlay={moveOverlay}
                      onRemoveOverlay={removeOverlay}
                      onAddText={addTextOverlay}
                      onAddEmoji={addEmojiOverlay}
                      onChange={setMediaTransform}
                    />
                    <UserPill />
                  </>
                ) : (
                  <>
                    <div style={{ position: 'absolute', inset: 0, padding: '1.25rem', background: 'var(--story-tile-bg, var(--surface-alt))' }}>
                      <AddMediaButton onAdd={() => fileInputRef.current?.click()} />
                    </div>
                    <button onClick={() => fileInputRef.current?.click()} style={{ position: 'absolute', bottom: '4rem', left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', background: 'rgba(77,184,154,0.15)', border: '1.5px solid var(--brand-primary)', borderRadius: '999px', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--brand-primary)', zIndex: 15, whiteSpace: 'nowrap' }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      Add photo or video · max 15s
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ════ RIGHT / BOTTOM PANEL ════ */}
          <div style={rightPanelStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: isMobile ? '0.7rem 0.85rem 0.5rem' : '0.9rem 1rem 0.6rem', borderBottom: '1.5px solid var(--card-border)', flexShrink: 0 }}>
              <span style={{ fontFamily: "'BatangasBold', var(--font-display, sans-serif)", fontWeight: 700, fontSize: isMobile ? '0.95rem' : '1.05rem', color: 'var(--text-primary)', letterSpacing: '0.01em' }}>
                {lockedTrendId ? 'Join Trend' : 'Story Highlight'}
              </span>
              {!isMobile && (
                <button onClick={handleClose}
                  style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--text-muted)', transition: 'background 0.15s, color 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.color = '#fff'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'var(--card-border) transparent', padding: isMobile ? '0.75rem 0.85rem' : '0.85rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>

              {/* ── Trends ── */}
              <section>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <SectionLabel>Trends</SectionLabel>
                  {selectedTrend && !trendLocked && (
                    <button onClick={handleUndoTrend}
                      style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '999px', padding: '0.18rem 0.6rem', cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.16)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
                    >Undo selection</button>
                  )}
                </div>
                {trendsLoading ? (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>Loading trends…</p>
                ) : trends.length === 0 ? (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>No active trends yet. Start one below!</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: isMobile ? 140 : 210, overflowY: 'auto', paddingRight: '2px', scrollbarWidth: 'thin', scrollbarColor: 'var(--card-border) transparent' }}>
                    {trends.map(t => (
                      <TrendRow key={t.id} trend={t} selected={selectedTrend === t.id} locked={trendLocked && selectedTrend === t.id} currentUserUid={currentUserUid} onSelect={handleSelectTrend} onDelete={(trend) => setDeleteTrendTarget(trend)} />
                    ))}
                  </div>
                )}
                {trendLocked && selectedTrendObj && (
                  <p style={{ margin: '0.4rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--brand-primary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    Joining: <strong>{selectedTrendObj.caption}</strong>
                  </p>
                )}
              </section>

              {/* ── Caption / Story section ── */}
              <section style={{ position: 'relative' }}>
                <SectionLabel>{isJoiningExisting ? 'Your Story' : 'Start a Trend'}</SectionLabel>
                <p style={{ margin: '0.2rem 0 0.5rem', fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {isJoiningExisting
                    ? "Attach a photo or video that shows you participating in this trend."
                    : 'Your caption becomes the trend theme. Others can join it.'}
                </p>

                {isJoiningExisting ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <LockedCaptionDisplay caption={selectedTrendObj.caption} />
                    {isMobile && !mediaPreview && (
                      <button onClick={() => fileInputRef.current?.click()}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', padding: '0.48rem 0.85rem', background: 'rgba(77,184,154,0.08)', border: '1.5px dashed rgba(77,184,154,0.45)', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.75rem', color: 'var(--brand-primary)', width: '100%' }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        Add photo or video · max 15s
                      </button>
                    )}
                    <ShareButton onClick={handleShare} disabled={!currentUser} loading={sharing} fullWidth={isMobile} />
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                      ref={captionInputRef} value={caption}
                      onChange={handleCaptionChange} onKeyDown={handleCaptionKeyDown}
                      placeholder="What's the trend? (ex: Morning Coffee Ritual ☕)"
                      maxLength={200}
                      style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', background: 'var(--surface-alt)', border: `1.5px solid ${validationErr ? '#ef4444' : 'var(--card-border)'}`, borderRadius: 'var(--radius-md)', padding: '0.52rem 0.75rem', outline: 'none', transition: 'border-color 0.15s' }}
                      onFocus={e => { if (!validationErr) e.target.style.borderColor = 'var(--brand-primary)'; }}
                      onBlur={e => { if (!validationErr) e.target.style.borderColor = 'var(--card-border)'; }}
                    />
                    {!isMobile && <ShareButton onClick={handleShare} disabled={!currentUser} loading={sharing} />}
                  </div>
                )}

                {isMobile && !isJoiningExisting && (
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                    {!mediaPreview && (
                      <button onClick={() => fileInputRef.current?.click()}
                        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', padding: '0.48rem 0.6rem', background: 'rgba(77,184,154,0.08)', border: '1.5px dashed rgba(77,184,154,0.45)', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.75rem', color: 'var(--brand-primary)' }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        Add media
                      </button>
                    )}
                    <ShareButton onClick={handleShare} disabled={!currentUser} loading={sharing} fullWidth={!!mediaPreview} />
                  </div>
                )}

                {!mediaPreview && !isMobile && <MediaRequiredHint isNewTrend={!isJoiningExisting} />}
                {validationErr && <ValidationBanner message={validationErr} onDismiss={() => setValidationErr('')} />}

                {!isJoiningExisting && hashQuery !== null && filteredTags && filteredTags.length > 0 && (
                  <div style={{ position: 'absolute', top: 'calc(100% - 4px)', left: 0, right: isMobile ? 0 : 90, background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', boxShadow: '0 8px 24px rgba(0,0,0,0.14)', maxHeight: 160, overflowY: 'auto', zIndex: 10 }}>
                    {filteredTags.slice(0, 8).map((tag, i) => (
                      <SuggestionRow key={tag.id} tag={tag} highlighted={i === hashHighlight} selected={selectedTags.has(tag.id)} onSelect={selectHashtag} onHover={() => setHashHighlight(i)} />
                    ))}
                  </div>
                )}
                {!isJoiningExisting && hashQuery !== null && filteredTags?.length === 0 && (
                  <div style={{ position: 'absolute', top: 'calc(100% - 4px)', left: 0, right: isMobile ? 0 : 90, background: 'var(--card-bg)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.6rem 0.85rem', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', zIndex: 10 }}>
                    No hashtags match "{hashQuery}"
                  </div>
                )}
                {!isJoiningExisting && (
                  <p style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                    Type <strong>#</strong> to search and add hashtags
                  </p>
                )}
              </section>

              {/* ── SDG Hashtags ── */}
              <section style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <SectionLabel>SDG Hashtags</SectionLabel>
                  {selectedTags.size > 0 && (
                    <button onClick={() => setSelectedTags(new Set())}
                      style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      onMouseEnter={e => e.currentTarget.style.color = 'var(--brand-primary)'}
                      onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    >Clear ({selectedTags.size})</button>
                  )}
                </div>
                <div style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', padding: '0.65rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {chipsToShow.map((tag, i) => (
                    <HashtagChip key={tag.id} tag={tag} selected={selectedTags.has(tag.id)} highlighted={filteredTags !== null && i === hashHighlight} onToggle={handleChipToggle} />
                  ))}
                  {hiddenCount > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.22rem 0.6rem', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', background: 'transparent', border: '1.5px dashed var(--card-border)', borderRadius: '999px' }}>
                      +{hiddenCount} more — type # to search
                    </span>
                  )}
                  {filteredTags !== null && filteredTags.length === 0 && (
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>No tags match "{hashQuery}"</span>
                  )}
                </div>
                {selectedTagObjects.length > 0 && (
                  <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                    {selectedTagObjects.map(tag => (
                      <span key={tag.id} onClick={() => handleChipToggle(tag)} title="Click to remove"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(77,184,154,0.12)', border: '1px solid rgba(77,184,154,0.4)', borderRadius: '999px', padding: '0.12rem 0.5rem', cursor: 'pointer' }}>
                        {tag.label}
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>

        <style>{`
          @font-face {
            font-family: 'BatangasBold';
            src: url('/assets/fonts/Batangas Bold 700.woff2') format('woff2');
            font-weight: 700; font-style: normal; font-display: swap;
          }
          @keyframes smFadeIn    { from { opacity:0 } to { opacity:1 } }
          @keyframes smFadeOut   { from { opacity:1 } to { opacity:0 } }
          @keyframes smSlideIn   { from { opacity:0; transform:scale(0.94) translateY(16px); } to { opacity:1; transform:scale(1) translateY(0); } }
          @keyframes smSlideOut  { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.94) translateY(10px); } }
          @keyframes smSpin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </>,
    document.body
  );
}