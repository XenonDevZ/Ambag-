'use client';

/**
 * user_profile_component.jsx
 * Path: app/components/profile_page_components/user_profile_component.jsx
 *
 * Points wiring: post creation points are awarded ONLY inside
 * contributions_component.jsx → handleSubmit, immediately after addDoc succeeds.
 * YourContributions does NOT award points — it is display-only.
 *
 * Sub-rank display:
 *   - Badge strip / carousel shows the 6 major-tier badges (locked/unlocked)
 *     with the user's current sub-rank label underneath (e.g. "Advocate I").
 *   - PointsProgressBar shows current sub-rank → next sub-rank (when within
 *     the same major tier) OR current sub-rank → next major tier badge (when
 *     the next step is a tier promotion).
 *
 * Account actions:
 *   - Delete Account  → confirmation modal (with password re-auth) → deleteAccount(uid, password, router)
 *   - Deactivate      → "coming soon" modal (Phase 2, wired but not yet implemented)
 *
 * Profile picture upload:
 *   - File is read as base64 and sent to /api/validate-profile BEFORE
 *     uploading to Cloudinary. If moderation rejects it, the upload is
 *     aborted and an error is shown to the user.
 *
 * Streak wiring:
 *   - getStreakInfo(uid) is called on mount (and whenever uid changes) to
 *     hydrate live streak data: { streaks, stage, isActiveToday }.
 *   - BadgesAndStreaks receives streakStage (StreakStage object) and
 *     isActiveToday so the streak card renders the correct stage badge image,
 *     stage label, and an "active today" indicator dot.
 *   - incrementStreak is NOT called here — it is called in qualifying
 *     interaction components (contributions_component, story, challenge).
 */

import { useState, useEffect, useRef } from 'react';
import { createPortal }                from 'react-dom';
import { useRouter }                   from 'next/navigation';
import Image from 'next/image';
import { useCurrentUser }        from '@/app/lib/user_info';
import { updateProfilePicture }  from '@/app/lib/firebase';
import { db }                    from '@/app/lib/firebase';
import {
  STATUS_TIERS,
  getCurrentSubRank,
  getNextSubRank,
  getSubRankProgressPercent,
  getPointsToNextSubRank,
  isTierPromotion,
  getCurrentTier,
} from '@/app/utils/pointing_system';
import {
  getStreakInfo,
  getStreakStage,
  STREAK_STAGES,
} from '@/app/utils/streak_tracker';
import { deleteAccount }         from '@/app/lib/account_settings';
import UserAvatar  from '@/app/components/shared/user_avatar';
import { usePosts, deletePost }  from '@/app/utils/posts_info';
import PostCard from '@/app/components/feed_page_components/post_card_component';
import StreakDetailsModal from './streak_details_modal';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  where,
} from 'firebase/firestore';

// ─── Eye icons ────────────────────────────────────────────────────────────────
const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);
const EyeOffIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
    <line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
);

// ─── Relative time hook ───────────────────────────────────────────────────────
function useRelativeTime(date) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    function compute() {
      const diff = Date.now() - new Date(date).getTime();
      const m = Math.floor(diff / 60000);
      if (m < 1)  return 'just now';
      if (m < 60) return `${m}m ago`;
      const h = Math.floor(m / 60);
      if (h < 24) return `${h}h ago`;
      return `${Math.floor(h / 24)}d ago`;
    }
    setLabel(compute());
    const id = setInterval(() => setLabel(compute()), 60000);
    return () => clearInterval(id);
  }, [date]);
  return label;
}

// ─── Live streak hook ─────────────────────────────────────────────────────────
/**
 * Reads current streak data from Firestore (read-only).
 * Falls back to values already present on the user document while loading.
 *
 * @param {string|null} uid
 * @param {number} fallbackStreaks  - user.streaks from Firestore user doc
 * @returns {{ streaks: number, stage: StreakStage, isActiveToday: boolean, loading: boolean }}
 */
function useLiveStreakInfo(uid, fallbackStreaks = 0) {
  const [info, setInfo] = useState({
    streaks:      fallbackStreaks,
    stage:        getStreakStage(fallbackStreaks),
    isActiveToday: false,
    loading:      true,
  });

  useEffect(() => {
    if (!uid) {
      setInfo({ streaks: 0, stage: STREAK_STAGES[0], isActiveToday: false, loading: false });
      return;
    }
    let cancelled = false;
    getStreakInfo(uid).then((result) => {
      if (!cancelled) {
        setInfo({
          streaks:      result.streaks,
          stage:        result.stage,
          isActiveToday: result.isActiveToday,
          loading:      false,
        });
      }
    });
    return () => { cancelled = true; };
  }, [uid]);

  return info;
}

// ─── Delete Confirmation Modal ────────────────────────────────────────────────
function DeleteConfirmModal({ onConfirm, onCancel, loading, error }) {
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !loading) onCancel(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [loading, onCancel]);

  return createPortal(
    <div
      onClick={(e) => { if (e.target === e.currentTarget && !loading) onCancel(); }}
      style={{
        position:       'fixed',
        inset:          0,
        zIndex:         9999,
        display:        'grid',
        placeItems:     'center',
        padding:        '1rem',
        background:     'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        animation:      'modalOverlayIn 0.18s ease',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        style={{
          background:    'var(--card-bg)',
          border:        '1.5px solid var(--card-border)',
          borderRadius:  'var(--radius-lg)',
          boxShadow:     '0 24px 64px rgba(0,0,0,0.3)',
          padding:       '2rem',
          width:         '100%',
          maxWidth:      '420px',
          display:       'flex',
          flexDirection: 'column',
          gap:           '1.25rem',
          animation:     'modalCardIn 0.22s cubic-bezier(0.34,1.4,0.64,1)',
        }}
      >
        <div style={{
          width:        48,
          height:       48,
          borderRadius: '50%',
          background:   'rgba(239,68,68,0.12)',
          border:       '1.5px solid rgba(239,68,68,0.3)',
          display:      'grid',
          placeItems:   'center',
          flexShrink:   0,
          alignSelf:    'flex-start',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
            stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/>
            <path d="M9 6V4h6v2"/>
          </svg>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <h2
            id="delete-modal-title"
            style={{
              fontFamily:    'var(--font-display)',
              fontSize:      '1.1rem',
              fontWeight:    800,
              color:         'var(--text-primary)',
              margin:        0,
              letterSpacing: '0.01em',
              lineHeight:    1.3,
            }}
          >
            Delete your Ambag+ account?
          </h2>
          <p style={{
            fontFamily: 'var(--font-body)',
            fontSize:   '0.875rem',
            color:      'var(--text-muted)',
            margin:     0,
            lineHeight: 1.65,
          }}>
            This action{' '}
            <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
              cannot be undone
            </strong>{' '}
            and erases all your data permanently. Enter your password to confirm.
          </p>
        </div>

        <div style={{ position: 'relative' }}>
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && password && !loading) onConfirm(password); }}
            disabled={loading}
            autoComplete="current-password"
            style={{
              width:       '100%',
              padding:     '0.7rem 2.75rem 0.7rem 0.9rem',
              borderRadius: 'var(--radius-sm)',
              border:      `1.5px solid ${error ? '#ef4444' : 'var(--card-border)'}`,
              background:  'var(--surface)',
              color:       'var(--text-primary)',
              fontFamily:  'var(--font-body)',
              fontSize:    '0.9rem',
              outline:     'none',
              boxSizing:   'border-box',
              opacity:     loading ? 0.6 : 1,
              transition:  'border-color 0.15s',
            }}
            onFocus={(e)  => { if (!error) e.target.style.borderColor = '#ef4444'; }}
            onBlur={(e)   => { if (!error) e.target.style.borderColor = 'var(--card-border)'; }}
          />
          <button
            type="button"
            onClick={() => setShowPassword(v => !v)}
            disabled={loading}
            tabIndex={-1}
            style={{
              position:   'absolute',
              right:      '0.75rem',
              top:        '50%',
              transform:  'translateY(-50%)',
              background: 'none',
              border:     'none',
              cursor:     loading ? 'not-allowed' : 'pointer',
              color:      'var(--text-muted)',
              display:    'flex',
              alignItems: 'center',
              padding:    '0.2rem',
            }}
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>

        {error && (
          <p style={{
            fontFamily:  'var(--font-body)',
            fontSize:    '0.8rem',
            color:       '#ef4444',
            margin:      '-0.5rem 0 0',
            lineHeight:  1.4,
          }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            disabled={loading}
            style={{
              background:   'transparent',
              border:       '1.5px solid var(--card-border)',
              borderRadius: 'var(--radius-pill)',
              padding:      '0.6rem 1.25rem',
              fontFamily:   'var(--font-body)',
              fontWeight:   700,
              fontSize:     '0.85rem',
              color:        'var(--text-muted)',
              cursor:       loading ? 'not-allowed' : 'pointer',
              opacity:      loading ? 0.5 : 1,
              transition:   'border-color 0.15s, color 0.15s',
              flexShrink:   0,
            }}
            onMouseEnter={e => { if (!loading) { e.currentTarget.style.borderColor = 'var(--border-strong)'; e.currentTarget.style.color = 'var(--text-primary)'; } }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--card-border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
          >
            Cancel
          </button>

          <button
            onClick={() => { if (password) onConfirm(password); }}
            disabled={loading || !password}
            style={{
              background:   (loading || !password) ? 'rgba(239,68,68,0.5)' : 'linear-gradient(135deg, #ef4444, #b91c1c)',
              border:       'none',
              borderRadius: 'var(--radius-pill)',
              padding:      '0.6rem 1.25rem',
              fontFamily:   'var(--font-body)',
              fontWeight:   700,
              fontSize:     '0.85rem',
              color:        '#fff',
              cursor:       (loading || !password) ? 'not-allowed' : 'pointer',
              boxShadow:    '0 2px 10px rgba(239,68,68,0.3)',
              transition:   'opacity 0.15s, transform 0.15s',
              display:      'flex',
              alignItems:   'center',
              gap:          '0.4rem',
              flexShrink:   0,
            }}
            onMouseEnter={e => { if (!loading && password) e.currentTarget.style.opacity = '0.88'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
          >
            {loading ? (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                  style={{ animation: 'spinIcon 0.8s linear infinite' }}>
                  <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                </svg>
                Deleting…
              </>
            ) : (
              'Yes, delete my account'
            )}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes modalOverlayIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes modalCardIn {
          from { opacity: 0; transform: scale(0.9) translateY(12px); }
          to   { opacity: 1; transform: scale(1)   translateY(0);    }
        }
        @keyframes spinIcon {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>,
    document.body
  );
}

// ─── Deactivate Coming Soon Modal ─────────────────────────────────────────────
function DeactivateComingSoonModal({ onClose }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return createPortal(
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position:       'fixed',
        inset:          0,
        zIndex:         9999,
        display:        'grid',
        placeItems:     'center',
        padding:        '1rem',
        background:     'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        animation:      'modalOverlayIn 0.18s ease',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-modal-title"
        style={{
          background:    'var(--card-bg)',
          border:        '1.5px solid var(--card-border)',
          borderRadius:  'var(--radius-lg)',
          boxShadow:     '0 24px 64px rgba(0,0,0,0.3)',
          padding:       '2rem',
          width:         '100%',
          maxWidth:      '380px',
          display:       'flex',
          flexDirection: 'column',
          alignItems:    'center',
          gap:           '1.25rem',
          textAlign:     'center',
          animation:     'modalCardIn 0.22s cubic-bezier(0.34,1.4,0.64,1)',
        }}
      >
        {/* Icon */}
        <div style={{
          width:        52,
          height:       52,
          borderRadius: '50%',
          background:   'rgba(249,115,22,0.12)',
          border:       '1.5px solid rgba(249,115,22,0.3)',
          display:      'grid',
          placeItems:   'center',
          flexShrink:   0,
        }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
            stroke="#f97316" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>

        {/* Text */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <h2
            id="deactivate-modal-title"
            style={{
              fontFamily:    'var(--font-display)',
              fontSize:      '1.1rem',
              fontWeight:    800,
              color:         'var(--text-primary)',
              margin:        0,
              letterSpacing: '0.01em',
            }}
          >
            Deactivate account feature coming soon!
          </h2>
          <p style={{
            fontFamily: 'var(--font-body)',
            fontSize:   '0.875rem',
            color:      'var(--text-muted)',
            margin:     0,
            lineHeight: 1.65,
          }}>
            We're working on this feature. Check back soon!
          </p>
        </div>

        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            background:   'linear-gradient(135deg, #f97316, #ea580c)',
            border:       'none',
            borderRadius: 'var(--radius-pill)',
            padding:      '0.6rem 1.75rem',
            fontFamily:   'var(--font-body)',
            fontWeight:   700,
            fontSize:     '0.85rem',
            color:        '#fff',
            cursor:       'pointer',
            boxShadow:    '0 2px 10px rgba(249,115,22,0.3)',
            transition:   'opacity 0.15s, transform 0.15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1';    e.currentTarget.style.transform = 'scale(1)';    }}
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  );
}

// ─── Points Progress Bar ──────────────────────────────────────────────────────
function PointsProgressBar({ points, onStartContributing }) {
  const currentSubRank  = getCurrentSubRank(points);
  const nextSubRank     = getNextSubRank(points);
  const subRankProgress = getSubRankProgressPercent(points);
  const pointsToNext    = getPointsToNextSubRank(points);

  const currentTier = getCurrentTier(points);

  const nextIsPromotion = nextSubRank ? isTierPromotion(currentSubRank, nextSubRank) : false;

  const nextTierObj = nextIsPromotion
    ? STATUS_TIERS.find(t => t.id === nextSubRank?.tierId) ?? null
    : currentTier;

  return (
    <div style={{ background: 'var(--card-bg)', border: '2px solid var(--card-border)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>

      <div style={{ flex: '0 0 60%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2rem', padding: '1rem 2rem 0.25rem' }}>

        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem' }}>
          <div style={{ width: 130, height: 130, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: `3px solid ${currentTier.tierColor}`, boxShadow: `0 0 20px ${currentTier.tierColor}55`, margin: '0 auto' }}>
            <Image src={currentTier.src} alt={currentTier.label} width={130} height={130} style={{ objectFit: 'contain' }} />
          </div>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--brand-primary)', fontWeight: 700, lineHeight: 1.1 }}>
            {currentTier.label}
          </span>
          <span style={{
            fontFamily:   'var(--font-body)',
            fontSize:     '0.72rem',
            fontWeight:   700,
            color:        currentTier.tierColor,
            background:   `${currentTier.tierColor}18`,
            border:       `1px solid ${currentTier.tierColor}44`,
            borderRadius: '999px',
            padding:      '0.15rem 0.55rem',
            lineHeight:   1.4,
          }}>
            {currentSubRank.label}
          </span>
        </div>

        <svg width="40" height="18" viewBox="0 0 40 18" fill="none">
          <path d="M0 9h36M28 2l8 7-8 7" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>

        {nextSubRank && nextTierObj ? (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', opacity: 0.45 }}>
            <div style={{ width: 130, height: 130, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '2px solid var(--border)', margin: '0 auto', filter: nextIsPromotion ? 'grayscale(0.6)' : 'grayscale(0.3)' }}>
              <Image src={nextTierObj.src} alt={nextTierObj.label} width={130} height={130} style={{ objectFit: 'contain' }} />
            </div>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600, lineHeight: 1.1 }}>
              {nextTierObj.label}
            </span>
            <span style={{
              fontFamily:   'var(--font-body)',
              fontSize:     '0.72rem',
              fontWeight:   700,
              color:        'var(--text-muted)',
              background:   'var(--surface-alt)',
              border:       '1px solid var(--border)',
              borderRadius: '999px',
              padding:      '0.15rem 0.55rem',
              lineHeight:   1.4,
            }}>
              {nextSubRank.label}
            </span>
          </div>
        ) : (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem', opacity: 0.45 }}>
            <div style={{ width: 130, height: 130, borderRadius: 'var(--radius-md)', border: '2px solid var(--border)', margin: '0 auto', display: 'grid', placeItems: 'center', background: 'var(--surface-alt)', fontSize: '2.5rem' }}>🎖️</div>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Max Level!</span>
          </div>
        )}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 2rem 1.5rem', gap: '0.6rem' }}>
        <div style={{ height: '12px', borderRadius: '999px', background: 'var(--surface-alt)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${subRankProgress}%`, borderRadius: '999px', background: 'linear-gradient(90deg, var(--brand-primary), var(--brand-accent))', transition: 'width 0.7s cubic-bezier(.4,0,.2,1)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          <span>{points.toLocaleString()} / {nextSubRank ? nextSubRank.minPoints.toLocaleString() : points.toLocaleString()} pts</span>
          {nextSubRank && <span>{pointsToNext.toLocaleString()}+ Points to go!</span>}
        </div>
        <button
          onClick={onStartContributing}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%', background: 'var(--brand-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.8rem 1rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '1rem', cursor: 'pointer', transition: 'opacity 0.15s, transform 0.15s' }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1';    e.currentTarget.style.transform = 'scale(1)';    }}
        >
          Start Contributing
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
          </svg>
        </button>
      </div>
    </div>
  );
}

// ─── Badges & Streaks ─────────────────────────────────────────────────────────
/**
 * @param {Object}      props
 * @param {number}      props.tierIndex       - index of the user's current tier in STATUS_TIERS
 * @param {number}      props.streaks         - current streak day count (live, from useLiveStreakInfo)
 * @param {import('@/app/utils/streak_tracker').StreakStage} props.streakStage
 *   - full stage object from streak_tracker (stage, label, src, accentColor, description)
 * @param {boolean}     props.isActiveToday   - whether the user already streaked today
 * @param {React.Ref}   props.profileCardRef  - ref to the profile card for height sync
 * @param {number}      props.points          - user's current points (for sub-rank label)
 */
function BadgesAndStreaks({ tierIndex, streaks, streakStage, isActiveToday, profileCardRef, points }) {
  const scrollRef  = useRef(null);
  const isDragging = useRef(false);
  const earned     = STATUS_TIERS.slice(0, tierIndex + 1);
  const locked     = STATUS_TIERS.slice(tierIndex + 1);
  const [cardHeight, setCardHeight] = useState(null);
  const [showStreakModal, setShowStreakModal] = useState(false);

  const currentSubRank = getCurrentSubRank(points);

  useEffect(() => {
    if (!profileCardRef?.current) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (window.innerWidth >= 640) setCardHeight(entry.contentRect.height + 4);
        else setCardHeight(null);
      }
    });
    observer.observe(profileCardRef.current);
    const handleResize = () => {
      if (window.innerWidth < 640) setCardHeight(null);
      else if (profileCardRef.current) setCardHeight(profileCardRef.current.getBoundingClientRect().height + 4);
    };
    window.addEventListener('resize', handleResize);
    return () => { observer.disconnect(); window.removeEventListener('resize', handleResize); };
  }, [profileCardRef]);

  const lockedCount = locked.length;

  // Resolve stage display values — fall back to stage 1 if streakStage is undefined
  const stage         = streakStage ?? STREAK_STAGES[0];
  const stageAccent   = stage.accentColor ?? '#f97316';

  return (
    <div style={{ background: 'var(--card-bg)', border: '2px solid var(--card-border)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden', height: cardHeight ? `${cardHeight}px` : 'auto' }}>
      <div style={{ padding: '1.25rem 1.5rem 0.75rem', flexShrink: 0 }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', color: 'var(--text-primary)', margin: 0, letterSpacing: '0.04em' }}>My Badges &amp; Perks</h3>
      </div>

      <div
        ref={scrollRef}
        style={{ flex: '0 0 60%', display: 'flex', gap: '0.85rem', overflowX: 'auto', paddingLeft: '1.5rem', paddingRight: '1.5rem', paddingBottom: '0.5rem', paddingTop: '0.25rem', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', cursor: 'grab', userSelect: 'none', alignItems: 'stretch' }}
        onMouseDown={(e) => {
          isDragging.current = true;
          const el = scrollRef.current;
          const startX = e.pageX - el.offsetLeft;
          const sl = el.scrollLeft;
          el.style.cursor = 'grabbing';
          const onMove = (ev) => { if (!isDragging.current) return; el.scrollLeft = sl - (ev.pageX - el.offsetLeft - startX); };
          const onUp = () => { isDragging.current = false; el.style.cursor = 'grab'; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
      >

        {showStreakModal && (
          <StreakDetailsModal
            streaks={streaks}
            streakStage={streakStage}
            isActiveToday={isActiveToday}
            onClose={() => setShowStreakModal(false)}
          />
        )}
        <button
          onClick={() => setShowStreakModal(true)}
          title="View streak details"
          style={{
            flexShrink:     0,
            width:          '190px',
            background:     `linear-gradient(135deg, ${stageAccent}22, ${stageAccent}0d)`,
            border:         `1.5px solid ${stageAccent}66`,
            borderRadius:   'var(--radius-md)',
            padding:        '1.25rem 0.75rem',
            display:        'flex',
            flexDirection:  'column',
            alignItems:     'center',
            justifyContent: 'center',
            gap:            '0.5rem',
            textAlign:      'center',
            position:       'relative',
            cursor:         'pointer',
            transition:     'transform 0.18s, box-shadow 0.18s, border-color 0.18s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform   = 'scale(1.03)';
            e.currentTarget.style.boxShadow   = `0 8px 28px ${stageAccent}44`;
            e.currentTarget.style.borderColor = stageAccent;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform   = 'scale(1)';
            e.currentTarget.style.boxShadow   = 'none';
            e.currentTarget.style.borderColor = `${stageAccent}66`;
          }}
        >
          {/* Active-today indicator dot */}
          {isActiveToday && (
            <span
              title="Streak active today"
              style={{
                position:     'absolute',
                top:          '0.6rem',
                right:        '0.6rem',
                width:        10,
                height:       10,
                borderRadius: '50%',
                background:   '#22c55e',
                boxShadow:    '0 0 6px #22c55e99',
                flexShrink:   0,
              }}
            />
          )}
          {/* "View details" hint — top left */}
          <span style={{
            position:      'absolute',
            top:           '0.55rem',
            left:          '0.6rem',
            fontFamily:    'var(--font-body)',
            fontSize:      '0.55rem',
            fontWeight:    600,
            color:         `${stageAccent}99`,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
          }}>
            View details
          </span>
          {/* Stage badge image — large, no border */}
          <div style={{
            width:      160,
            height:     160,
            flexShrink: 0,
            overflow:   'visible',
            marginTop:  '0.5rem',
            animation:  'streakBulge 2.4s ease-in-out infinite',
            transformOrigin: 'center center',
          }}>
            <Image
              src={stage.src}
              alt={stage.label}
              width={160}
              height={160}
              style={{ objectFit: 'contain' }}
            />
          </div>
          {/* Day count */}
          <span style={{
            fontFamily: 'var(--font-body)',
            fontWeight: 800,
            fontSize:   '2rem',
            color:      stageAccent,
            lineHeight: 1,
          }}>
            {streaks}
          </span>
          <span style={{
            fontFamily: 'var(--font-body)',
            fontSize:   '0.75rem',
            color:      'var(--text-muted)',
            fontWeight: 600,
          }}>
            Day Streak
          </span>
          {/* Chevron hint */}
          <svg
            width="14" height="14" viewBox="0 0 24 24" fill="none"
            stroke={`${stageAccent}99`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ marginTop: '0.1rem' }}
          >
            <polyline points="9 18 15 12 9 6"/>
          </svg>
        </button>

        {earned.map((t, i) => {
          const isActiveTier = i === earned.length - 1;
          return (
            <div key={t.id} style={{ flexShrink: 0, width: '190px', background: 'linear-gradient(135deg, rgba(77,184,154,0.12), rgba(26,107,60,0.06))', border: `1.5px solid ${t.tierColor}66`, borderRadius: 'var(--radius-md)', padding: '1.25rem 0.75rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', textAlign: 'center' }}>
              <div style={{ width: 120, height: 120, borderRadius: 'var(--radius-sm)', overflow: 'hidden', boxShadow: `0 0 18px ${t.tierColor}66, 0 4px 12px rgba(0,0,0,0.12)`, flexShrink: 0 }}>
                <Image src={t.src} alt={t.label} width={120} height={120} style={{ objectFit: 'contain' }} />
              </div>
              <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--brand-primary)' }}>{t.label}</span>
              {isActiveTier ? (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, color: t.tierColor, background: `${t.tierColor}18`, border: `1px solid ${t.tierColor}44`, borderRadius: '999px', padding: '0.12rem 0.5rem', lineHeight: 1.4 }}>
                  {currentSubRank.label}
                </span>
              ) : (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>{t.description}</span>
              )}
            </div>
          );
        })}

        {locked.map(t => (
          <div key={t.id} style={{ flexShrink: 0, width: '190px', background: 'var(--surface-alt)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '1.25rem 0.75rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.55rem', textAlign: 'center', opacity: 0.38 }}>
            <div style={{ width: 120, height: 120, borderRadius: 'var(--radius-sm)', overflow: 'hidden', filter: 'grayscale(1)', flexShrink: 0 }}>
              <Image src={t.src} alt={t.label} width={120} height={120} style={{ objectFit: 'contain' }} />
            </div>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-muted)' }}>{t.label}</span>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>{t.minPoints.toLocaleString()}+ pts</span>
          </div>
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '0 1.5rem 1.25rem', gap: '0.75rem' }}>
        <div style={{ height: '1px', background: 'var(--border)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'linear-gradient(135deg, rgba(77,184,154,0.1), rgba(var(--brand-primary-rgb, 77,184,154),0.05))', border: '1px solid rgba(77,184,154,0.25)', borderRadius: 'var(--radius-md)', padding: '0.7rem 1rem' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-accent, #4DB89A))', display: 'grid', placeItems: 'center', flexShrink: 0, boxShadow: '0 2px 8px rgba(77,184,154,0.35)' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/>
              <polyline points="17 6 23 6 23 12"/>
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.15rem', lineHeight: 1.3 }}>
              {lockedCount > 0 ? `${lockedCount} badge${lockedCount > 1 ? 's' : ''} still to unlock` : 'All badges unlocked — you\'re a legend!'}
            </p>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500, color: 'var(--brand-primary)', margin: 0, lineHeight: 1.4 }}>
              {lockedCount > 0 ? 'Keep earning points to unlock new badges and perks!' : 'Thank you for being a top contributor on Ambag+.'}
            </p>
          </div>
          {lockedCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0, opacity: 0.45 }}>
              {[0, 1, 2].map(i => (
                <svg key={i} width="7" height="11" viewBox="0 0 7 11" fill="none" style={{ opacity: 1 - i * 0.25 }}>
                  <path d="M1 1l4.5 4.5L1 10" stroke="var(--brand-primary)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ))}
            </div>
          )}
        </div>
      </div>

      <style jsx>{`div::-webkit-scrollbar { display: none; }`}</style>
    </div>
  );
}

// ─── Engagement History ───────────────────────────────────────────────────────
const TYPE_META = {
  react:   { icon: '❤️',  label: 'Reacted to',   color: '#e879a0' },
  boost:   { icon: '🚀',  label: 'Boosted',       color: 'var(--brand-primary)' },
  comment: { icon: '💬',  label: 'Commented on',  color: '#6366f1' },
  share:   { icon: '🔗',  label: 'Shared',        color: '#0ea5e9' },
};

function ActivityItem({ item }) {
  const meta      = TYPE_META[item.type] ?? TYPE_META.react;
  const icon      = item.reactionEmoji ?? meta.icon;
  const timeLabel = useRelativeTime(item.createdAt?.toDate?.() ?? item.createdAt ?? new Date());

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.7rem 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ width: 34, height: 34, borderRadius: '50%', background: `${meta.color}18`, border: `1.5px solid ${meta.color}44`, display: 'grid', placeItems: 'center', flexShrink: 0, fontSize: '1rem', lineHeight: 1 }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', margin: '0 0 0.2rem', lineHeight: 1.45, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 700, color: meta.color }}>{meta.label}</span>
          {' '}
          <span style={{ fontWeight: 600 }}>{item.postAuthorName}</span>
          {'\'s post'}
        </p>
        {item.postSnippet && (
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            "{item.postSnippet}{item.postSnippet.length >= 60 ? '…' : ''}"
          </p>
        )}
      </div>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', flexShrink: 0, marginTop: '0.1rem' }}>
        {timeLabel}
      </span>
    </div>
  );
}

function EngagementHistory({ currentUser }) {
  const [items,   setItems]   = useState([]);
  const [loading, setLoading] = useState(true);
  const uid = currentUser?.uid ?? null;

  useEffect(() => {
    if (!uid) { setLoading(false); return; }
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const colRef = collection(db, 'users', uid, 'activity');
    const q = query(colRef, where('createdAt', '>=', sevenDaysAgo), orderBy('createdAt', 'desc'), limit(20));
    const unsub = onSnapshot(q, (snap) => {
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.error('[EngagementHistory] snapshot error:', err);
      setLoading(false);
    });
    return () => unsub();
  }, [uid]);

  return (
    <div style={{ background: 'var(--card-bg)', border: '2px solid var(--card-border)', borderRadius: 'var(--radius-lg)', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', flexShrink: 0 }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', color: 'var(--text-primary)', margin: 0, letterSpacing: '0.04em' }}>Engagement History</h3>
        {items.length > 0 && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>Past 7 days</span>}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'none' }}>
        {loading && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontFamily: 'var(--font-body)', fontSize: '0.82rem' }}>Loading…</div>}
        {!loading && items.length === 0 && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.65rem', padding: '1.25rem 0', height: '100%' }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--brand-accent-muted)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.65, maxWidth: '300px', margin: 0 }}>
              No engagement in the past 7 days. React, comment, boost, or share posts to get started!
            </p>
          </div>
        )}
        {!loading && items.length > 0 && <div>{items.map(item => <ActivityItem key={item.id} item={item} />)}</div>}
      </div>
      <style jsx>{`div::-webkit-scrollbar { display: none; }`}</style>
    </div>
  );
}

// ─── Your Contributions ───────────────────────────────────────────────────────
function YourContributions({ currentUser, onSwitchToFeed }) {
  const allPosts = usePosts();
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  const myPosts = allPosts.filter(post => {
    const isOwner =
      (currentUser?.uid   && post.user?.uid   && currentUser.uid   === post.user.uid) ||
      (currentUser?.email && post.user?.email && currentUser.email === post.user.email);
    const isWithinYear = post.createdAt && new Date(post.createdAt) >= oneYearAgo;
    return isOwner && isWithinYear;
  });

  const handleDelete = async (postId) => {
    try { await deletePost(postId); }
    catch (err) { console.error('[YourContributions] delete failed:', err); }
  };

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', color: 'var(--text-primary)', margin: 0, letterSpacing: '0.04em' }}>Your Contributions</h2>
            {myPosts.length > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '22px', height: '22px', padding: '0 6px', background: 'var(--brand-primary)', color: 'var(--text-inverse)', borderRadius: '999px', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, lineHeight: 1 }}>
                {myPosts.length}
              </span>
            )}
          </div>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Last 12 months</span>
        </div>
        <div style={{ height: '1.5px', background: 'var(--border)', borderRadius: '999px' }} />
      </div>

      {myPosts.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '3rem 1rem', textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--surface-alt)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}>
              <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
          </div>
          <div>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.3rem' }}>No contributions yet</p>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.6, maxWidth: '280px' }}>Posts you share within the last 12 months will appear here.</p>
          </div>
          <button
            onClick={onSwitchToFeed}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.25rem', background: 'var(--brand-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.55rem 1.1rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', transition: 'opacity 0.15s, transform 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1';    e.currentTarget.style.transform = 'scale(1)';    }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
            Make your first post
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {myPosts.map(post => <PostCard key={post.id} post={post} currentUser={currentUser} onDelete={handleDelete} />)}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function UserProfileComponent({ onSwitchToFeed }) {
  const user           = useCurrentUser();
  const router         = useRouter();
  const profileCardRef = useRef(null);
  const fileInputRef   = useRef(null);

  const [uploading,           setUploading]           = useState(false);
  const [uploadError,         setUploadError]         = useState(null);
  const [showDeleteModal,     setShowDeleteModal]     = useState(false);
  const [deleteLoading,       setDeleteLoading]       = useState(false);
  const [deleteError,         setDeleteError]         = useState(null);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);

  const firstName = user?.firstName ?? '';
  const lastName  = user?.lastName  ?? '';
  const fullName  = user ? `${firstName} ${lastName}`.trim() || user.email : '…';
  const campus    = user?.campus    ?? '';
  const role      = user?.role      ?? '';
  const points    = user?.points    ?? 0;
  const photoURL  = user?.photoURL  ?? null;
  const tier      = user?.tier      ?? STATUS_TIERS[0];
  const tierIndex = user?.tierIndex ?? 0;

  // ── Live streak data from Firestore (read-only, does not increment) ─────────
  const {
    streaks,
    stage:        streakStage,
    isActiveToday,
  } = useLiveStreakInfo(user?.uid ?? null, user?.streaks ?? 0);

  const currentSubRank = getCurrentSubRank(points);

  // ── Profile picture upload with pre-flight moderation ──────────────────────
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user?.uid) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image must be under 10 MB.');
      return;
    }

    setUploadError(null);
    setUploading(true);

    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload  = () => {
          const dataUrl = reader.result;
          const comma   = dataUrl.indexOf(',');
          resolve(comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl);
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const moderationRes = await fetch('/api/validate-profile', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ image: base64, mimeType: file.type }),
      });

      const moderationData = await moderationRes.json();

      if (!moderationData.ok) {
        setUploadError(
          moderationData.error ??
          'Selected Photo contains inappropriate content, please choose a different one.'
        );
        setUploading(false);
        e.target.value = '';
        return;
      }

      const result = await updateProfilePicture(user.uid, file);
      if (result.error) setUploadError(result.error);

    } catch (err) {
      console.error('[handleFileChange] Unexpected error:', err);
      setUploadError('Something went wrong. Please try again.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteConfirm = async (password) => {
    if (!user?.uid) return;
    setDeleteLoading(true);
    setDeleteError(null);
    const result = await deleteAccount(user.uid, password);
    if (!result.ok) {
      setDeleteLoading(false);
      setDeleteError(result.error ?? 'Something went wrong. Please try again.');
    } else {
      router.push('/landing_page');
    }
  };

  return (
    <>
      <style>{`
        .profile-outer {
          display: flex; flex-direction: column; gap: 1rem; width: 100%;
        }
        .profile-top-row {
          display: flex; gap: 1.5rem; width: 100%; align-items: flex-start; flex-wrap: wrap;
        }
        .profile-card-col { flex-shrink: 0; width: clamp(260px, 28%, 300px); }
        .badges-col       { flex: 1; min-width: 260px; }
        .profile-bottom-row {
            display: flex; gap: 1rem; align-items: stretch; width: 100%; height: 380px; overflow: hidden;
        }
        .contribution-col { flex: 0 0 70%; min-width: 0; overflow: hidden; }
        .engagement-col   { flex: 1; min-width: 0; overflow: hidden; }
        .contributions-section { width: 100%; padding-top: 0.5rem; }

        @media (max-width: 639px) {
          .profile-top-row    { flex-direction: column; flex-wrap: nowrap; gap: 1rem; }
          .profile-card-col   { width: 100%; }
          .badges-col         { width: 100%; min-width: unset; }
          .profile-bottom-row { flex-direction: column; height: auto; }
          .contribution-col   { flex: none; width: 100%; height: 380px; }
          .engagement-col     { flex: none; width: 100%; height: auto; }
        }
      `}</style>

      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileChange} />

      {showDeleteModal && (
        <DeleteConfirmModal
          loading={deleteLoading}
          error={deleteError}
          onCancel={() => { if (!deleteLoading) { setShowDeleteModal(false); setDeleteError(null); } }}
          onConfirm={handleDeleteConfirm}
        />
      )}

      {showDeactivateModal && (
        <DeactivateComingSoonModal onClose={() => setShowDeactivateModal(false)} />
      )}

      <div className="profile-outer">

        {/* ── TOP ROW ── */}
        <div className="profile-top-row">
          <div className="profile-card-col" ref={profileCardRef}>
            <div style={{ overflow: 'hidden', borderRadius: 'var(--radius-lg)', border: '2px solid var(--card-border)' }}>
              <div style={{ background: 'var(--brand-primary)', padding: '0.9rem 1.25rem' }}>
                <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', color: 'var(--text-inverse)', margin: 0, letterSpacing: '0.04em' }}>My SDG Profile</h1>
              </div>
              <div style={{ background: 'var(--card-bg)', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                  <UserAvatar photoURL={photoURL} firstName={firstName} lastName={lastName} size={96} uploading={uploading} showCamera={false} />
                  <div style={{ textAlign: 'center' }}>
                    <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fullName}</span>
                    {campus && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.15rem' }}>{campus}</span>}
                    {role && (
                      <span style={{ display: 'inline-block', marginTop: '0.35rem', background: 'rgba(77,184,154,0.15)', border: '1px solid rgba(77,184,154,0.4)', borderRadius: '999px', padding: '0.15rem 0.65rem', fontSize: '0.68rem', fontFamily: 'var(--font-body)', fontWeight: 700, color: 'var(--brand-primary)', textTransform: 'capitalize' }}>
                        {role.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>

                {uploadError && (
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#ef4444', margin: 0, lineHeight: 1.4, textAlign: 'center' }}>
                    {uploadError}
                  </p>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: `${tier.tierColor}18`, border: `1px solid ${tier.tierColor}55`, borderRadius: '999px', padding: '0.4rem 0.9rem' }}>
                    <div style={{ width: 28, height: 28, borderRadius: '4px', overflow: 'hidden', flexShrink: 0 }}>
                      <Image src={tier.src} alt={tier.label} width={28} height={28} style={{ objectFit: 'contain' }} />
                    </div>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 700, color: tier.tierColor }}>{tier.label}</span>
                  </div>
                  <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: tier.tierColor, letterSpacing: '0.02em' }}>
                    {currentSubRank.label}
                  </span>
                </div>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', background: uploading ? 'var(--brand-primary-muted, rgba(77,184,154,0.6))' : 'var(--brand-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.5rem 1.1rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', cursor: uploading ? 'not-allowed' : 'pointer', transition: 'opacity 0.15s, transform 0.15s', alignSelf: 'stretch' }}
                  onMouseEnter={e => { if (!uploading) { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; } }}
                  onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {uploading ? (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'spinIcon 0.8s linear infinite' }}>
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                      </svg>
                      Checking photo…
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                        <circle cx="12" cy="13" r="4"/>
                      </svg>
                      Upload Photo
                    </>
                  )}
                </button>

                <div style={{ height: '1px', background: 'var(--border)' }} />

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <button
                    onClick={() => setShowDeactivateModal(true)}
                    style={{ width: '100%', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: '#fff', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.65rem 1rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'opacity 0.15s, transform 0.15s', boxShadow: '0 2px 10px rgba(249,115,22,0.25)' }}
                    onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
                    onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
                  >
                    Deactivate account
                  </button>

                  <button
                    onClick={() => { setDeleteError(null); setShowDeleteModal(true); }}
                    style={{ width: '100%', background: 'linear-gradient(135deg, #ef4444, #b91c1c)', color: '#fff', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.65rem 1rem', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'opacity 0.15s, transform 0.15s', boxShadow: '0 2px 10px rgba(239,68,68,0.25)' }}
                    onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; }}
                    onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
                  >
                    Delete Account
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="badges-col">
            <BadgesAndStreaks
              tierIndex={tierIndex}
              streaks={streaks}
              streakStage={streakStage}
              isActiveToday={isActiveToday}
              profileCardRef={profileCardRef}
              points={points}
            />
          </div>
        </div>

        {/* ── BOTTOM ROW ── */}
        <div className="profile-bottom-row">
          <div className="contribution-col">
            <PointsProgressBar points={points} onStartContributing={onSwitchToFeed} />
          </div>
          <div className="engagement-col">
            <EngagementHistory currentUser={user} />
          </div>
        </div>

        {/* ── YOUR CONTRIBUTIONS SECTION ── */}
        <div className="contributions-section">
          <YourContributions currentUser={user} onSwitchToFeed={onSwitchToFeed} />
        </div>

      </div>

      <style>{`
        @keyframes spinIcon {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes streakBulge {
          0%,  100% { transform: scale(1);    }
          40%       { transform: scale(1.12); }
          55%       { transform: scale(1.06); }
          70%       { transform: scale(1.1);  }
        }
        @keyframes modalOverlayIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes modalCardIn {
          from { opacity: 0; transform: scale(0.9) translateY(12px); }
          to   { opacity: 1; transform: scale(1)   translateY(0);    }
        }
      `}</style>
    </>
  );
}