'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { db, isAdminEmail } from '@/app/lib/firebase';
import { useCurrentUser } from '@/app/lib/user_info';
import { subscribeToChallenges } from '@/app/lib/challenge_submissions';

// ─────────────────────────────────────────────────────────────────────────────
// Auth-deferred listener helper
// ─────────────────────────────────────────────────────────────────────────────
function withAuth(fn, onError) {
  const auth = getAuth();
  let innerUnsub = null;
  let settled    = false;
  let destroyed  = false;

  const unsubAuth = onAuthStateChanged(auth, (user) => {
    if (settled) return;
    settled = true;
    unsubAuth();
    if (destroyed) return;
    if (!user) {
      onError?.({ error: 'Not authenticated.', code: 'permission-denied' });
      return;
    }
    const result = fn(user);
    if (typeof result === 'function') {
      innerUnsub = result;
      if (destroyed) { innerUnsub(); innerUnsub = null; }
    }
  });

  return () => {
    destroyed = true;
    unsubAuth();
    innerUnsub?.();
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function formatDateRange(start, end) {
  if (!start && !end) return 'No dates set';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  const s = start ? new Date(start).toLocaleDateString('en-US', opts) : '?';
  const e = end   ? new Date(end).toLocaleDateString('en-US', opts)   : '?';
  return `${s} – ${e}`;
}

function getDaysLeft(endDate) {
  if (!endDate) return null;
  const diff = new Date(endDate).getTime() - Date.now();
  if (diff <= 0) return 'Ended';
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  return days === 1 ? '1 day left' : `${days} days left`;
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

function useRelativeTime(ms) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!ms) { setLabel(''); return; }
    function compute() {
      const diff  = Math.max(0, Date.now() - ms);
      const secs  = Math.floor(diff / 1000);
      const mins  = Math.floor(secs  / 60);
      const hours = Math.floor(mins  / 60);
      const days  = Math.floor(hours / 24);
      if (secs  < 60)  return `${secs}s ago`;
      if (mins  < 60)  return `${mins}m ago`;
      if (hours < 24)  return `${hours}h ago`;
      return `${days}d ago`;
    }
    setLabel(compute());
    const id = setInterval(() => setLabel(compute()), 60_000);
    return () => clearInterval(id);
  }, [ms]);
  return label;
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

// ─────────────────────────────────────────────────────────────────────────────
// Delete Confirm Modal
// ─────────────────────────────────────────────────────────────────────────────
function DeleteConfirmModal({ title, body, confirmLabel = 'Yes, Delete', onConfirm, onCancel, loading }) {
  const handleBackdrop = (e) => { if (e.target === e.currentTarget) onCancel(); };

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onCancel]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={handleBackdrop}
      style={{
        position: 'fixed', inset: 0, zIndex: 999999,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
        animation: 'dcmFadeIn 0.15s ease',
      }}
    >
      <div style={{
        background: 'var(--card-bg)',
        border: '1.5px solid rgba(239,68,68,0.4)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        padding: '1.75rem 2rem',
        maxWidth: 420, width: '100%',
        animation: 'dcmSlideUp 0.18s cubic-bezier(.34,1.4,.64,1)',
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
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4h6v2"/>
            </svg>
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
              {title}
            </p>
            <div style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {body}
            </div>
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
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'dcmSpin 0.7s linear infinite' }}>
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
              </svg>
            )}
            {loading ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes dcmFadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dcmSlideUp { from { opacity: 0; transform: translateY(16px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes dcmSpin    { to { transform: rotate(360deg); } }
      `}</style>
    </div>,
    document.body
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Campus Welcome Card
// ─────────────────────────────────────────────────────────────────────────────
function CampusWelcomeCard({ campusId }) {
  const branchLabel = campusId?.startsWith('NU ') ? campusId : `NU ${campusId}`;
  return (
    <>
      <style>{`
        @keyframes welcomeFadeUp { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
        .cc-welcome-card { display:flex; align-items:center; gap:1.25rem; padding:1.5rem 2rem; background:var(--card-bg); border:1px solid var(--card-border); border-radius:var(--radius-lg); animation:welcomeFadeUp 0.4s cubic-bezier(.34,1.4,.64,1) both; position:relative; overflow:hidden; }
        .cc-welcome-card::before { content:''; position:absolute; inset:0; background:linear-gradient(135deg,rgba(var(--brand-primary-rgb,77,184,154),0.07) 0%,transparent 60%); pointer-events:none; }
        .cc-welcome-logo-wrap { flex-shrink:0; width:64px; height:64px; border-radius:50%; background:var(--surface-alt); border:2px solid var(--card-border); display:flex; align-items:center; justify-content:center; overflow:hidden; position:relative; }
        .cc-welcome-text { flex:1; min-width:0; }
        .cc-welcome-eyebrow { font-family:var(--font-body); font-size:0.72rem; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; color:var(--text-muted); margin:0 0 0.3rem; }
        .cc-welcome-title { font-family:var(--font-display); font-size:clamp(1.1rem,2.5vw,1.5rem); font-weight:800; color:var(--text-primary); margin:0 0 0.5rem; line-height:1.2; letter-spacing:0.01em; }
        .cc-welcome-body { font-family:var(--font-body); font-size:0.875rem; color:var(--text-secondary,var(--text-muted)); margin:0; line-height:1.6; max-width:52ch; }
        @media (max-width:540px) { .cc-welcome-card { flex-direction:column; align-items:flex-start; padding:1.25rem; } .cc-welcome-title { font-size:1.1rem; } }
      `}</style>
      <div className="cc-welcome-card">
        <div className="cc-welcome-logo-wrap">
          <Image src="/assets/logos/nu_logo.png" alt={`${branchLabel} logo`} fill style={{ objectFit: 'contain', padding: '6px' }} priority />
        </div>
        <div className="cc-welcome-text">
          <p className="cc-welcome-eyebrow">My Contributions</p>
          <h2 className="cc-welcome-title">{branchLabel}</h2>
          <p className="cc-welcome-body">
            A personal record of every challenge you've taken on and every entry
            you've submitted toward the United Nations Sustainable Development Goals.
            Keep it up — every action counts. 🌱
          </p>
        </div>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Stats Bar
// ─────────────────────────────────────────────────────────────────────────────
function StatsBar({ challengeCount, entryCount, totalPoints }) {
  const stats = [
    {
      label: 'Challenges Joined',
      value: challengeCount,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
          <line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>
        </svg>
      ),
    },
    {
      label: 'Entries Submitted',
      value: entryCount,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
      ),
    },
    {
      label: 'Points Earned',
      value: totalPoints,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      ),
      suffix: 'CP',
    },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
      {stats.map((s) => (
        <div key={s.label} style={{
          background: 'var(--card-bg)',
          border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
          borderRadius: 'var(--radius-lg)',
          padding: '1rem',
          display: 'flex', flexDirection: 'column', gap: '0.4rem',
        }}>
          <div style={{
            width: 32, height: 32, borderRadius: 'var(--radius-sm)',
            background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
            border: '1.5px solid var(--brand-primary)',
            display: 'grid', placeItems: 'center',
          }}>
            {s.icon}
          </div>
          <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.4rem', color: 'var(--text-primary)', lineHeight: 1 }}>
            {s.value}{s.suffix ? <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--brand-primary)', marginLeft: '0.2rem' }}>{s.suffix}</span> : ''}
          </p>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {s.label}
          </p>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// My Entry Detail Modal
// ─────────────────────────────────────────────────────────────────────────────
function MyEntryDetailModal({ entry, onClose, onDeleted }) {
  const [closing,       setClosing]       = useState(false);
  const [activeImg,     setActiveImg]     = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const overlayRef = useRef(null);

  const postedAt = useRelativeTime(entry.approvedAt ?? entry.createdAt ?? entry.submittedAtMs ?? null);

  const mediaItems = entry.mediaItems?.length > 0
    ? entry.mediaItems
    : entry.mediaUrl
      ? [{ url: entry.mediaUrl, resourceType: 'image' }]
      : [];

  const currentMedia = mediaItems[activeImg];
  const isVideo      = currentMedia?.resourceType === 'video' || currentMedia?.mimeType?.startsWith('video/');

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'challengeEntries', entry.id));
      onDeleted?.(entry.id);
      handleClose();
    } catch (err) {
      console.error('[MyEntryDetailModal] delete failed:', err);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {confirmDelete && (
        <DeleteConfirmModal
          title="Remove Your Entry?"
          body="Remove this submission from the campus feed? This cannot be undone."
          confirmLabel="Yes, Remove"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
          loading={deleting}
        />
      )}
      <div
        ref={overlayRef}
        onClick={handleOverlayClick}
        style={{
          position: 'fixed', inset: 0, zIndex: 99997,
          background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
          animation: closing ? 'medmFadeOut 0.22s ease forwards' : 'medmFadeIn 0.22s ease forwards',
        }}
      >
        <div style={{
          background: 'var(--card-bg)',
          border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
          borderRadius: 'var(--radius-xl)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.5)',
          width: '100%', maxWidth: 680, maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          animation: closing
            ? 'medmSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards'
            : 'medmSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
        }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0.9rem 1.1rem',
            borderBottom: '1px solid var(--card-border, rgba(255,255,255,0.07))',
            flexShrink: 0,
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', minWidth: 0 }}>
              {entry.challengeName && (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {entry.challengeName}
                </span>
              )}
              {postedAt && (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  Submitted {postedAt}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
              <button
                onClick={() => setConfirmDelete(true)}
                title="Remove entry"
                style={{
                  width: 30, height: 30, borderRadius: '50%',
                  background: 'transparent', border: '1px solid rgba(239,68,68,0.35)',
                  cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#ef4444',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                </svg>
              </button>
              <button
                onClick={handleClose}
                style={{
                  width: 30, height: 30, borderRadius: '50%',
                  background: 'var(--surface-alt)',
                  border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
                  cursor: 'pointer', display: 'grid', placeItems: 'center',
                  color: 'var(--text-muted)', transition: 'background 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--surface-alt)'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>

          {/* Scrollable body */}
          <div style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'thin' }}>
            {mediaItems.length > 0 && (
              <div style={{ position: 'relative', width: '100%', background: '#000', flexShrink: 0 }}>
                {isVideo ? (
                  <video key={currentMedia.url} src={currentMedia.url} controls style={{ width: '100%', maxHeight: 420, display: 'block', objectFit: 'contain' }} />
                ) : (
                  <img src={currentMedia.url} alt="Entry media" style={{ width: '100%', maxHeight: 480, objectFit: 'contain', display: 'block' }} />
                )}
                {mediaItems.length > 1 && (
                  <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    padding: '0.5rem 0.75rem',
                    background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)',
                    display: 'flex', gap: '0.4rem', justifyContent: 'center',
                    overflowX: 'auto', scrollbarWidth: 'none',
                  }}>
                    {mediaItems.map((m, i) => {
                      const isVid = m.resourceType === 'video' || m.mimeType?.startsWith('video/');
                      return (
                        <button key={i} onClick={() => setActiveImg(i)} style={{
                          flexShrink: 0, width: 48, height: 48, borderRadius: 'var(--radius-sm)',
                          border: `2px solid ${i === activeImg ? 'var(--brand-primary)' : 'rgba(255,255,255,0.25)'}`,
                          overflow: 'hidden', cursor: 'pointer', padding: 0, background: '#111',
                        }}>
                          {isVid
                            ? <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.07)' }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2" strokeLinecap="round"><polygon points="5 3 19 12 5 21 5 3"/></svg></div>
                            : <img src={m.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          }
                        </button>
                      );
                    })}
                  </div>
                )}
                {mediaItems.length > 1 && activeImg > 0 && (
                  <button onClick={() => setActiveImg(i => i - 1)} style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#fff' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
                  </button>
                )}
                {mediaItems.length > 1 && activeImg < mediaItems.length - 1 && (
                  <button onClick={() => setActiveImg(i => i + 1)} style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#fff' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </button>
                )}
              </div>
            )}

            <div style={{ padding: '1rem 1.25rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {entry.caption ? (
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {entry.caption}
                </p>
              ) : (
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  No caption provided.
                </p>
              )}
              {entry.tags?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                  {entry.tags.map(tag => (
                    <span key={tag} style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.3)', borderRadius: 'var(--radius-pill)', padding: '0.2rem 0.55rem' }}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {entry.pointsAwarded != null && entry.pointsAwarded > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.08)', border: '1px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.8rem', alignSelf: 'flex-start' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: 'var(--brand-primary)' }}>
                    {entry.pointsAwarded} CP awarded
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <style>{`
          @keyframes medmFadeIn   { from { opacity: 0; } to { opacity: 1; } }
          @keyframes medmFadeOut  { from { opacity: 1; } to { opacity: 0; } }
          @keyframes medmSlideIn  { from { opacity: 0; transform: scale(0.95) translateY(18px); } to { opacity: 1; transform: scale(1) translateY(0); } }
          @keyframes medmSlideOut { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(12px); } }
        `}</style>
      </div>
    </>,
    document.body
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Inline Entry Card (thumbnail strip inside a challenge block)
// ─────────────────────────────────────────────────────────────────────────────
function EntryThumb({ entry, onDeleted }) {
  const [hovered,    setHovered]    = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleted,    setDeleted]    = useState(false);

  const postedAt   = useRelativeTime(entry.approvedAt ?? entry.createdAt ?? entry.submittedAtMs ?? null);
  const previewUrl = entry.mediaUrl ?? entry.mediaItems?.[0]?.url ?? null;

  const handleDeleted = (id) => {
    setDeleted(true);
    onDeleted?.(id);
  };

  if (deleted) return null;

  return (
    <>
      {detailOpen && (
        <MyEntryDetailModal
          entry={entry}
          onClose={() => setDetailOpen(false)}
          onDeleted={handleDeleted}
        />
      )}
      <div
        onClick={() => setDetailOpen(true)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          flexShrink: 0,
          width: 'clamp(160px, 44vw, 200px)',
          borderRadius: 'var(--radius-md)',
          border: `1.5px solid ${hovered ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.08))'}`,
          background: 'var(--card-bg)',
          overflow: 'hidden',
          cursor: 'pointer',
          transition: 'transform 0.15s, box-shadow 0.15s, border-color 0.15s',
          transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
          boxShadow: hovered ? 'var(--card-shadow-hover, 0 8px 24px rgba(0,0,0,0.25))' : 'none',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Media preview */}
        <div style={{
          width: '100%',
          aspectRatio: '4/3',
          background: previewUrl ? '#000' : 'var(--surface-alt)',
          overflow: 'hidden',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Entry"
              style={{
                width: '100%', height: '100%', objectFit: 'cover', display: 'block',
                transition: 'transform 0.25s',
                transform: hovered ? 'scale(1.04)' : 'scale(1)',
              }}
            />
          ) : (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
          )}
          {/* Points badge overlay */}
          {entry.pointsAwarded != null && entry.pointsAwarded > 0 && (
            <div style={{
              position: 'absolute', bottom: '0.35rem', right: '0.35rem',
              background: 'var(--brand-primary)',
              borderRadius: 'var(--radius-pill)',
              padding: '0.12rem 0.4rem',
              fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700,
              color: 'var(--text-inverse)',
              backdropFilter: 'blur(4px)',
            }}>
              +{entry.pointsAwarded} CP
            </div>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: '0.5rem 0.6rem 0.6rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 1 }}>
          {postedAt && (
            <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.58rem', color: 'var(--text-muted)' }}>
              {postedAt}
            </p>
          )}
          {entry.caption ? (
            <p style={{
              margin: 0,
              fontFamily: 'var(--font-body)', fontSize: '0.72rem',
              color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.45,
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {entry.caption}
            </p>
          ) : (
            <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              No caption
            </p>
          )}
          {entry.tags?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem', marginTop: '0.1rem' }}>
              {entry.tags.slice(0, 2).map(tag => (
                <span key={tag} style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.52rem', fontWeight: 600,
                  color: 'var(--brand-primary)',
                  background: 'rgba(var(--brand-primary-rgb,77,184,154),0.08)',
                  border: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.25)',
                  borderRadius: 'var(--radius-pill)', padding: '0.08rem 0.35rem',
                }}>
                  {tag}
                </span>
              ))}
              {entry.tags.length > 2 && (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.52rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                  +{entry.tags.length - 2}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Challenge + Entries Block — the core paired component
// ─────────────────────────────────────────────────────────────────────────────
function ChallengeEntryBlock({ challenge, entries, onEntryDeleted }) {
  const [entriesVisible, setEntriesVisible] = useState(entries);

  useEffect(() => { setEntriesVisible(entries); }, [entries]);

  const handleEntryDeleted = (id) => {
    setEntriesVisible(prev => prev.filter(e => e.id !== id));
    onEntryDeleted?.(id);
  };

  const timeStatus = getChallengeTimeStatus(challenge);
  const daysLeft   = getDaysLeft(challenge.endDate);
  const diffStyle  = DIFFICULTY_COLOR[challenge.difficulty] || { bg: 'rgba(255,255,255,0.08)', text: 'var(--text-muted)' };
  const badge      = STATUS_BADGE[timeStatus] ?? STATUS_BADGE.active;

  const visibleEntries = entriesVisible.filter(Boolean);

  return (
    <div style={{
      background: 'var(--card-bg)',
      border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
      borderRadius: 'var(--radius-lg)',
      overflow: 'hidden',
      animation: 'ccFadeUp 0.28s ease-out',
    }}>
      {/* ── Challenge header banner ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.85rem',
        padding: '0.85rem 1rem',
        background: 'var(--surface-alt)',
        borderBottom: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
      }}>
        {/* Cover thumbnail */}
          <div style={{
            flexShrink: 0,
            width: 52, height: 52,
            borderRadius: 'var(--radius-md)',
            overflow: 'hidden',
            background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
            border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
            position: 'relative',
            display: 'grid', placeItems: 'center',
          }}>
            {challenge.coverImage?.url ? (
              <img
                src={challenge.coverImage.url}
                alt={challenge.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <Image
                src="/assets/icons/com_contributions_icon.png"
                alt="Challenge"
                width={36}
                height={36}
                style={{ objectFit: 'contain' }}
              />
            )}
          </div>

        {/* Challenge info */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          {challenge.type && (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', lineHeight: 1 }}>
              {challenge.type}
            </span>
          )}
          <h3 style={{
            margin: 0,
            fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: 'clamp(0.85rem, 1.8vw, 1rem)',
            color: 'var(--text-primary)', lineHeight: 1.25, letterSpacing: '-0.01em',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {challenge.name || 'Untitled Challenge'}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span style={{
              fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700,
              background: badge.bg, color: '#fff',
              padding: '0.12rem 0.45rem', borderRadius: 'var(--radius-pill)',
              letterSpacing: '0.04em',
            }}>
              {badge.label}
            </span>
            {challenge.difficulty && (
              <span style={{
                fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700,
                background: diffStyle.bg, color: diffStyle.text,
                padding: '0.12rem 0.45rem', borderRadius: 'var(--radius-pill)',
              }}>
                {challenge.difficulty}
              </span>
            )}
            {challenge.points != null && (
              <span style={{
                fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700,
                color: 'var(--brand-primary)',
                background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
                border: '1px solid var(--brand-primary)',
                padding: '0.12rem 0.45rem', borderRadius: 'var(--radius-pill)',
              }}>
                {challenge.points} CP
              </span>
            )}
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', color: 'var(--text-muted)' }}>
              {formatDateRange(challenge.startDate, challenge.endDate)}
            </span>
          </div>
        </div>

        {/* Entry count badge */}
        <div style={{
          flexShrink: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: '0.1rem',
          background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
          border: '1.5px solid var(--brand-primary)',
          borderRadius: 'var(--radius-md)',
          padding: '0.4rem 0.65rem',
          minWidth: 44,
        }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.1rem', color: 'var(--brand-primary)', lineHeight: 1 }}>
            {visibleEntries.length}
          </span>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.55rem', fontWeight: 600, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {visibleEntries.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>
      </div>

      {/* ── Entries strip ── */}
      <div style={{ padding: '0.85rem 1rem 1rem' }}>
        {visibleEntries.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: 0.5 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
              All entries removed.
            </span>
          </div>
        ) : (
          <>
            <p style={{ margin: '0 0 0.6rem', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              My Submissions
            </p>
            <div
              className="cc-hscroll"
              style={{
                display: 'flex',
                gap: '0.65rem',
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'none',
                margin: '0 -1rem',
                padding: '0.1rem 1rem 0.5rem',
              }}
            >
              {visibleEntries.map(entry => (
                <EntryThumb
                  key={entry.id}
                  entry={entry}
                  onDeleted={handleEntryDeleted}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Empty State
// ─────────────────────────────────────────────────────────────────────────────
function EmptyState({ icon, title, body }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '3rem 1rem', gap: '0.6rem', opacity: 0.5,
    }}>
      {icon}
      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', textAlign: 'center' }}>{title}</p>
      {body && (
        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: '28ch', lineHeight: 1.5 }}>{body}</p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main: CommunityContributions
// ─────────────────────────────────────────────────────────────────────────────
export default function CommunityContributions() {
  const currentUser = useCurrentUser();

  const campusId =
    currentUser?.campusId ??
    currentUser?.campus   ??
    currentUser?.campusID ??
    null;

  const [myEntries,      setMyEntries]      = useState([]);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [allChallenges,    setAllChallenges]    = useState([]);
  const [challengesReady,  setChallengesReady]  = useState(false);

  // Subscribe to all challenges
  useEffect(() => {
    const unsub = subscribeToChallenges(
      ({ challenges }) => { setAllChallenges(challenges); setChallengesReady(true); },
      (err) => { console.error('[CommunityContributions] challenges error:', err); setChallengesReady(true); },
    );
    return () => unsub();
  }, []);

  // Subscribe to this user's own entries for their campus
  useEffect(() => {
    if (!campusId || !currentUser?.uid) {
      setEntriesLoading(false);
      return;
    }
    setEntriesLoading(true);

    const unsub = withAuth(
      () => {
        const q = query(
          collection(db, 'challengeEntries'),
          where('campusId',  '==', campusId),
          where('user.uid',  '==', currentUser.uid),
          orderBy('submittedAtMs', 'desc'),
        );
        return onSnapshot(
          q,
          (snapshot) => {
            const entries = snapshot.docs.map(d => ({
              id: d.id,
              ...d.data(),
              submittedAt: d.data().submittedAt?.toMillis?.() ?? d.data().submittedAtMs ?? null,
            }));
            setMyEntries(entries);
            setEntriesLoading(false);
          },
          (err) => {
            console.error('[CommunityContributions] entries error:', err.code, err.message);
            setEntriesLoading(false);
          },
        );
      },
      (err) => {
        console.error('[CommunityContributions] auth error:', err);
        setEntriesLoading(false);
      },
    );
    return () => unsub();
  }, [campusId, currentUser?.uid]);

  // Group entries by challengeId, map to challenge objects
  const challengeGroups = (() => {
    // Build a map: challengeId → entries[]
    const map = {};
    myEntries.forEach(entry => {
      if (!entry.challengeId) return;
      if (!map[entry.challengeId]) map[entry.challengeId] = [];
      map[entry.challengeId].push(entry);
    });

    // For each challengeId, find the challenge object (or build a stub from entry data)
    return Object.entries(map).map(([challengeId, entries]) => {
      const challenge = allChallenges.find(c => c.id === challengeId) ?? {
        id:            challengeId,
        name:          entries[0]?.challengeName ?? 'Unknown Challenge',
        type:          null,
        points:        entries[0]?.pointsAwarded ?? null,
        startDate:     null,
        endDate:       null,
        difficulty:    null,
        frequency:     null,
        coverImage:    null,
        status:        null,
      };
      return { challenge, entries };
    });
  })();

  const totalPoints = myEntries.reduce((sum, e) => sum + (e.pointsAwarded ?? 0), 0);

  const isLoading = !challengesReady || entriesLoading || currentUser === undefined;

  const handleEntryDeleted = useCallback((deletedId) => {
    setMyEntries(prev => prev.filter(e => e.id !== deletedId));
  }, []);

  // Loading skeleton
  if (isLoading) {
    return (
      <>
        <style>{`@keyframes ccPulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }`}</style>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
          {[120, 200, 160].map((h, i) => (
            <div key={i} style={{ height: h, background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)', animation: 'ccPulse 1.4s ease-in-out infinite', animationDelay: `${i * 0.1}s` }} />
          ))}
        </div>
      </>
    );
  }

  // No campus / not logged in
  if (!campusId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4rem 1rem', gap: '0.75rem', opacity: 0.6 }}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
          No campus assigned
        </p>
        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: '28ch', lineHeight: 1.5 }}>
          Your account doesn't have a campus set yet. Contact your administrator.
        </p>
      </div>
    );
  }

  return (
    <>
      <style>{`
        .cc-hscroll::-webkit-scrollbar { display: none; }
        @keyframes ccFeedSpin { to { transform: rotate(360deg); } }
        @keyframes ccFadeUp   { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', animation: 'ccFadeUp 0.3s ease-out', width: '100%' }}>

        {/* Welcome card */}
        <CampusWelcomeCard campusId={campusId} />

        {/* Stats bar */}
        <StatsBar
          challengeCount={challengeGroups.length}
          entryCount={myEntries.length}
          totalPoints={totalPoints}
        />

        {/* Paired challenge → entries blocks */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {/* Section header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
            <div style={{
              width: 32, height: 32, borderRadius: 'var(--radius-sm)',
              background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
              border: '1.5px solid var(--brand-primary)',
              display: 'grid', placeItems: 'center', flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round">
                <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
                <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
                <line x1="6" y1="1" x2="6" y2="4"/>
                <line x1="10" y1="1" x2="10" y2="4"/>
                <line x1="14" y1="1" x2="14" y2="4"/>
              </svg>
            </div>
            <h3 style={{
              margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
              fontSize: '1rem', color: 'var(--text-primary)', letterSpacing: '-0.01em', flex: 1,
            }}>
              My Challenge Contributions
              {challengeGroups.length > 0 && (
                <span style={{ marginLeft: '0.45rem', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  ({challengeGroups.length} {challengeGroups.length === 1 ? 'challenge' : 'challenges'})
                </span>
              )}
            </h3>
          </div>

          {entriesLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
              <div style={{ width: 28, height: 28, border: '3px solid var(--card-border)', borderTopColor: 'var(--brand-primary)', borderRadius: '50%', animation: 'ccFeedSpin 0.75s linear infinite' }} />
            </div>
          ) : challengeGroups.length === 0 ? (
            <EmptyState
              icon={
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
                  <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
                  <line x1="6" y1="1" x2="6" y2="4"/>
                  <line x1="10" y1="1" x2="10" y2="4"/>
                  <line x1="14" y1="1" x2="14" y2="4"/>
                </svg>
              }
              title="No contributions yet"
              body="Submit an entry to a challenge and it'll appear here, grouped under its challenge."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {challengeGroups.map(({ challenge, entries }) => (
                <ChallengeEntryBlock
                  key={challenge.id}
                  challenge={challenge}
                  entries={entries}
                  onEntryDeleted={handleEntryDeleted}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}