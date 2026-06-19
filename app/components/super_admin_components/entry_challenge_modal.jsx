'use client';

/**
 * entry_challenge_modal.jsx
 * Path: app/components/feed_page_components/entry_challenge_modal.jsx
 *
 * FIX (anonymous entries):
 *  1. useFirestoreProfile now exposes a `ready` flag. Submission is blocked
 *     until the Firestore profile has resolved, so firstName/lastName/campus
 *     are never null when the entry document is written.
 *  2. The user payload is built with explicit fallback chains so nothing is
 *     ever saved as null or undefined.
 *  3. A subtle "loading profile…" state is shown on the Submit button while
 *     the profile is still fetching (edge case on very slow connections).
 *
 * BADGE MODAL:
 *  After awardPoints() resolves, the result is dispatched via the global
 *  'ambag:award-result' CustomEvent. page.js listens for this event and
 *  runs it through the same handleAwardResult / shownBadgeIds guard that
 *  all other point-award flows use, so the badge modal fires automatically
 *  on any sub-rank or major-tier promotion.
 *
 * STREAK:
 *  After a successful challenge entry submission, incrementStreak(uid) is
 *  called. This is a qualifying interaction per streak_tracker.js. The call
 *  is fire-and-forget (errors are swallowed) so it never blocks the success
 *  flow. The streak card in the user's profile will reflect the new count
 *  on next render via getStreakInfo().
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/app/lib/firebase';
import { validateChallengeEntry } from '@/app/utils/challenge_submission_model';
import { submitChallengeEntry }   from '@/app/lib/challenge_submissions';
import { awardPoints }            from '@/app/lib/firebase_points';
import { incrementStreak }        from '@/app/utils/streak_tracker';

// ── Constants ─────────────────────────────────────────────────────────────────
const MAX_VIDEO_SECS  = 15;
const IMAGE_MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;

function parseFrequencyLimit(frequency) {
  if (!frequency) return null;
  const m = String(frequency).match(/^(\d+)x/i);
  return m ? parseInt(m[1], 10) : null;
}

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

// ── Mobile detection hook ─────────────────────────────────────────────────────
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    setIsMobile(mq.matches);
    const h = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return isMobile;
}

// ── Firestore user profile hook ───────────────────────────────────────────────
function useFirestoreProfile(currentUser) {
  const [profile, setProfile] = useState(null);
  const [ready,   setReady]   = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) {
      setReady(true);
      return;
    }

    let cancelled = false;
    setReady(false);

    getDoc(doc(db, 'users', currentUser.uid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) setProfile(snap.data());
      })
      .catch((err) => {
        console.warn('[EntryChallengeModal] Failed to fetch user profile:', err.message);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });

    return () => { cancelled = true; };
  }, [currentUser?.uid]);

  const firstName = profile?.firstName
    ?? currentUser?.firstName
    ?? currentUser?.displayName?.split(' ')[0]
    ?? '';

  const lastName  = profile?.lastName
    ?? currentUser?.lastName
    ?? (currentUser?.displayName?.split(' ').slice(1).join(' ') || '')
    ?? '';

  const photoURL  = profile?.photoURL  ?? currentUser?.photoURL  ?? null;
  const campus    = profile?.campus    ?? currentUser?.campus    ?? null;

  return {
    uid: currentUser?.uid ?? null,
    firstName,
    lastName,
    photoURL,
    campus,
    ready,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDateRange(start, end) {
  if (!start && !end) return 'No dates set';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  const s    = start ? new Date(start).toLocaleDateString('en-US', opts) : '?';
  const e    = end   ? new Date(end).toLocaleDateString('en-US', opts)   : '?';
  return `${s} – ${e}`;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

const DIFFICULTY_COLOR = {
  Easy:   { bg: 'rgba(34,197,94,0.15)',  border: 'rgba(34,197,94,0.4)',  text: '#22c55e' },
  Medium: { bg: 'rgba(251,191,36,0.15)', border: 'rgba(251,191,36,0.4)', text: '#f59e0b' },
  Hard:   { bg: 'rgba(239,68,68,0.15)',  border: 'rgba(239,68,68,0.4)',  text: '#ef4444' },
};

// ── Spinner Stages ────────────────────────────────────────────────────────────
const SPINNER_LABELS = {
  validating: 'Checking your entry against the challenge…',
  uploading:  'Uploading your media…',
  saving:     'Saving your entry…',
};

function Spinner({ stage }) {
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 50,
      background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
      display: 'grid', placeItems: 'center',
      borderRadius: 'var(--radius-lg)',
    }}>
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
        background: 'var(--card-bg)', border: '2px solid var(--card-border)',
        borderRadius: 'var(--radius-lg)', padding: '1.75rem 2rem',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        minWidth: 240, textAlign: 'center',
      }}>
        <div style={{
          width: 44, height: 44,
          border: '4px solid var(--card-border)',
          borderTopColor: 'var(--brand-primary)',
          borderRadius: '50%',
          animation: 'ecmSpin 0.75s linear infinite',
        }} />
        <span style={{
          fontFamily: 'var(--font-body)', fontWeight: 700,
          fontSize: '0.88rem', color: 'var(--text-primary)',
          maxWidth: 200, lineHeight: 1.45,
        }}>
          {SPINNER_LABELS[stage] ?? SPINNER_LABELS.validating}
        </span>
        <span style={{
          fontFamily: 'var(--font-body)', fontSize: '0.68rem',
          color: 'var(--text-muted)', maxWidth: 200, lineHeight: 1.4,
        }}>
          This may take a few seconds
        </span>
      </div>
    </div>
  );
}

// ── Error Banner ──────────────────────────────────────────────────────────────
function ErrorBanner({ message, onDismiss }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
      background: 'rgba(239,68,68,0.08)',
      border: '1.5px solid rgba(239,68,68,0.35)',
      borderRadius: 'var(--radius-md)', padding: '0.7rem 0.85rem',
    }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}>
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: '#ef4444', flex: 1, lineHeight: 1.5 }}>
        {message}
      </p>
      {onDismiss && (
        <button onClick={onDismiss} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 0, flexShrink: 0, display: 'grid', placeItems: 'center', width: 28, height: 28, WebkitTapHighlightColor: 'transparent' }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      )}
    </div>
  );
}

// ── Weekly Submission Meter ───────────────────────────────────────────────────
function WeeklyMeter({ used, limit, compact = false }) {
  if (!limit) return null;

  const remaining  = Math.max(0, limit - used);
  const exhausted  = remaining === 0;
  const nearLimit  = !exhausted && remaining === 1;

  const colour = exhausted
    ? { bg: 'rgba(239,68,68,0.1)',  border: 'rgba(239,68,68,0.4)',  text: '#ef4444' }
    : nearLimit
      ? { bg: 'rgba(251,191,36,0.1)', border: 'rgba(251,191,36,0.4)', text: '#f59e0b' }
      : { bg: 'rgba(var(--brand-primary-rgb,77,184,154),0.08)', border: 'rgba(var(--brand-primary-rgb,77,184,154),0.35)', text: 'var(--brand-primary)' };

  const dots  = Array.from({ length: limit }, (_, i) => i < used);
  const label = exhausted
    ? "You've reached this week's limit"
    : `${remaining} post${remaining !== 1 ? 's' : ''} left this week`;

  if (compact) {
    return (
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
        background: colour.bg, border: `1.5px solid ${colour.border}`,
        borderRadius: 'var(--radius-pill)', padding: '0.22rem 0.6rem',
      }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={colour.text} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
        </svg>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: colour.text, whiteSpace: 'nowrap' }}>
          {label}
        </span>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '0.45rem',
      background: colour.bg, border: `1.5px solid ${colour.border}`,
      borderRadius: 'var(--radius-md)', padding: '0.6rem 0.75rem',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={colour.text} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.75rem', color: colour.text }}>
            {exhausted ? "Weekly limit reached" : "Weekly submissions"}
          </span>
        </div>
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.72rem', color: colour.text, flexShrink: 0 }}>
          {used} / {limit}
        </span>
      </div>

      <div style={{ display: 'flex', gap: '0.28rem', flexWrap: 'wrap' }}>
        {dots.map((filled, i) => (
          <div key={i} style={{
            width: 10, height: 10, borderRadius: '50%',
            background: filled ? colour.text : 'transparent',
            border: `2px solid ${colour.text}`,
            opacity: filled ? 1 : 0.45,
            transition: 'background 0.15s',
          }} />
        ))}
      </div>

      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: colour.text, lineHeight: 1.4 }}>
        {exhausted
          ? 'Come back next Monday to post again.'
          : `You can submit ${remaining} more time${remaining !== 1 ? 's' : ''} this week for this challenge.`}
      </span>
    </div>
  );
}

// ── Challenge Detail Panel ────────────────────────────────────────────────────
function ChallengeDetailPanel({ challenge, collapsed, onToggle, isMobile }) {
  const diff = DIFFICULTY_COLOR[challenge.difficulty] ?? { bg: 'rgba(255,255,255,0.06)', border: 'rgba(255,255,255,0.12)', text: 'var(--text-muted)' };

  if (isMobile) {
    return (
      <div style={{
        border: '1.5px solid var(--card-border)',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        background: 'var(--surface-alt)',
      }}>
        <button
          onClick={onToggle}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0.75rem 1rem', background: 'transparent', border: 'none',
            cursor: 'pointer', gap: '0.75rem', WebkitTapHighlightColor: 'transparent',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            {challenge.coverImage?.url && (
              <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', overflow: 'hidden', flexShrink: 0 }}>
                <img src={challenge.coverImage.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--brand-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {challenge.name}
              </p>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {formatDateRange(challenge.startDate, challenge.endDate)}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            {challenge.points > 0 && (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.12)', border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.1rem 0.45rem', whiteSpace: 'nowrap' }}>
                ✦ {challenge.points} pts
              </span>
            )}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5" strokeLinecap="round" style={{ transform: collapsed ? 'none' : 'rotate(180deg)', transition: 'transform 0.2s' }}>
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </div>
        </button>

        {!collapsed && (
          <div style={{ padding: '0 1rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--card-border)' }}>
            {challenge.description && (
              <p style={{ margin: '0.75rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.6 }}>
                {challenge.description}
              </p>
            )}
            {challenge.instructions && (
              <div style={{ background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.65rem 0.85rem' }}>
                <p style={{ margin: '0 0 0.3rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.68rem', color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  How to Participate
                </p>
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: 1.6, fontStyle: 'italic' }}>
                  {challenge.instructions}
                </p>
              </div>
            )}
            {challenge.tags?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                {challenge.tags.map(tag => (
                  <span key={tag} style={{ fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 600, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.12rem 0.45rem' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {challenge.coverImage?.url && (
        <div style={{ width: '100%', aspectRatio: '4/3', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1.5px solid var(--card-border)', flexShrink: 0 }}>
          <img src={challenge.coverImage.url} alt={challenge.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
        {challenge.difficulty && (
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: diff.text, background: diff.bg, border: `1px solid ${diff.border}`, borderRadius: 'var(--radius-pill)', padding: '0.15rem 0.55rem' }}>
            {challenge.difficulty}
          </span>
        )}
        {challenge.type && (
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--surface-alt)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-pill)', padding: '0.15rem 0.55rem' }}>
            {challenge.type}
          </span>
        )}
        {challenge.points > 0 && (
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.12)', border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.15rem 0.55rem' }}>
            ✦ {challenge.points} pts
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
          {formatDateRange(challenge.startDate, challenge.endDate)}
        </span>
      </div>

      {challenge.description && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>About</p>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.6 }}>
            {challenge.description}
          </p>
        </div>
      )}

      {challenge.instructions && (
        <div style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.75rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>How to Participate</p>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.6, fontStyle: 'italic' }}>
            {challenge.instructions}
          </p>
        </div>
      )}

      {challenge.tags?.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>SDG Goals</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
            {challenge.tags.map(tag => (
              <span key={tag} style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 600, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.12rem 0.45rem' }}>
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Media Preview Item ────────────────────────────────────────────────────────
function MediaPreviewItem({ item, index, onRemove, isMobile }) {
  const isVideo = item.file.type.startsWith('video/');
  const size    = isMobile ? 100 : 120;
  const height  = isMobile ? 80  : 90;
  return (
    <div style={{
      position: 'relative', borderRadius: 'var(--radius-md)', overflow: 'hidden',
      border: '1.5px solid var(--card-border)', background: '#000',
      width: size, flexShrink: 0,
    }}>
      <div style={{ width: size, height, position: 'relative', background: '#000' }}>
        {isVideo
          ? <video src={item.previewUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline preload="metadata" />
          : <img   src={item.previewUrl} alt={`preview-${index}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        }
        <div style={{ position: 'absolute', top: 4, left: 4, background: 'rgba(0,0,0,0.65)', borderRadius: '999px', padding: '1px 6px', fontSize: '0.58rem', fontFamily: 'var(--font-body)', fontWeight: 700, color: '#fff' }}>
          {isVideo ? '▶ VIDEO' : '🖼'}
        </div>
        <button
          onClick={() => onRemove(index)}
          style={{
            position: 'absolute', top: 4, right: 4,
            width: 24, height: 24, borderRadius: '50%',
            background: 'rgba(239,68,68,0.9)', border: 'none',
            color: '#fff', fontSize: '0.65rem', cursor: 'pointer',
            display: 'grid', placeItems: 'center',
            WebkitTapHighlightColor: 'transparent',
          }}
        >✕</button>
      </div>
      <div style={{ padding: '0.3rem 0.4rem' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', color: 'var(--text-muted)' }}>
          {formatBytes(item.file.size)}
        </span>
      </div>
    </div>
  );
}

// ── Success Card ──────────────────────────────────────────────────────────────
function SuccessCard({ challenge, onClose }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: '1.1rem', padding: '2.5rem 1.5rem', textAlign: 'center',
      animation: 'ecmSuccessIn 0.35s cubic-bezier(.34,1.56,.64,1)',
    }}>
      <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(77,184,154,0.12)', border: '2.5px solid var(--brand-primary)', display: 'grid', placeItems: 'center' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>

      <div>
        <p style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.15rem', color: 'var(--text-primary)', margin: '0 0 0.4rem' }}>
          Entry Submitted! 🎉
        </p>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
          Your entry for <strong style={{ color: 'var(--brand-primary)' }}>{challenge.name}</strong> has been received.
        </p>
      </div>

      {challenge.points > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.7rem',
          background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
          border: '1.5px solid var(--brand-primary)',
          borderRadius: 'var(--radius-lg)', padding: '0.85rem 1.25rem',
          animation: 'ecmSuccessIn 0.4s 0.1s cubic-bezier(.34,1.56,.64,1) both',
          width: '100%', maxWidth: 320, boxSizing: 'border-box',
        }}>
          <div style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, background: 'rgba(var(--brand-primary-rgb,77,184,154),0.18)', display: 'grid', placeItems: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
            </svg>
          </div>
          <div style={{ textAlign: 'left' }}>
            <p style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.85rem', color: 'var(--brand-primary)', margin: '0 0 0.1rem' }}>
              +{challenge.points} CP Awarded!
            </p>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0 }}>
              Contribution points added to your profile
            </p>
          </div>
        </div>
      )}

      <button
        onClick={onClose}
        style={{
          marginTop: '0.25rem', padding: '0.65rem 2rem',
          background: 'var(--brand-primary)', border: '2px solid var(--brand-primary)',
          borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontWeight: 700,
          fontSize: '0.9rem', color: 'var(--text-inverse)',
          cursor: 'pointer', transition: 'opacity 0.15s, transform 0.15s',
          minHeight: 48, WebkitTapHighlightColor: 'transparent',
        }}
        onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
        onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
      >
        Done
      </button>
    </div>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function EntryChallengeModal({
  challenge,
  currentUser,
  campusId,
  weeklySubmissionCount = 0,
  onClose,
  onSubmitted,
}) {
  const [caption,          setCaption]          = useState('');
  const [mediaItems,       setMediaItems]        = useState([]);
  const [mediaError,       setMediaError]        = useState(null);
  const [submitError,      setSubmitError]       = useState(null);
  const [stage,            setStage]             = useState(null);
  const [success,          setSuccess]           = useState(false);
  const [closing,          setClosing]           = useState(false);
  const [detailCollapsed,  setDetailCollapsed]   = useState(true);

  const fileInputRef = useRef(null);
  const overlayRef   = useRef(null);
  const isMobile     = useIsMobile();

  const userProfile = useFirestoreProfile(currentUser);

  const isSubmitting = !!stage;

  const freqLimit     = parseFrequencyLimit(challenge?.frequency);
  const freqUsed      = Math.min(weeklySubmissionCount, freqLimit ?? Infinity);
  const freqExhausted = freqLimit !== null && freqUsed >= freqLimit;

  const canSubmit = !isSubmitting && mediaItems.length > 0 && !freqExhausted && userProfile.ready;

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !isSubmitting) handleClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [isSubmitting]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => { mediaItems.forEach(m => URL.revokeObjectURL(m.previewUrl)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose, isSubmitting]);

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) handleClose();
  };

  // ── File handling ─────────────────────────────────────────────────────────
  const addFiles = useCallback(async (files) => {
    setMediaError(null);
    const incoming = Array.from(files);
    for (const file of incoming) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isImage && !isVideo) { setMediaError('Only images and videos are allowed.'); return; }
      if (isImage && file.size > IMAGE_MAX_BYTES) { setMediaError('Image exceeds 50 MB.'); return; }
      if (isVideo && file.size > VIDEO_MAX_BYTES) { setMediaError('Video exceeds 50 MB.'); return; }

      if (isVideo) {
        const duration = await new Promise(resolve => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration); };
          v.onerror = () => { URL.revokeObjectURL(v.src); resolve(0); };
          v.src = URL.createObjectURL(file);
        });
        if (isFinite(duration) && duration > MAX_VIDEO_SECS) {
          setMediaError(`Video must be ${MAX_VIDEO_SECS} seconds or shorter.`);
          return;
        }
      }

      const previewUrl = URL.createObjectURL(file);
      setMediaItems(prev => [...prev, { file, previewUrl }]);
    }
  }, []);

  const removeMedia = useCallback((index) => {
    setMediaItems(prev => {
      const next = [...prev];
      URL.revokeObjectURL(next[index].previewUrl);
      next.splice(index, 1);
      return next;
    });
  }, []);

  // ── Upload ────────────────────────────────────────────────────────────────
  const uploadFile = async (file) => {
    const fd = new FormData();
    fd.append('file',          file);
    fd.append('uid',           currentUser?.uid ?? 'unknown');
    fd.append('challengePost', 'true');

    const res  = await fetch('/api/moderate-media', { method: 'POST', body: fd });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error ?? 'Upload failed.');
    return {
      url:          data.url,
      publicId:     data.publicId,
      resourceType: data.resourceType,
      width:        data.width,
      height:       data.height,
      duration:     data.duration ?? null,
      mimeType:     file.type,
      fileName:     file.name,
    };
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!userProfile.ready) {
      setSubmitError('Still loading your profile — please wait a moment and try again.');
      return;
    }

    if (freqExhausted) {
      setSubmitError("You've reached your weekly submission limit for this challenge. Come back next Monday!");
      return;
    }

    if (mediaItems.length === 0) {
      setSubmitError('Please attach at least one photo or video to verify your entry.');
      return;
    }

    if (!userProfile.uid) {
      setSubmitError('Could not identify your account. Please sign out and back in.');
      return;
    }

    setSubmitError(null);

    // ── Validate ALL attached files against the challenge ──────────────────
    setStage('validating');
    const validation = await validateChallengeEntry({
      files:     mediaItems.map(m => m.file),
      caption:   caption.trim(),
      challenge: {
        name:         challenge.name,
        description:  challenge.description ?? '',
        instructions: challenge.instructions ?? '',
        tags:         challenge.tags ?? [],
      },
    });

    if (!validation.relevant) {
      setStage(null);
      setSubmitError(
        `Your entry doesn't seem to align with the challenge's core theme (instructions and description).${validation.reason ? ` — ${validation.reason}` : ''}`
      );
      return;
    }

    // ── Upload all media ──────────────────────────────────────────────────
    setStage('uploading');
    const uploadedMedia = [];
    try {
      for (const item of mediaItems) {
        const uploaded = await uploadFile(item.file);
        uploadedMedia.push(uploaded);
      }
    } catch (err) {
      setStage(null);
      setSubmitError(err.message || 'Media upload failed. Please try again.');
      return;
    }

    // ── Build user payload ─────────────────────────────────────────────────
    const resolvedFirstName = userProfile.firstName || '';
    const resolvedLastName  = userProfile.lastName  || '';
    const resolvedPhotoURL  = userProfile.photoURL  ?? null;
    const resolvedCampus    = userProfile.campus    ?? campusId ?? '';

    const entryPayload = {
      challengeId:   challenge.id,
      challengeName: challenge.name,
      campusId:      campusId,
      caption:       caption.trim(),
      mediaItems:    uploadedMedia,
      user: {
        uid:       userProfile.uid,
        firstName: resolvedFirstName,
        lastName:  resolvedLastName,
        photoURL:  resolvedPhotoURL,
        campus:    resolvedCampus,
      },
      pointsAwarded: challenge.points ?? 0,
    };

    // ── Save entry ────────────────────────────────────────────────────────
    setStage('saving');
    const result = await submitChallengeEntry(entryPayload);
    if (result.error) {
      setStage(null);
      setSubmitError(result.error);
      return;
    }

    // ── Award points and trigger badge modal on rank-up ────────────────────
    if (currentUser?.uid && (challenge.points ?? 0) > 0) {
      try {
        const awardResult = await awardPoints(
          currentUser.uid,
          'CHALLENGE_SUBMISSION',
          challenge.points,
        );
        // Dispatch to the global badge modal listener in page.js.
        // handleAwardResult will run the shownBadgeIds guard and show the
        // modal only if this is a new rank the user hasn't seen before.
        dispatchAwardResult(awardResult);
      } catch (err) {
        console.warn('[EntryChallengeModal] awardPoints failed:', err.message);
      }
    }

    // ── Increment streak (qualifying interaction: challenge entry) ─────────
    // Fire-and-forget — a streak failure must never block the success flow.
    // streak_tracker deduplicates same-day calls automatically, so it is
    // safe to call this unconditionally after every successful submission.
    if (currentUser?.uid) {
      incrementStreak(currentUser.uid).catch((err) => {
        console.warn('[EntryChallengeModal] incrementStreak failed:', err.message);
      });
    }

    setStage(null);
    setSuccess(true);
    onSubmitted?.({ id: result.id, ...entryPayload });
  };

  // ── Submit button label ───────────────────────────────────────────────────
  const submitLabel = freqExhausted
    ? 'Limit Reached'
    : !userProfile.ready
      ? 'Loading profile…'
      : 'Submit Entry';

  // ── Modal shell styles ────────────────────────────────────────────────────
  const overlayStyle = {
    position: 'fixed', inset: 0, zIndex: 9998,
    background: 'rgba(0,0,0,0.58)', backdropFilter: 'blur(6px)',
    display: 'flex',
    alignItems: isMobile ? 'flex-end' : 'center',
    justifyContent: 'center',
    padding: isMobile ? 0 : '1rem',
    animation: closing ? 'ecmFadeOut 0.22s ease forwards' : 'ecmFadeIn 0.22s ease forwards',
  };

  const modalStyle = isMobile ? {
    background: 'var(--card-bg)',
    border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
    boxShadow: '0 -8px 48px rgba(0,0,0,0.3)',
    width: '100%', maxWidth: '100%',
    height: '95dvh', maxHeight: '95dvh',
    display: 'flex', flexDirection: 'column',
    overflow: 'hidden', position: 'relative',
    animation: closing ? 'ecmMobileSlideOut 0.22s ease forwards' : 'ecmMobileSlideIn 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards',
  } : {
    background: 'var(--card-bg)',
    border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl)',
    boxShadow: 'var(--card-shadow-hover, 0 24px 64px rgba(0,0,0,0.35))',
    width: '100%', maxWidth: 880, maxHeight: '92vh',
    display: 'flex', flexDirection: 'column',
    overflow: 'hidden', position: 'relative',
    animation: closing ? 'ecmSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'ecmSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
  };

  return createPortal(
    <div ref={overlayRef} onClick={handleOverlayClick} style={overlayStyle}>
      <div style={modalStyle}>

        {isSubmitting && <Spinner stage={stage} />}

        {/* Mobile drag handle */}
        {isMobile && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '0.65rem', paddingBottom: '0.1rem', flexShrink: 0 }}>
            <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--card-border)' }} />
          </div>
        )}

        {/* ── Header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: isMobile ? '0.6rem 1rem 0.6rem' : '1.1rem 1.5rem',
          borderBottom: '1.5px solid var(--card-border)', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: 0, marginRight: '0.75rem' }}>
            <h2 style={{
              margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
              fontSize: isMobile ? '0.95rem' : 'clamp(1rem, 2.5vw, 1.2rem)',
              color: 'var(--brand-primary)', letterSpacing: '-0.01em', lineHeight: 1.2,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {challenge.name}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                Submit your entry for this challenge
              </p>
              {freqLimit && (
                <WeeklyMeter used={freqUsed} limit={freqLimit} compact />
              )}
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isSubmitting}
            style={{
              width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
              background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)',
              display: 'grid', placeItems: 'center',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              color: 'var(--text-muted)', opacity: isSubmitting ? 0.4 : 1,
              transition: 'background 0.15s, color 0.15s',
              WebkitTapHighlightColor: 'transparent',
            }}
            onMouseEnter={e => { if (!isSubmitting) { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.color = '#fff'; } }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* ── Body ── */}
        {success ? (
          <SuccessCard challenge={challenge} onClose={handleClose} />
        ) : isMobile ? (
          /* ── MOBILE ── */
          <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
            <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

              <ChallengeDetailPanel
                challenge={challenge}
                collapsed={detailCollapsed}
                onToggle={() => setDetailCollapsed(p => !p)}
                isMobile={true}
              />

              {freqLimit && <WeeklyMeter used={freqUsed} limit={freqLimit} />}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  Your Caption
                </label>
                <textarea
                  value={caption}
                  onChange={e => { setCaption(e.target.value); if (submitError) setSubmitError(null); }}
                  placeholder={`Describe what you did for the "${challenge.name}" challenge…`}
                  rows={3}
                  disabled={freqExhausted}
                  style={{
                    width: '100%', boxSizing: 'border-box', resize: 'none',
                    fontFamily: 'var(--font-body)', fontSize: '0.88rem',
                    color: 'var(--text-primary)', background: freqExhausted ? 'var(--surface-alt)' : 'var(--card-bg)',
                    border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
                    padding: '0.7rem 0.85rem', outline: 'none', lineHeight: 1.6,
                    scrollbarWidth: 'none', WebkitAppearance: 'none',
                    opacity: freqExhausted ? 0.5 : 1,
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  Attach Media <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  Photos or videos verified against this challenge (max {MAX_VIDEO_SECS}s per video).
                </p>

                {mediaItems.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    {mediaItems.map((item, i) => (
                      <MediaPreviewItem key={i} item={item} index={i} onRemove={removeMedia} isMobile={true} />
                    ))}
                  </div>
                )}

                {!freqExhausted && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      gap: '0.5rem', width: '100%', padding: '0.8rem',
                      background: 'rgba(var(--brand-primary-rgb,77,184,154),0.07)',
                      border: '1.5px dashed rgba(var(--brand-primary-rgb,77,184,154),0.5)',
                      borderRadius: 'var(--radius-md)', cursor: 'pointer',
                      fontFamily: 'var(--font-body)', fontWeight: 700,
                      fontSize: '0.85rem', color: 'var(--brand-primary)',
                      minHeight: 52, WebkitTapHighlightColor: 'transparent',
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                    {mediaItems.length > 0 ? 'Add more media' : 'Add photo or video'}
                  </button>
                )}

                <input
                  ref={fileInputRef} type="file" accept="image/*,video/*" multiple
                  style={{ display: 'none' }}
                  onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }}
                />
              </div>

              {!freqExhausted && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.06)', border: '1.5px solid rgba(var(--brand-primary-rgb,77,184,154),0.25)', borderRadius: 'var(--radius-md)', padding: '0.6rem 0.75rem' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }}>
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                  </svg>
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--brand-primary)', flex: 1, lineHeight: 1.4 }}>
                    All attached photos and videos will be reviewed against the challenge guidelines before being posted.
                  </p>
                </div>
              )}

              {mediaError  && <ErrorBanner message={mediaError}  onDismiss={() => setMediaError(null)}  />}
              {submitError && <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />}

              {challenge.points > 0 && !freqExhausted && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                  </svg>
                  You will earn <strong style={{ color: 'var(--brand-primary)', marginLeft: 2, marginRight: 2 }}>{challenge.points} CP</strong> upon approval.
                </div>
              )}

              <div style={{ height: '0.5rem' }} />
            </div>
          </div>
        ) : (
          /* ── DESKTOP ── */
          <div style={{
            flex: 1, overflowY: 'auto', scrollbarWidth: 'thin',
            scrollbarColor: 'var(--card-border) transparent',
            display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr)', gap: 0,
          }}>
            {/* LEFT — Challenge details */}
            <div style={{ borderRight: '1.5px solid var(--card-border)', padding: '1.25rem 1.35rem', overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'var(--card-border) transparent' }}>
              <ChallengeDetailPanel challenge={challenge} isMobile={false} />
            </div>

            {/* RIGHT — Contribution form */}
            <div style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

              {freqLimit && <WeeklyMeter used={freqUsed} limit={freqLimit} />}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  Your Caption
                </label>
                <textarea
                  value={caption}
                  onChange={e => { setCaption(e.target.value); if (submitError) setSubmitError(null); }}
                  placeholder={`Describe what you did for the "${challenge.name}" challenge…`}
                  rows={4}
                  disabled={freqExhausted}
                  style={{
                    width: '100%', boxSizing: 'border-box', resize: 'none',
                    fontFamily: 'var(--font-body)', fontSize: '0.82rem',
                    color: 'var(--text-primary)', background: freqExhausted ? 'var(--surface-alt)' : 'var(--card-bg)',
                    border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
                    padding: '0.65rem 0.8rem', outline: 'none', lineHeight: 1.6, scrollbarWidth: 'none',
                    opacity: freqExhausted ? 0.5 : 1,
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  Attach Media <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  Photos or videos verified against this challenge (max {MAX_VIDEO_SECS}s per video).
                </p>

                {mediaItems.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.1rem' }}>
                    {mediaItems.map((item, i) => (
                      <MediaPreviewItem key={i} item={item} index={i} onRemove={removeMedia} isMobile={false} />
                    ))}
                  </div>
                )}

                {!freqExhausted && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      gap: '0.5rem', width: '100%', padding: '0.65rem',
                      background: 'rgba(var(--brand-primary-rgb,77,184,154),0.07)',
                      border: '1.5px dashed rgba(var(--brand-primary-rgb,77,184,154),0.5)',
                      borderRadius: 'var(--radius-md)', cursor: 'pointer',
                      fontFamily: 'var(--font-body)', fontWeight: 700,
                      fontSize: '0.8rem', color: 'var(--brand-primary)',
                      transition: 'background 0.15s, border-color 0.15s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(var(--brand-primary-rgb,77,184,154),0.12)'; e.currentTarget.style.borderColor = 'var(--brand-primary)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(var(--brand-primary-rgb,77,184,154),0.07)'; e.currentTarget.style.borderColor = 'rgba(var(--brand-primary-rgb,77,184,154),0.5)'; }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                    {mediaItems.length > 0 ? 'Add more media' : 'Add photo or video'}
                  </button>
                )}

                <input
                  ref={fileInputRef} type="file" accept="image/*,video/*" multiple
                  style={{ display: 'none' }}
                  onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }}
                />
              </div>

              {!freqExhausted && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.06)', border: '1.5px solid rgba(var(--brand-primary-rgb,77,184,154),0.25)', borderRadius: 'var(--radius-md)', padding: '0.55rem 0.7rem' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                  </svg>
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--brand-primary)', flex: 1, lineHeight: 1.4 }}>
                    All attached photos and videos will be reviewed against the challenge guidelines before being accepted and posted.
                  </p>
                </div>
              )}

              {mediaError  && <ErrorBanner message={mediaError}  onDismiss={() => setMediaError(null)}  />}
              {submitError && <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />}

              {challenge.points > 0 && !freqExhausted && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 'auto' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                  </svg>
                  You will earn <strong style={{ color: 'var(--brand-primary)', marginLeft: 2, marginRight: 2 }}>{challenge.points} CP</strong> upon approval.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Footer ── */}
        {!success && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
            gap: '0.65rem', padding: isMobile ? '0.85rem 1rem' : '0.9rem 1.5rem',
            borderTop: '1.5px solid var(--card-border)', flexShrink: 0,
            background: 'var(--card-bg)',
          }}>
            <button
              onClick={handleClose}
              disabled={isSubmitting}
              style={{
                padding: isMobile ? '0.6rem 1rem' : '0.52rem 1.1rem',
                background: 'transparent', border: '1.5px solid var(--card-border)',
                borderRadius: 'var(--radius-md)',
                fontFamily: 'var(--font-body)', fontWeight: 600,
                fontSize: '0.85rem', color: 'var(--text-muted)',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.5 : 1,
                minHeight: isMobile ? 48 : 40,
                transition: 'border-color 0.15s, color 0.15s',
                WebkitTapHighlightColor: 'transparent',
              }}
              onMouseEnter={e => { if (!isSubmitting) { e.currentTarget.style.borderColor = 'var(--brand-primary)'; e.currentTarget.style.color = 'var(--brand-primary)'; } }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--card-border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              title={
                freqExhausted        ? 'Weekly limit reached — come back next Monday'
                : !userProfile.ready ? 'Loading your profile…'
                : undefined
              }
              style={{
                padding: isMobile ? '0.6rem 1.5rem' : '0.55rem 1.5rem',
                background: canSubmit ? 'var(--brand-primary)' : 'var(--surface-alt)',
                border: `2px solid ${canSubmit ? 'var(--brand-primary)' : 'var(--card-border)'}`,
                borderRadius: 'var(--radius-md)',
                fontFamily: 'var(--font-display)', fontWeight: 700,
                fontSize: '0.92rem',
                color: canSubmit ? 'var(--text-inverse)' : 'var(--text-muted)',
                cursor: !canSubmit ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.8 : 1,
                minHeight: isMobile ? 48 : 40,
                transition: 'background 0.15s, opacity 0.15s, transform 0.15s',
                WebkitTapHighlightColor: 'transparent',
                flex: isMobile ? 1 : 'none',
              }}
              onMouseEnter={e => { if (canSubmit) { e.currentTarget.style.transform = 'translateY(-1px)'; } }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              {submitLabel}
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes ecmFadeIn         { from { opacity:0 } to { opacity:1 } }
        @keyframes ecmFadeOut        { from { opacity:1 } to { opacity:0 } }
        @keyframes ecmSlideIn        { from { opacity:0; transform:scale(0.95) translateY(16px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes ecmSlideOut       { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.95) translateY(10px); } }
        @keyframes ecmMobileSlideIn  { from { opacity:0; transform:translateY(40px); } to { opacity:1; transform:translateY(0); } }
        @keyframes ecmMobileSlideOut { from { opacity:1; transform:translateY(0); } to { opacity:0; transform:translateY(40px); } }
        @keyframes ecmSpin           { to { transform:rotate(360deg); } }
        @keyframes ecmSuccessIn {
          from { opacity:0; transform:scale(0.92) translateY(12px); }
          to   { opacity:1; transform:scale(1)    translateY(0); }
        }
      `}</style>
    </div>,
    document.body
  );
}