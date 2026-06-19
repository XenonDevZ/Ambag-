'use client';

/**
 * confirmation_modal.jsx
 * Path: app/components/shared/confirmation_modal.jsx
 *
 * A reusable delete-confirmation modal used when a user attempts to delete
 * their own contribution (post, story, or challenge entry).  It warns them
 * that Contribution Points (CP) will be deducted and surfaces the exact
 * amount that will be removed so they can make an informed decision.
 *
 * Props
 * ─────
 *  open          boolean          – controls visibility
 *  onConfirm     () => void        – called when the user presses "Delete"
 *  onCancel      () => void        – called when the user dismisses the modal
 *  loading       boolean          – shows a spinner and disables buttons while
 *                                   the delete + deduction are in-flight
 *  title         string?          – modal heading  (default: "Delete Contribution?")
 *  description   string?          – optional sub-text below the heading
 *  pointsToDeduct number?         – if > 0, shows a CP-deduction warning chip
 *  confirmLabel  string?          – text for the danger button (default: "Yes, Delete")
 *  cancelLabel   string?          – text for the cancel button (default: "Cancel")
 */

import { useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

export default function DeleteConfirmationModal({
  open,
  onConfirm,
  onCancel,
  loading = false,
  title = 'Delete Contribution?',
  description,
  pointsToDeduct,
  confirmLabel = 'Yes, Delete',
  cancelLabel  = 'Cancel',
}) {
  const overlayRef = useRef(null);
  const confirmRef = useRef(null);

  /* ── Keyboard handling ──────────────────────────────────────────────────── */
  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === 'Escape' && !loading) onCancel?.();
      if (e.key === 'Enter'  && !loading) onConfirm?.();
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, loading, onCancel, onConfirm]);

  /* ── Body scroll-lock ───────────────────────────────────────────────────── */
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  /* ── Focus the confirm button on open ──────────────────────────────────── */
  useEffect(() => {
    if (open) setTimeout(() => confirmRef.current?.focus(), 80);
  }, [open]);

  const handleOverlay = useCallback((e) => {
    if (e.target === overlayRef.current && !loading) onCancel?.();
  }, [loading, onCancel]);

  const showPoints = typeof pointsToDeduct === 'number' && pointsToDeduct > 0;

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={overlayRef}
      onClick={handleOverlay}
      style={{
        position:        'fixed',
        inset:           0,
        zIndex:          2147483647,
        display:         'flex',
        alignItems:      'center',
        justifyContent:  'center',
        padding:         '1rem',
        background:      'rgba(0,0,0,0.65)',
        backdropFilter:  'blur(7px)',
        WebkitBackdropFilter: 'blur(7px)',
        animation:       'dcfm_fadeIn 0.18s ease forwards',
      }}
    >
      {/* ── Dialog box ── */}
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dcfm-title"
        aria-describedby="dcfm-body"
        style={{
          position:     'relative',
          width:        '100%',
          maxWidth:     440,
          background:   'var(--card-bg)',
          border:       '1.5px solid rgba(239,68,68,0.35)',
          borderRadius: 'var(--radius-lg, 16px)',
          boxShadow:    '0 28px 72px rgba(0,0,0,0.45), 0 0 0 1px rgba(239,68,68,0.08)',
          overflow:     'hidden',
          animation:    'dcfm_slideUp 0.22s cubic-bezier(0.34,1.35,0.64,1) forwards',
        }}
      >
        {/* ── Top danger stripe ── */}
        <div style={{
          height:     3,
          background: 'linear-gradient(90deg, #ef4444 0%, #f97316 50%, #ef4444 100%)',
          backgroundSize: '200% 100%',
          animation: loading ? 'dcfm_stripe 1.2s linear infinite' : 'none',
        }} />

        {/* ── Content ── */}
        <div style={{ padding: '1.5rem 1.75rem 1.25rem' }}>

          {/* Icon + Title */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', marginBottom: '0.85rem' }}>
            {/* Icon circle */}
            <div style={{
              flexShrink:   0,
              width:        44,
              height:       44,
              borderRadius: '50%',
              background:   'rgba(239,68,68,0.1)',
              border:       '1.5px solid rgba(239,68,68,0.28)',
              display:      'grid',
              placeItems:   'center',
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                <path d="M10 11v6M14 11v6"/>
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
              </svg>
            </div>

            <div style={{ flex: 1 }}>
              <h2
                id="dcfm-title"
                style={{
                  margin:      '0 0 0.3rem',
                  fontFamily:  'var(--font-display, sans-serif)',
                  fontWeight:  800,
                  fontSize:    '1.05rem',
                  color:       'var(--text-primary)',
                  lineHeight:  1.25,
                  letterSpacing: '-0.01em',
                }}
              >
                {title}
              </h2>
              <p
                id="dcfm-body"
                style={{
                  margin:     0,
                  fontFamily: 'var(--font-body, sans-serif)',
                  fontSize:   '0.82rem',
                  color:      'var(--text-muted)',
                  lineHeight: 1.55,
                }}
              >
                {description ?? 'This action cannot be undone and your contribution will be permanently removed.'}
              </p>
            </div>
          </div>

          {/* ── CP deduction warning ── */}
          {showPoints && (
            <div style={{
              display:      'flex',
              alignItems:   'center',
              gap:          '0.6rem',
              padding:      '0.7rem 0.9rem',
              marginBottom: '1.1rem',
              background:   'rgba(239,68,68,0.06)',
              border:       '1.5px solid rgba(239,68,68,0.22)',
              borderRadius: 'var(--radius-md, 10px)',
            }}>
              {/* Points icon */}
              <div style={{
                flexShrink:   0,
                width:        32,
                height:       32,
                borderRadius: '50%',
                background:   'rgba(239,68,68,0.1)',
                border:       '1px solid rgba(239,68,68,0.3)',
                display:      'grid',
                placeItems:   'center',
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                  stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
              </div>

              <div style={{ flex: 1 }}>
                <p style={{
                  margin:     0,
                  fontFamily: 'var(--font-body, sans-serif)',
                  fontWeight: 700,
                  fontSize:   '0.78rem',
                  color:      '#ef4444',
                  lineHeight: 1.3,
                }}>
                  {pointsToDeduct} CP will be deducted
                </p>
                <p style={{
                  margin:     '0.18rem 0 0',
                  fontFamily: 'var(--font-body, sans-serif)',
                  fontSize:   '0.7rem',
                  color:      'var(--text-muted)',
                  lineHeight: 1.4,
                }}>
                  The Contribution Points awarded for this post will be removed from your balance.
                </p>
              </div>
            </div>
          )}

          {/* ── Buttons ── */}
          <div style={{
            display:        'flex',
            gap:            '0.65rem',
            justifyContent: 'flex-end',
          }}>
            {/* Cancel */}
            <button
              onClick={() => !loading && onCancel?.()}
              disabled={loading}
              style={{
                padding:      '0.55rem 1.15rem',
                background:   'var(--surface-alt)',
                border:       '1.5px solid var(--card-border, rgba(255,255,255,0.12))',
                borderRadius: 'var(--radius-pill, 999px)',
                fontFamily:   'var(--font-body, sans-serif)',
                fontWeight:   600,
                fontSize:     '0.82rem',
                color:        'var(--text-primary)',
                cursor:       loading ? 'not-allowed' : 'pointer',
                opacity:      loading ? 0.5 : 1,
                transition:   'opacity 0.15s, background 0.15s',
              }}
              onMouseEnter={e => { if (!loading) e.currentTarget.style.background = 'var(--card-border)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; }}
            >
              {cancelLabel}
            </button>

            {/* Confirm / Delete */}
            <button
              ref={confirmRef}
              onClick={() => !loading && onConfirm?.()}
              disabled={loading}
              style={{
                display:      'flex',
                alignItems:   'center',
                gap:          '0.4rem',
                padding:      '0.55rem 1.25rem',
                background:   loading ? 'rgba(239,68,68,0.55)' : '#ef4444',
                border:       '1.5px solid #ef4444',
                borderRadius: 'var(--radius-pill, 999px)',
                fontFamily:   'var(--font-body, sans-serif)',
                fontWeight:   700,
                fontSize:     '0.82rem',
                color:        '#fff',
                cursor:       loading ? 'not-allowed' : 'pointer',
                transition:   'background 0.15s, opacity 0.15s, transform 0.1s',
                transform:    'scale(1)',
              }}
              onMouseEnter={e => { if (!loading) { e.currentTarget.style.background = '#dc2626'; e.currentTarget.style.transform = 'scale(1.02)'; } }}
              onMouseLeave={e => { e.currentTarget.style.background = loading ? 'rgba(239,68,68,0.55)' : '#ef4444'; e.currentTarget.style.transform = 'scale(1)'; }}
            >
              {loading ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                  style={{ animation: 'dcfm_spin 0.7s linear infinite', flexShrink: 0 }}>
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ flexShrink: 0 }}>
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg>
              )}
              {loading ? 'Deleting…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes dcfm_fadeIn  { from { opacity: 0; }              to { opacity: 1; } }
        @keyframes dcfm_slideUp {
          from { opacity: 0; transform: translateY(18px) scale(0.96); }
          to   { opacity: 1; transform: translateY(0)    scale(1);    }
        }
        @keyframes dcfm_spin    { to { transform: rotate(360deg); } }
        @keyframes dcfm_stripe  {
          0%   { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>,
    document.body
  );
}