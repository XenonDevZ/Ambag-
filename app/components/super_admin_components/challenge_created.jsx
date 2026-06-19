'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import {
  pauseChallenge,
  resumeChallenge,
  archiveChallenge,
  unarchiveChallenge,
  deleteChallenge,
} from '@/app/utils/challenge_settings';
import { db } from '@/app/lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useCurrentUser } from '@/app/lib/user_info';
import { auth } from '@/app/lib/firebase';
import ChallengeDetailsModal from '@/app/components/super_admin_components/challenge_details_component';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDateRange(start, end) {
  if (!start && !end) return 'No dates set';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  const s = start ? new Date(start).toLocaleDateString('en-US', opts) : '?';
  const e = end   ? new Date(end).toLocaleDateString('en-US', opts)   : '?';
  return `${s} – ${e}`;
}

function getChallengeTimeStatus(challenge) {
  if (challenge.status === 'paused')   return 'paused';
  if (challenge.status === 'archived') return 'archived';
  if (challenge.status === 'draft')    return 'draft';

  const now   = Date.now();
  const start = challenge.startDate ? new Date(challenge.startDate).getTime() : null;
  const end   = challenge.endDate   ? new Date(challenge.endDate).getTime()   : null;

  if (end && now > end)     return 'ended';
  if (start && now < start) return 'upcoming';
  return 'active';
}

function getDaysLeft(endDate) {
  if (!endDate) return null;
  const diff = new Date(endDate).getTime() - Date.now();
  if (diff <= 0) return 'Ended';
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  return days === 1 ? '1 day left' : `${days} days left`;
}

function getRowBucket(publishedAt) {
  if (!publishedAt) return 'older';
  const now      = Date.now();
  const diffMs   = now - publishedAt;
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (diffDays <= 14)  return 'recent';
  if (diffDays <= 31)  return 'monthly';
  if (diffDays <= 365) return 'yearly';
  return 'older';
}

const DIFFICULTY_COLOR = {
  Easy:   { bg: 'rgba(34,197,94,0.18)',  text: '#22c55e' },
  Medium: { bg: 'rgba(251,191,36,0.18)', text: '#f59e0b' },
  Hard:   { bg: 'rgba(239,68,68,0.18)',  text: '#ef4444' },
};

const STATUS_BADGE = {
  active:   { label: '● Active',    bg: 'rgba(34,197,94,0.9)'    },
  upcoming: { label: '◷ Upcoming',  bg: 'rgba(99,102,241,0.9)'   },
  ended:    { label: '○ Ended',     bg: 'rgba(107,114,128,0.85)' },
  paused:   { label: '‖ Paused',    bg: 'rgba(245,158,11,0.9)'   },
  archived: { label: '⬜ Archived', bg: 'rgba(107,114,128,0.85)' },
  draft:    { label: '✎ Draft',     bg: 'rgba(167,139,250,0.9)'  },
};

const ROW_META = {
  recent:  { label: 'Recent',     sub: 'Last 14 days'     },
  monthly: { label: 'This Month', sub: '14 – 31 days ago'  },
  yearly:  { label: 'Past Year',  sub: '1 – 12 months ago' },
  older:   { label: 'Older',      sub: 'Over a year ago'   },
};

// ── Delete Confirm Modal ──────────────────────────────────────────────────────
function DeleteConfirmModal({ challengeName, onConfirm, onCancel, loading }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onCancel]);

  return createPortal(
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 99999,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem', animation: 'dcFadeIn 0.15s ease',
      }}
    >
      <div style={{
        background: 'var(--card-bg)',
        border: '1.5px solid rgba(239,68,68,0.4)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        padding: '1.75rem 2rem',
        maxWidth: 420, width: '100%',
        animation: 'dcSlideUp 0.18s cubic-bezier(.34,1.4,.64,1)',
        display: 'flex', flexDirection: 'column', gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
          <div style={{
            flexShrink: 0, width: 40, height: 40, borderRadius: '50%',
            background: 'rgba(239,68,68,0.12)', border: '1.5px solid rgba(239,68,68,0.3)',
            display: 'grid', placeItems: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
            </svg>
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
              Delete Draft?
            </p>
            <p style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Permanently delete <strong style={{ color: 'var(--text-primary)' }}>"{challengeName}"</strong>?
              This cannot be undone.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: '0.5rem 1.1rem',
              background: 'var(--surface-alt)',
              border: '1.5px solid var(--card-border)',
              borderRadius: 'var(--radius-pill)',
              fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: '0.8rem',
              color: 'var(--text-primary)', cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.5 : 1,
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            style={{
              padding: '0.5rem 1.1rem',
              background: loading ? 'rgba(239,68,68,0.5)' : '#ef4444',
              border: '1.5px solid #ef4444',
              borderRadius: 'var(--radius-pill)',
              fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
              color: '#fff', cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: '0.4rem',
            }}
          >
            {loading && (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'cdSpin 0.7s linear infinite', flexShrink: 0 }}>
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
              </svg>
            )}
            {loading ? 'Deleting…' : 'Yes, Delete'}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes dcFadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dcSlideUp { from { opacity: 0; transform: translateY(16px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
      `}</style>
    </div>,
    document.body
  );
}

// ── Detail Modal ──────────────────────────────────────────────────────────────
function ChallengeDetailModal({ challenge, currentUser, onClose, onUnarchived, onPublished, onDeleted }) {
  const [closing,        setClosing]        = useState(false);
  const [localChallenge, setLocalChallenge] = useState(challenge);
  const [unarchiving,    setUnarchiving]    = useState(false);
  const [unarchiveErr,   setUnarchiveErr]   = useState(null);
  const [publishing,     setPublishing]     = useState(false);
  const [publishErr,     setPublishErr]     = useState(null);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [confirmDelete,  setConfirmDelete]  = useState(false);
  const [deleting,       setDeleting]       = useState(false);
  const overlayRef = useRef(null);
  const deletingRef = useRef(false);

  const isAdmin = !!currentUser;

  useEffect(() => { setLocalChallenge(challenge); }, [challenge]);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !deletingRef.current) handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  };

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) handleClose();
  };

  const handleUnarchive = async () => {
    setUnarchiving(true);
    setUnarchiveErr(null);
    const result = await unarchiveChallenge(localChallenge.id, currentUser);
    setUnarchiving(false);
    if (result.error) {
      setUnarchiveErr(result.error);
    } else {
      const updated = { ...localChallenge, status: 'active', submissionsEnabled: true };
      setLocalChallenge(updated);
      onUnarchived?.(updated);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setPublishErr(null);
    try {
      const adminUid = auth.currentUser?.uid;
      if (!adminUid) throw new Error('Not authenticated.');

      await updateDoc(doc(db, 'challenges', localChallenge.id), {
        status:          null,
        publishedBy:     adminUid,
        publishedAt:     serverTimestamp(),
        publishedAtMs:   Date.now(),
        updatedAt:       serverTimestamp(),
      });

      const updated = {
        ...localChallenge,
        status:        undefined,
        publishedAtMs: Date.now(),
      };
      setLocalChallenge(updated);
      setPublishSuccess(true);
      onPublished?.(localChallenge.id, updated);
    } catch (err) {
      setPublishErr(err.message ?? 'Failed to publish.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    deletingRef.current = true;
    const result = await deleteChallenge(localChallenge.id, currentUser, localChallenge.coverImage?.publicId ?? null);
    setDeleting(false);
    if (result.error) {
      setPublishErr(result.error);
      setConfirmDelete(false);
      deletingRef.current = false;
    } else {
      onDeleted?.(localChallenge.id);
      setClosing(true);
      setTimeout(() => onClose?.(), 220);
    }
  };

  if (!localChallenge) return null;

  const timeStatus   = getChallengeTimeStatus(localChallenge);
  const isArchived   = timeStatus === 'archived';
  const isEnded      = timeStatus === 'ended';
  const isDraft      = timeStatus === 'draft';
  const badge        = STATUS_BADGE[timeStatus] ?? STATUS_BADGE.ended;
  const diffStyle    = DIFFICULTY_COLOR[localChallenge.difficulty] || { bg: 'rgba(255,255,255,0.08)', text: 'var(--text-muted)' };
  const daysLeft     = getDaysLeft(localChallenge.endDate);

  const formatDateFull = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
      year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    });
  };

  const fieldStyle   = { display: 'flex', flexDirection: 'column', gap: '0.25rem' };
  const labelStyle   = {
    fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700,
    letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)',
  };
  const inputBoxStyle = {
    background: 'var(--surface-alt)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
    borderRadius: 'var(--radius-md)', padding: '0.55rem 0.75rem',
    fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-primary)',
    lineHeight: 1.5, cursor: 'default',
  };

  const borderColor = isDraft
    ? 'rgba(167,139,250,0.7)'
    : isArchived || isEnded
      ? 'rgba(107,114,128,0.6)'
      : timeStatus === 'upcoming'
        ? 'rgba(99,102,241,0.7)'
        : 'var(--brand-primary)';

  return createPortal(
    <>
      {confirmDelete && (
        <DeleteConfirmModal
          challengeName={localChallenge.name}
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => { if (!deleting) setConfirmDelete(false); }}
        />
      )}

      <div
        ref={overlayRef}
        onClick={handleOverlayClick}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
          animation: closing ? 'cdFadeOut 0.22s ease forwards' : 'cdFadeIn 0.22s ease forwards',
        }}
      >
        <div style={{
          background: 'var(--card-bg)',
          border: `2px solid ${borderColor}`,
          borderRadius: 'var(--radius-xl)', boxShadow: 'var(--card-shadow-hover)',
          width: '100%', maxWidth: 900, maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          animation: closing ? 'cdSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'cdSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
          position: 'relative',
        }}>

          {/* ── Header ── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '1.25rem 1.75rem',
            borderBottom: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
            flexShrink: 0, gap: '0.75rem', flexWrap: 'wrap',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{
                padding: '0.18rem 0.55rem', borderRadius: 'var(--radius-pill)',
                background: badge.bg,
                fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                color: '#fff', letterSpacing: '0.05em', textTransform: 'uppercase',
              }}>
                {badge.label}
              </div>
              {localChallenge.difficulty && (
                <div style={{
                  padding: '0.18rem 0.55rem', borderRadius: 'var(--radius-pill)',
                  background: diffStyle.bg, border: `1px solid ${diffStyle.text}`,
                  fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                  color: diffStyle.text,
                }}>
                  {localChallenge.difficulty}
                </div>
              )}
              {isEnded && (
                <div style={{
                  padding: '0.18rem 0.55rem', borderRadius: 'var(--radius-pill)',
                  background: 'rgba(107,114,128,0.12)', border: '1px solid rgba(107,114,128,0.4)',
                  fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                  color: '#9ca3af',
                }}>
                  Removed from campus feed
                </div>
              )}
              <span style={{
                fontFamily: 'var(--font-display)', fontSize: '0.72rem', fontWeight: 700,
                color: 'var(--text-muted)',
              }}>
                View Only
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginLeft: 'auto' }}>

              {/* Unarchive button */}
              {isAdmin && isArchived && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                  <button
                    onClick={handleUnarchive}
                    disabled={unarchiving}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.45rem',
                      padding: '0.45rem 1rem',
                      background: unarchiving ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.12)',
                      border: '1.5px solid #22c55e',
                      borderRadius: 'var(--radius-pill)',
                      fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
                      color: '#22c55e', cursor: unarchiving ? 'not-allowed' : 'pointer',
                      transition: 'background 0.15s, opacity 0.15s',
                      opacity: unarchiving ? 0.7 : 1,
                      whiteSpace: 'nowrap',
                    }}
                    onMouseEnter={e => { if (!unarchiving) e.currentTarget.style.background = 'rgba(34,197,94,0.22)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = unarchiving ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.12)'; }}
                  >
                    {unarchiving ? (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'cdSpin 0.7s linear infinite', flexShrink: 0 }}>
                        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                      </svg>
                    ) : (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="21 8 21 21 3 21 3 8"/>
                        <rect x="1" y="3" width="22" height="5"/>
                        <polyline points="10 12 12 10 14 12"/>
                        <line x1="12" y1="10" x2="12" y2="16"/>
                      </svg>
                    )}
                    {unarchiving ? 'Restoring…' : 'Unarchive Challenge'}
                  </button>
                  {unarchiveErr && (
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: '#ef4444' }}>
                      {unarchiveErr}
                    </span>
                  )}
                </div>
              )}

              {/* Draft: Publish + Delete buttons */}
              {isAdmin && isDraft && !publishSuccess && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.3rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {/* Delete draft */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setConfirmDelete(true); }}
                      disabled={publishing || deleting}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.4rem',
                        padding: '0.45rem 0.9rem',
                        background: 'rgba(239,68,68,0.1)',
                        border: '1.5px solid rgba(239,68,68,0.5)',
                        borderRadius: 'var(--radius-pill)',
                        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
                        color: '#ef4444', cursor: (publishing || deleting) ? 'not-allowed' : 'pointer',
                        transition: 'background 0.15s',
                        opacity: (publishing || deleting) ? 0.6 : 1,
                        whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={e => { if (!publishing && !deleting) e.currentTarget.style.background = 'rgba(239,68,68,0.18)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
                      </svg>
                      Delete
                    </button>

                    {/* Publish draft */}
                    <button
                      onClick={handlePublish}
                      disabled={publishing || deleting}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.45rem',
                        padding: '0.45rem 1.1rem',
                        background: publishing ? 'rgba(167,139,250,0.2)' : 'rgba(167,139,250,0.15)',
                        border: '1.5px solid rgba(167,139,250,0.8)',
                        borderRadius: 'var(--radius-pill)',
                        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
                        color: '#a78bfa', cursor: (publishing || deleting) ? 'not-allowed' : 'pointer',
                        transition: 'background 0.15s, opacity 0.15s',
                        opacity: (publishing || deleting) ? 0.7 : 1,
                        whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={e => { if (!publishing && !deleting) e.currentTarget.style.background = 'rgba(167,139,250,0.25)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = publishing ? 'rgba(167,139,250,0.2)' : 'rgba(167,139,250,0.15)'; }}
                    >
                      {publishing ? (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'cdSpin 0.7s linear infinite', flexShrink: 0 }}>
                          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                        </svg>
                      ) : (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M22 2L11 13"/><path d="M22 2L15 22 11 13 2 9l20-7z"/>
                        </svg>
                      )}
                      {publishing ? 'Publishing…' : 'Publish Challenge'}
                    </button>
                  </div>
                  {publishErr && (
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: '#ef4444' }}>
                      {publishErr}
                    </span>
                  )}
                </div>
              )}

              {/* Publish success chip */}
              {publishSuccess && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.4rem',
                  padding: '0.4rem 0.9rem',
                  background: 'rgba(34,197,94,0.12)', border: '1.5px solid #22c55e',
                  borderRadius: 'var(--radius-pill)',
                  fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
                  color: '#22c55e',
                }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  Published!
                </div>
              )}

              <button
                onClick={handleClose}
                style={{
                  flexShrink: 0, width: 32, height: 32, borderRadius: '50%',
                  background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)',
                  display: 'grid', placeItems: 'center', cursor: 'pointer',
                  color: 'var(--text-muted)', transition: 'background 0.15s, color 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.color = 'var(--text-inverse)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>

          {/* ── Draft notice banner ── */}
          {isDraft && (
            <div style={{
              background: 'rgba(167,139,250,0.07)',
              borderBottom: '1px solid rgba(167,139,250,0.2)',
              padding: '0.6rem 1.75rem',
              display: 'flex', alignItems: 'center', gap: '0.55rem',
              flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#a78bfa', lineHeight: 1.4 }}>
                This challenge is a <strong>draft</strong> and is not visible to students.
                {isAdmin ? ' Click "Publish Challenge" above to make it live, or "Delete" to remove it.' : ' Only admins can publish or delete drafts.'}
              </p>
            </div>
          )}

          {/* ── Archived notice banner ── */}
          {isArchived && (
            <div style={{
              background: 'rgba(107,114,128,0.08)',
              borderBottom: '1px solid rgba(107,114,128,0.2)',
              padding: '0.6rem 1.75rem',
              display: 'flex', alignItems: 'center', gap: '0.55rem',
              flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <polyline points="21 8 21 21 3 21 3 8"/>
                <rect x="1" y="3" width="22" height="5"/>
                <line x1="10" y1="12" x2="14" y2="12"/>
              </svg>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#9ca3af', lineHeight: 1.4 }}>
                This challenge is <strong>archived</strong> and hidden from the campus feed.
                {isAdmin ? ' Click "Unarchive Challenge" above to restore it.' : ' Only admins can restore it.'}
              </p>
            </div>
          )}

          {/* ── Ended notice banner ── */}
          {isEnded && (
            <div style={{
              background: 'rgba(107,114,128,0.06)',
              borderBottom: '1px solid rgba(107,114,128,0.15)',
              padding: '0.6rem 1.75rem',
              display: 'flex', alignItems: 'center', gap: '0.55rem',
              flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#9ca3af', lineHeight: 1.4 }}>
                This challenge has <strong>ended</strong> and is no longer displayed in the campus feed, but its record is preserved here.
              </p>
            </div>
          )}

          {/* ── Body ── */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '1.75rem', scrollbarWidth: 'none' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '1.75rem', alignItems: 'start' }}>

              {/* LEFT – cover + instructions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{
                  width: '100%', aspectRatio: '4 / 3',
                  borderRadius: 'var(--radius-lg)',
                  border: `2px solid ${isDraft ? 'rgba(167,139,250,0.5)' : isArchived || isEnded ? 'rgba(107,114,128,0.4)' : 'var(--brand-primary)'}`,
                  overflow: 'hidden', background: 'var(--surface-alt)',
                  position: 'relative', flexShrink: 0,
                }}>
                  {localChallenge.coverImage?.url ? (
                    <img
                      src={localChallenge.coverImage.url}
                      alt={localChallenge.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: isDraft ? 'grayscale(20%) opacity(0.85)' : isArchived || isEnded ? 'grayscale(40%)' : 'none', transition: 'filter 0.3s' }}
                    />
                  ) : (
                    <svg viewBox="0 0 260 195" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }}>
                      <defs>
                        <linearGradient id={`sky-d-${localChallenge.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#bde0f5"/><stop offset="100%" stopColor="#e8f6ff"/>
                        </linearGradient>
                        <linearGradient id={`hill-d-${localChallenge.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#4ade80"/><stop offset="100%" stopColor="#166534"/>
                        </linearGradient>
                      </defs>
                      <rect width="260" height="195" fill={`url(#sky-d-${localChallenge.id})`}/>
                      <ellipse cx="60"  cy="45"  rx="28" ry="16" fill="white" opacity="0.9"/>
                      <ellipse cx="82"  cy="38"  rx="22" ry="14" fill="white" opacity="0.9"/>
                      <path d="M-10,165 Q80,115 160,145 Q210,165 270,135 L270,195 L-10,195 Z" fill={`url(#hill-d-${localChallenge.id})`}/>
                    </svg>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span style={labelStyle}>Instructions</span>
                  <div style={{ ...inputBoxStyle, minHeight: 100, whiteSpace: 'pre-wrap', fontStyle: 'italic' }}>
                    {localChallenge.instructions || '—'}
                  </div>
                </div>
              </div>

              {/* RIGHT – fields */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={fieldStyle}>
                  <span style={labelStyle}>Challenge Name</span>
                  <div style={{
                    fontFamily: 'var(--font-display)', fontSize: 'clamp(1.3rem, 2.5vw, 1.8rem)',
                    fontWeight: 700,
                    color: isDraft ? '#a78bfa' : isArchived || isEnded ? 'var(--text-muted)' : 'var(--brand-primary)',
                    lineHeight: 1.2,
                    borderBottom: `2px solid ${isDraft ? 'rgba(167,139,250,0.5)' : isArchived || isEnded ? 'rgba(107,114,128,0.3)' : 'var(--brand-primary)'}`,
                    paddingBottom: '0.3rem',
                    transition: 'color 0.3s, border-color 0.3s',
                  }}>
                    {localChallenge.name || 'Untitled Challenge'}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div style={fieldStyle}><span style={labelStyle}>Type</span><div style={inputBoxStyle}>{localChallenge.type || '—'}</div></div>
                  <div style={fieldStyle}><span style={labelStyle}>Points</span><div style={inputBoxStyle}>{localChallenge.points ?? '—'}</div></div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div style={fieldStyle}><span style={labelStyle}>Start Date</span><div style={inputBoxStyle}>{formatDateFull(localChallenge.startDate)}</div></div>
                  <div style={fieldStyle}><span style={labelStyle}>End Date</span><div style={inputBoxStyle}>{formatDateFull(localChallenge.endDate)}</div></div>
                </div>

                {daysLeft && (
                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.3rem 0.75rem', borderRadius: 'var(--radius-pill)',
                    background: 'rgba(var(--brand-primary-rgb,0,0,0),0.1)',
                    border: '1px solid var(--brand-primary)',
                    fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700,
                    color: 'var(--brand-primary)', alignSelf: 'flex-start',
                  }}>
                    {daysLeft === 'Ended' ? '○ Ended' : `⏱ ${daysLeft}`}
                  </div>
                )}

                <div style={fieldStyle}>
                  <span style={labelStyle}>Description</span>
                  <div style={{ ...inputBoxStyle, minHeight: 70, whiteSpace: 'pre-wrap', fontStyle: 'italic' }}>
                    {localChallenge.description || '—'}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div style={fieldStyle}><span style={labelStyle}>Frequency</span><div style={inputBoxStyle}>{localChallenge.frequency || '—'}</div></div>
                  <div style={fieldStyle}><span style={labelStyle}>Difficulty</span><div style={inputBoxStyle}>{localChallenge.difficulty || '—'}</div></div>
                </div>

                {localChallenge.tags && localChallenge.tags.length > 0 && (
                  <div style={fieldStyle}>
                    <span style={labelStyle}>SDG Hashtags</span>
                    <div style={{
                      display: 'flex', flexWrap: 'wrap', gap: '0.35rem',
                      background: 'var(--surface-alt)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
                      borderRadius: 'var(--radius-md)', padding: '0.6rem',
                    }}>
                      {localChallenge.tags.map(tag => (
                        <span key={tag} style={{
                          padding: '0.22rem 0.65rem',
                          background: 'var(--brand-primary)',
                          border: '1.5px solid var(--brand-primary)',
                          borderRadius: 'var(--radius-pill)',
                          fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700,
                          color: 'var(--text-inverse)',
                        }}>{tag}</span>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div style={fieldStyle}><span style={labelStyle}>QR Mode</span><div style={inputBoxStyle}>{localChallenge.qrMode || '—'}</div></div>
                  <div style={fieldStyle}>
                    <span style={labelStyle}>Submissions</span>
                    <div style={inputBoxStyle}>
                      {localChallenge.submissionCount ?? 0} submission{(localChallenge.submissionCount ?? 0) !== 1 ? 's' : ''}
                    </div>
                  </div>
                </div>

                <div style={fieldStyle}>
                  <span style={labelStyle}>Published At</span>
                  <div style={inputBoxStyle}>
                    {localChallenge.publishedAt
                      ? new Date(localChallenge.publishedAt).toLocaleString('en-US', {
                          weekday: 'short', month: 'short', day: 'numeric',
                          year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
                        })
                      : isDraft ? 'Not published yet' : '—'
                    }
                  </div>
                </div>

                {localChallenge.editedAt && (
                  <div style={fieldStyle}>
                    <span style={labelStyle}>Last Edited</span>
                    <div style={{ ...inputBoxStyle, color: 'rgba(99,102,241,0.9)', fontStyle: 'italic' }}>
                      {new Date(
                        localChallenge.editedAt?.toDate
                          ? localChallenge.editedAt.toDate()
                          : localChallenge.editedAt
                      ).toLocaleString('en-US', {
                        weekday: 'short', month: 'short', day: 'numeric',
                        year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes cdFadeIn   { from { opacity: 0; } to { opacity: 1; } }
          @keyframes cdFadeOut  { from { opacity: 1; } to { opacity: 0; } }
          @keyframes cdSlideIn  { from { opacity: 0; transform: scale(0.95) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
          @keyframes cdSlideOut { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
          @keyframes cdSpin     { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </>,
    document.body
  );
}

// ── Settings Menu ─────────────────────────────────────────────────────────────
function CardSettingsMenu({ challenge, currentUser, onChallengeUpdated }) {
  const [open,        setOpen]        = useState(false);
  const [menuPos,     setMenuPos]     = useState({ top: 0, right: 0 });
  const [loading,     setLoading]     = useState(null);
  const [menuError,   setMenuError]   = useState(null);
  const btnRef  = useRef(null);
  const menuRef = useRef(null);

  if (!currentUser) return null;

  const timeStatus = getChallengeTimeStatus(challenge);
  const status     = challenge.status ?? 'active';
  const isPaused   = status === 'paused';
  const isArchived = status === 'archived';
  const isDraft    = status === 'draft';

  const menuItems = [];
  if (isDraft) {
    menuItems.push(
      { action: 'delete', label: 'Delete', color: '#ef4444', hover: 'rgba(239,68,68,0.08)',
        icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg> },
    );
  } else if (isArchived) {
    menuItems.push(
      { action: 'unarchive', label: 'Unarchive', color: '#22c55e', hover: 'rgba(34,197,94,0.08)',
        icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><polyline points="12 16 12 10 9 13"/><polyline points="12 10 15 13"/></svg> },
      { action: 'delete',    label: 'Delete',    color: '#ef4444', hover: 'rgba(239,68,68,0.08)',
        icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg> },
    );
  } else {
    menuItems.push(
      isPaused
        ? { action: 'resume',  label: 'Resume',  color: '#22c55e', hover: 'rgba(34,197,94,0.08)',
            icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg> }
        : { action: 'pause',   label: 'Pause',   color: '#f59e0b', hover: 'rgba(245,158,11,0.08)',
            icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> },
      { action: 'archive', label: 'Archive', color: '#6b7280', hover: 'rgba(107,114,128,0.08)',
        icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg> },
      { action: 'delete',  label: 'Delete',  color: '#ef4444', hover: 'rgba(239,68,68,0.08)',
        icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg> },
    );
  }

  const openMenu = (e) => {
    e.stopPropagation();
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }
    setOpen(p => !p);
    setMenuError(null);
  };

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target) &&
        btnRef.current  && !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
        setMenuError(null);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const run = async (action, label) => {
    setLoading(label);
    setMenuError(null);
    let result;
    switch (action) {
      case 'pause':     result = await pauseChallenge(challenge.id, currentUser);    break;
      case 'resume':    result = await resumeChallenge(challenge.id, currentUser);   break;
      case 'archive':   result = await archiveChallenge(challenge.id, currentUser);  break;
      case 'unarchive': result = await unarchiveChallenge(challenge.id, currentUser); break;
      case 'delete':    result = await deleteChallenge(challenge.id, currentUser, challenge.coverImage?.publicId ?? null); break;
      default:          result = { error: 'Unknown action.' };
    }
    setLoading(null);
    if (result.error) {
      setMenuError(result.error);
    } else {
      setOpen(false);
      onChallengeUpdated?.(challenge.id, action);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        onClick={openMenu}
        aria-label="Challenge options"
        style={{
          display: 'grid', placeItems: 'center',
          width: 28, height: 28, borderRadius: '50%',
          background: open ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.35)',
          border: '1.5px solid rgba(255,255,255,0.25)',
          cursor: 'pointer', color: '#fff',
          backdropFilter: 'blur(4px)',
          transition: 'background 0.15s',
          flexShrink: 0,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>
        </svg>
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          onClick={e => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: menuPos.top,
            right: menuPos.right,
            zIndex: 2147483647,
            background: 'var(--card-bg)',
            border: '1.5px solid var(--brand-primary)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
            minWidth: 148,
            overflow: 'hidden',
            animation: 'csMenuIn 0.14s cubic-bezier(.34,1.4,.64,1)',
          }}
        >
          {menuItems.map((item, idx) => {
            const isRunning = loading === item.label;
            const isLast    = idx === menuItems.length - 1;
            return (
              <button
                key={item.action}
                onClick={(e) => { e.stopPropagation(); run(item.action, item.label); }}
                disabled={!!loading}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  width: '100%', padding: '0.6rem 0.85rem',
                  background: 'transparent', border: 'none',
                  borderBottom: !isLast ? '1px solid rgba(var(--brand-primary-rgb,0,0,0),0.08)' : 'none',
                  fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 600,
                  color: isRunning ? 'var(--text-muted)' : item.color,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                  transition: 'background 0.12s',
                  opacity: loading && !isRunning ? 0.45 : 1,
                }}
                onMouseEnter={e => { if (!loading) e.currentTarget.style.background = item.hover; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                  {isRunning
                    ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'csSpin 0.7s linear infinite' }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
                    : item.icon}
                </span>
                {isRunning ? `${item.label.replace(/e$/, '')}ing…` : item.label}
              </button>
            );
          })}
          {menuError && (
            <div style={{
              padding: '0.45rem 0.85rem',
              background: 'rgba(239,68,68,0.08)',
              borderTop: '1px solid rgba(239,68,68,0.2)',
              fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 600,
              color: '#ef4444', lineHeight: 1.35,
            }}>
              {menuError}
            </div>
          )}
          <style>{`
            @keyframes csMenuIn { from { opacity:0; transform:scale(0.93) translateY(-4px); } to { opacity:1; transform:scale(1) translateY(0); } }
            @keyframes csSpin   { to { transform:rotate(360deg); } }
          `}</style>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Single Card ───────────────────────────────────────────────────────────────
function CreatedChallengeCard({ challenge, currentUser, onClick, onEditDraft, isDeleted }) {
  const [hovered, setHovered] = useState(false);

  if (isDeleted) return null;

  const timeStatus = getChallengeTimeStatus(challenge);
  const isArchived = timeStatus === 'archived';
  const isEnded    = timeStatus === 'ended';
  const isDraft    = timeStatus === 'draft';
  const diffStyle  = DIFFICULTY_COLOR[challenge.difficulty] || { bg: 'rgba(255,255,255,0.08)', text: 'var(--text-muted)' };
  const badge      = STATUS_BADGE[timeStatus] ?? STATUS_BADGE.ended;

  const isAdmin = !!currentUser;

  const handleCardClick = (e) => {
    if (e.target.closest('[data-settings-menu]')) return;
    onClick(challenge);
  };

  const handleEditClick = (e) => {
    e.stopPropagation();
    onEditDraft?.(challenge);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={handleCardClick}
      style={{
        flexShrink:    0,
        width:         '260px',
        borderRadius:  'var(--radius-lg)',
        background:    isArchived || isEnded ? 'var(--surface-alt)' : 'var(--card-bg)',
        border:        `1.5px solid ${isDraft ? 'rgba(167,139,250,0.4)' : hovered ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.08))'}`,
        overflow:      'hidden',
        boxShadow:     hovered ? 'var(--card-shadow-hover)' : 'var(--card-shadow)',
        transition:    'box-shadow 0.2s, border-color 0.2s, transform 0.2s',
        transform:     hovered ? 'translateY(-3px)' : 'translateY(0)',
        cursor:        'pointer',
        display:       'flex',
        flexDirection: 'column',
        opacity:       isArchived || isEnded ? 0.7 : 1,
        position:      'relative',
      }}
    >
      {/* Cover */}
      <div style={{ width: '100%', aspectRatio: '4 / 3', background: 'var(--surface-alt)', position: 'relative', overflow: 'hidden', flexShrink: 0 }}>
        {challenge.coverImage?.url ? (
          <img
            src={challenge.coverImage.url}
            alt={challenge.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: isDraft ? 'grayscale(20%) opacity(0.8)' : isArchived || isEnded ? 'grayscale(50%)' : 'none' }}
          />
        ) : (
          <svg viewBox="0 0 260 195" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }}>
            <defs>
              <linearGradient id={`sky-c-${challenge.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#bde0f5"/><stop offset="100%" stopColor="#e8f6ff"/>
              </linearGradient>
              <linearGradient id={`hill-c-${challenge.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4ade80"/><stop offset="100%" stopColor="#166534"/>
              </linearGradient>
            </defs>
            <rect width="260" height="195" fill={`url(#sky-c-${challenge.id})`}/>
            <ellipse cx="60"  cy="45"  rx="28" ry="16" fill="white" opacity="0.9"/>
            <ellipse cx="82"  cy="38"  rx="22" ry="14" fill="white" opacity="0.9"/>
            <path d="M-10,165 Q80,115 160,145 Q210,165 270,135 L270,195 L-10,195 Z" fill={`url(#hill-c-${challenge.id})`}/>
          </svg>
        )}

        {/* Status badge */}
        <div style={{
          position: 'absolute', top: '0.5rem', left: '0.5rem',
          background: badge.bg, borderRadius: 'var(--radius-pill)', padding: '0.18rem 0.55rem',
          fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
          color: '#fff', letterSpacing: '0.05em', textTransform: 'uppercase', backdropFilter: 'blur(4px)',
        }}>
          {badge.label}
        </div>

        {/* Top-right: difficulty + settings menu */}
        <div
          data-settings-menu
          onClick={e => e.stopPropagation()}
          style={{
            position: 'absolute', top: '0.5rem', right: '0.5rem',
            display: 'flex', alignItems: 'center', gap: '0.3rem',
            zIndex: 10,
          }}
        >
          {challenge.difficulty && (
            <div style={{
              background: diffStyle.bg, border: `1px solid ${diffStyle.text}`,
              borderRadius: 'var(--radius-pill)', padding: '0.18rem 0.55rem',
              fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
              color: diffStyle.text, backdropFilter: 'blur(4px)',
              whiteSpace: 'nowrap',
            }}>
              {challenge.difficulty}
            </div>
          )}
          {isAdmin && (
            <CardSettingsMenu
              challenge={challenge}
              currentUser={currentUser}
              onChallengeUpdated={(id, action) => {}}
            />
          )}
        </div>

        {/* Hover overlay */}
        {hovered && (
          <div style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'background 0.18s',
          }}>
            <div style={{
              padding: '0.32rem 0.85rem', borderRadius: 'var(--radius-pill)',
              background: 'var(--brand-primary)',
              fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 700,
              color: 'var(--text-inverse)',
            }}>
              {isArchived ? 'View & Restore' : isDraft ? 'View Details' : 'View Details'}
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div style={{ padding: '0.85rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', flex: 1 }}>
        <p style={{
          margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem',
          color: isDraft ? '#a78bfa' : 'var(--brand-primary)', lineHeight: 1.25,
          overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        }}>
          {challenge.name || 'Untitled Challenge'}
        </p>

        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontStyle: 'italic', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {formatDateRange(challenge.startDate, challenge.endDate)}
        </p>

        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          {[challenge.type, challenge.points ? `${challenge.points} pts` : null].filter(Boolean).join(' · ')}
        </p>

        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontStyle: 'italic', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          – {challenge.submissionCount ?? 0} Submission{(challenge.submissionCount ?? 0) !== 1 ? 's' : ''}
        </p>

        {/* ── Draft action buttons ─────────────────────────────────────── */}
        {isDraft && isAdmin && (
          <div
            data-settings-menu
            onClick={e => e.stopPropagation()}
            style={{
              display: 'flex', gap: '0.4rem', marginTop: '0.35rem',
              flexWrap: 'wrap',
            }}
          >
            {/* Edit Draft button */}
            <button
              onClick={handleEditClick}
              style={{
                flex: 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem',
                padding: '0.38rem 0.5rem',
                background: 'rgba(167,139,250,0.12)',
                border: '1.5px solid rgba(167,139,250,0.55)',
                borderRadius: 'var(--radius-pill)',
                fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.65rem',
                color: '#a78bfa', cursor: 'pointer',
                transition: 'background 0.15s, border-color 0.15s',
                whiteSpace: 'nowrap',
                minHeight: 28,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(167,139,250,0.22)';
                e.currentTarget.style.borderColor = 'rgba(167,139,250,0.8)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(167,139,250,0.12)';
                e.currentTarget.style.borderColor = 'rgba(167,139,250,0.55)';
              }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
              Edit Draft
            </button>
          </div>
        )}

        {isDraft && !isAdmin && (
          <p style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: '#a78bfa', lineHeight: 1.3 }}>
            Draft — not yet published
          </p>
        )}
        {isArchived && (
          <p style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: '#9ca3af', lineHeight: 1.3 }}>
            Click to view & restore
          </p>
        )}
        {isEnded && (
          <p style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: '#9ca3af', lineHeight: 1.3 }}>
            Removed from campus feed
          </p>
        )}

        {challenge.tags && challenge.tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.15rem' }}>
            {challenge.tags.slice(0, 3).map(tag => (
              <span key={tag} style={{
                fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 600,
                color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,0,0,0),0.1)',
                border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)',
                padding: '0.1rem 0.4rem', opacity: 0.8,
              }}>{tag}</span>
            ))}
            {challenge.tags.length > 3 && (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                +{challenge.tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Horizontal Scroll Rail ────────────────────────────────────────────────────
function ChallengeScrollRail({ challenges, currentUser, onCardClick, onEditDraft, onChallengeUpdated, deletedIds }) {
  const railRef    = useRef(null);
  const [canLeft,  setCanLeft]  = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = () => {
    const el = railRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateArrows();
    const el = railRef.current;
    if (el) el.addEventListener('scroll', updateArrows, { passive: true });
    window.addEventListener('resize', updateArrows);
    return () => {
      if (el) el.removeEventListener('scroll', updateArrows);
      window.removeEventListener('resize', updateArrows);
    };
  }, [challenges]);

  const scroll = (dir) => railRef.current?.scrollBy({ left: dir * 290, behavior: 'smooth' });

  const visibleChallenges = challenges.filter(ch => !deletedIds.has(ch.id));
  if (visibleChallenges.length === 0) return null;

  return (
    <div style={{ position: 'relative' }}>
      {canLeft && (
        <button onClick={() => scroll(-1)} style={{
          position: 'absolute', left: '-14px', top: '50%', transform: 'translateY(-50%)',
          zIndex: 5, width: 32, height: 32, borderRadius: '50%',
          background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
          display: 'grid', placeItems: 'center', cursor: 'pointer',
          boxShadow: 'var(--card-shadow)', color: 'var(--brand-primary)',
        }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
      )}

      <div
        ref={railRef}
        onScroll={updateArrows}
        style={{
          display: 'flex', gap: '1rem', overflowX: 'auto', overflowY: 'visible',
          paddingBottom: '0.75rem', paddingTop: '0.25rem',
          paddingLeft: '0.1rem', paddingRight: '0.1rem',
          scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
        }}
      >
        {visibleChallenges.map(ch => (
          <CreatedChallengeCard
            key={ch.id}
            challenge={ch}
            currentUser={currentUser}
            onClick={onCardClick}
            onEditDraft={onEditDraft}
            isDeleted={deletedIds.has(ch.id)}
          />
        ))}
      </div>

      {canRight && (
        <button onClick={() => scroll(1)} style={{
          position: 'absolute', right: '-14px', top: '50%', transform: 'translateY(-50%)',
          zIndex: 5, width: 32, height: 32, borderRadius: '50%',
          background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
          display: 'grid', placeItems: 'center', cursor: 'pointer',
          boxShadow: 'var(--card-shadow)', color: 'var(--brand-primary)',
        }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      )}
    </div>
  );
}

// ── Row Section ───────────────────────────────────────────────────────────────
function ChallengeRow({ bucketKey, challenges, currentUser, onCardClick, onEditDraft, onChallengeUpdated, deletedIds }) {
  const meta = ROW_META[bucketKey];
  if (!challenges || challenges.length === 0) return null;

  const visibleCount = challenges.filter(ch => !deletedIds.has(ch.id)).length;
  if (visibleCount === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem' }}>
        <h3 style={{
          margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
          fontSize: 'clamp(1rem, 2vw, 1.2rem)', color: 'var(--brand-primary)',
          letterSpacing: '-0.01em',
        }}>
          {meta.label}
        </h3>
        <span style={{
          fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600,
          color: 'var(--text-muted)',
          background: 'var(--surface-alt)', border: '1px solid var(--card-border, rgba(255,255,255,0.08))',
          borderRadius: 'var(--radius-pill)', padding: '0.1rem 0.5rem',
        }}>
          {meta.sub}
        </span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', marginLeft: '0.15rem' }}>
          · {visibleCount} challenge{visibleCount !== 1 ? 's' : ''}
        </span>
      </div>
      <ChallengeScrollRail
        challenges={challenges}
        currentUser={currentUser}
        onCardClick={onCardClick}
        onEditDraft={onEditDraft}
        onChallengeUpdated={onChallengeUpdated}
        deletedIds={deletedIds}
      />
    </div>
  );
}

// ── Welcome Card ──────────────────────────────────────────────────────────────
function ChallengesWelcomeCard({ totalCount }) {
  return (
    <>
      <style>{`
        @keyframes chWelcomeFadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0);    }
        }
        .ch-created-welcome-card {
          display: flex; align-items: center; gap: 1.25rem;
          padding: 1.5rem 2rem;
          background: var(--card-bg); border: 1px solid var(--card-border);
          border-radius: var(--radius-lg);
          animation: chWelcomeFadeUp 0.4s cubic-bezier(.34,1.4,.64,1) both;
          position: relative; overflow: hidden;
        }
        .ch-created-welcome-card::before {
          content: ''; position: absolute; inset: 0;
          background: linear-gradient(135deg, rgba(var(--brand-primary-rgb, 77,184,154), 0.07) 0%, transparent 60%);
          pointer-events: none;
        }
        .ch-created-logo-wrap {
          flex-shrink: 0; width: 64px; height: 64px; border-radius: 50%;
          background: var(--surface-alt); border: 2px solid var(--card-border);
          display: flex; align-items: center; justify-content: center;
          overflow: hidden; position: relative;
        }
        .ch-created-text { flex: 1; min-width: 0; }
        .ch-created-eyebrow {
          font-family: var(--font-body); font-size: 0.72rem; font-weight: 600;
          letter-spacing: 0.08em; text-transform: uppercase;
          color: var(--text-muted); margin: 0 0 0.3rem;
        }
        .ch-created-title {
          font-family: var(--font-display); font-size: clamp(1.1rem, 2.5vw, 1.5rem);
          font-weight: 800; color: var(--text-primary);
          margin: 0 0 0.5rem; line-height: 1.2; letter-spacing: 0.01em;
        }
        .ch-created-body {
          font-family: var(--font-body); font-size: 0.875rem;
          color: var(--text-secondary, var(--text-muted));
          margin: 0; line-height: 1.6; max-width: 52ch;
        }
        @media (max-width: 540px) {
          .ch-created-welcome-card { flex-direction: column; align-items: flex-start; padding: 1.25rem; }
          .ch-created-title { font-size: 1.1rem; }
        }
      `}</style>
      <div className="ch-created-welcome-card">
        <div className="ch-created-logo-wrap">
          <Image src="/assets/logos/nu_logo.png" alt="NU Logo" fill style={{ objectFit: 'contain', padding: '6px' }} priority />
        </div>
        <div className="ch-created-text">
          <p className="ch-created-eyebrow">Challenge Archive</p>
          <h2 className="ch-created-title">All Created Challenges</h2>
          <p className="ch-created-body">
            Displayed here are the list of challenges created from the past months —
            spanning all statuses including active, paused, archived, ended, upcoming, and drafts.
            {totalCount > 0 && ` There are currently ${totalCount} challenge${totalCount !== 1 ? 's' : ''} on record.`}
            {' '}Click any card to view its full details. Draft challenges show an "Edit Draft" button to modify details before publishing. Archived challenges can be restored, and draft challenges can be published or deleted from their detail view.
            Ended challenges are automatically hidden from the campus feed but remain visible here for record-keeping.
          </p>
        </div>
      </div>
    </>
  );
}

// ── Empty State ───────────────────────────────────────────────────────────────
function EmptyState() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '4rem 1rem',
      background: 'var(--surface-alt)', borderRadius: 'var(--radius-lg)',
      border: '1.5px dashed var(--brand-primary)', opacity: 0.65, gap: '0.65rem',
    }}>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/>
        <line x1="12" y1="17" x2="12" y2="21"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-muted)' }}>
        No challenges created yet.
      </p>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: '36ch' }}>
        Published challenges will appear here, organised by when they were created.
      </p>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────
export default function ChallengeCreated({ challenges = [], onChallengeUpdated }) {
  const currentUser = useCurrentUser();
  const isAdmin     = !!currentUser;

  const [selectedChallenge,    setSelectedChallenge]    = useState(null);
  // Challenge being edited via ChallengeDetailsModal (Edit Draft flow)
  const [editingDraftChallenge, setEditingDraftChallenge] = useState(null);
  const [localOverrides,       setLocalOverrides]       = useState({});
  const [deletedIds,           setDeletedIds]           = useState(new Set());

  const applyOverrides = useCallback((ch) => {
    const override = localOverrides[ch.id];
    return override ? { ...ch, ...override } : ch;
  }, [localOverrides]);

  const handleUnarchived = useCallback((updatedChallenge) => {
    setLocalOverrides(prev => ({
      ...prev,
      [updatedChallenge.id]: { status: 'active', submissionsEnabled: true },
    }));
    setSelectedChallenge(updatedChallenge);
  }, []);

  const handlePublished = useCallback((challengeId, updatedChallenge) => {
    setLocalOverrides(prev => ({
      ...prev,
      [challengeId]: {
        status:             undefined,
        submissionsEnabled: true,
        publishedAtMs:      updatedChallenge.publishedAtMs ?? Date.now(),
      },
    }));
    setSelectedChallenge(updatedChallenge);
    onChallengeUpdated?.(challengeId, 'publish_draft', updatedChallenge);
  }, [onChallengeUpdated]);

  const handleDeleted = useCallback((challengeId) => {
    setDeletedIds(prev => new Set([...prev, challengeId]));
    setSelectedChallenge(null);
    setEditingDraftChallenge(null);
    onChallengeUpdated?.(challengeId, 'delete');
  }, [onChallengeUpdated]);

  // ── Handlers for the ChallengeDetailsModal (Edit Draft flow) ─────────────

  /**
   * Called by ChallengeDetailsModal when the draft is edited & saved.
   * Merges changes into localOverrides so the card updates instantly.
   */
  const handleDraftChallengeUpdated = useCallback((challengeId, action, updatedChallenge) => {
    if (action === 'edit' && updatedChallenge) {
      setLocalOverrides(prev => ({
        ...prev,
        [challengeId]: { ...prev[challengeId], ...updatedChallenge },
      }));
      // Keep editingDraftChallenge in sync so the modal reflects latest data
      setEditingDraftChallenge(prev =>
        prev && prev.id === challengeId ? { ...prev, ...updatedChallenge } : prev
      );
    }
    if (action === 'publish_draft') {
      setLocalOverrides(prev => ({
        ...prev,
        [challengeId]: {
          ...prev[challengeId],
          status:             undefined,
          submissionsEnabled: true,
          publishedAtMs:      updatedChallenge?.publishedAtMs ?? Date.now(),
        },
      }));
      setEditingDraftChallenge(null);
      onChallengeUpdated?.(challengeId, 'publish_draft', updatedChallenge);
    }
    if (action === 'delete') {
      handleDeleted(challengeId);
    }
  }, [onChallengeUpdated, handleDeleted]);

  /**
   * onPublishDraft handler passed to ChallengeDetailsModal.
   * Mirrors the same updateDoc logic used in ChallengeDetailModal above.
   */
  const handlePublishDraftFromModal = useCallback(async (challengeId) => {
    try {
      const adminUid = auth.currentUser?.uid;
      if (!adminUid) throw new Error('Not authenticated.');
      await updateDoc(doc(db, 'challenges', challengeId), {
        status:        null,
        publishedBy:   adminUid,
        publishedAt:   serverTimestamp(),
        publishedAtMs: Date.now(),
        updatedAt:     serverTimestamp(),
      });
      return { success: true };
    } catch (err) {
      return { error: err.message ?? 'Failed to publish.' };
    }
  }, []);

  const sorted = [...challenges]
    .map(applyOverrides)
    .filter(ch => !deletedIds.has(ch.id))
    .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));

  const buckets = { recent: [], monthly: [], yearly: [], older: [] };
  sorted.forEach(ch => {
    buckets[getRowBucket(ch.publishedAt)].push(ch);
  });

  const BUCKET_ORDER = ['recent', 'monthly', 'yearly', 'older'];
  const hasAny       = sorted.length > 0;

  const handleCardClick = useCallback((ch) => {
    if (deletedIds.has(ch.id)) return;
    setSelectedChallenge(applyOverrides(ch));
  }, [applyOverrides, deletedIds]);

  /**
   * Opens ChallengeDetailsModal in "edit draft" mode for the given challenge.
   * The card's "Edit Draft" button calls this instead of handleCardClick.
   */
  const handleEditDraft = useCallback((ch) => {
    if (deletedIds.has(ch.id)) return;
    setEditingDraftChallenge(applyOverrides(ch));
  }, [applyOverrides, deletedIds]);

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <ChallengesWelcomeCard totalCount={sorted.length} />

      <div style={{ paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem' }}>
          <h2 style={{
            margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: 'clamp(1.1rem, 2.5vw, 1.4rem)', color: 'var(--brand-primary)',
            letterSpacing: '-0.01em',
          }}>
            Challenge Log
          </h2>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            {sorted.length} total
          </span>
        </div>

        {hasAny ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {BUCKET_ORDER.map(key =>
              buckets[key].length > 0 ? (
                <ChallengeRow
                  key={key}
                  bucketKey={key}
                  challenges={buckets[key]}
                  currentUser={isAdmin ? currentUser : null}
                  onCardClick={handleCardClick}
                  onEditDraft={handleEditDraft}
                  onChallengeUpdated={onChallengeUpdated}
                  deletedIds={deletedIds}
                />
              ) : null
            )}
          </div>
        ) : (
          <EmptyState />
        )}
      </div>

      {/* ── Read-only detail modal (non-draft or admin view-only) ── */}
      {selectedChallenge && !deletedIds.has(selectedChallenge.id) && (
        <ChallengeDetailModal
          challenge={selectedChallenge}
          currentUser={isAdmin ? currentUser : null}
          onClose={() => setSelectedChallenge(null)}
          onUnarchived={handleUnarchived}
          onPublished={handlePublished}
          onDeleted={handleDeleted}
        />
      )}

      {/*
        ── Edit Draft modal — uses ChallengeDetailsModal from challenge_details_modal.jsx
           which already contains DraftEditModal + Publish Draft wiring.
           campusId is not needed here since this is admin-only; we pass a
           sentinel so QR generation still works.
      */}
      {editingDraftChallenge && !deletedIds.has(editingDraftChallenge.id) && (
        <ChallengeDetailsModal
          challenge={editingDraftChallenge}
          currentUser={isAdmin ? currentUser : null}
          campusId={editingDraftChallenge.campusId ?? editingDraftChallenge.scope ?? 'admin'}
          onClose={() => setEditingDraftChallenge(null)}
          onPublishDraft={handlePublishDraftFromModal}
          onChallengeUpdated={handleDraftChallengeUpdated}
          // Students can't submit in this admin-edit context
          onSubmit={null}
          userCampus={null}
        />
      )}
    </section>
  );
}