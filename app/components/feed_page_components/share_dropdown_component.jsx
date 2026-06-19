'use client';

/**
 * share_dropdown_component.jsx
 * Path: app/components/feed_page_components/share_dropdown_component.jsx
 *
 * Changes in this version:
 *  - "Share to" sub-panel renders inline directly below the row
 *    (no floating side panel, no hover needed — click to expand/collapse)
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  PLATFORMS,
  shareInternally,
  shareToExternal,
} from '@/app/utils/web_share';

// ── SVG icons ─────────────────────────────────────────────────────────────────

function IconShare() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
    </svg>
  );
}

function IconLink() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
    </svg>
  );
}

function IconChevronDown({ flipped = false }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ transition: 'transform 0.2s', transform: flipped ? 'rotate(180deg)' : 'rotate(0deg)' }}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  );
}

const PLATFORM_ICONS = {
  x: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  ),
  facebook: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  ),
  linkedin: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  ),
  whatsapp: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
    </svg>
  ),
  telegram: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
    </svg>
  ),
  instagram: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"/>
    </svg>
  ),
};

// ── Toast ─────────────────────────────────────────────────────────────────────
function Toast({ message, visible }) {
  return (
    <div style={{
      position: 'fixed', bottom: '1.5rem', left: '50%',
      transform: `translateX(-50%) translateY(${visible ? '0' : '12px'})`,
      opacity: visible ? 1 : 0, transition: 'opacity 0.22s, transform 0.22s',
      pointerEvents: 'none', zIndex: 9999,
      background: 'var(--card-bg)',
      borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--brand-primary)',
      borderRadius: 'var(--radius-pill)', padding: '0.55rem 1.15rem',
      fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 700,
      color: 'var(--brand-primary)',
      boxShadow: '0 8px 28px rgba(0,0,0,0.22)',
      whiteSpace: 'nowrap',
    }}>
      {message}
    </div>
  );
}

// ── Portal menu ───────────────────────────────────────────────────────────────
function PortalMenu({ anchorRef, align, children }) {
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (!anchorRef.current) return;

    function reposition() {
      const rect = anchorRef.current.getBoundingClientRect();
      setCoords({
        top:   rect.bottom + window.scrollY + 6,
        left:  align === 'left'  ? rect.left  + window.scrollX : undefined,
        right: align === 'right' ? window.innerWidth - rect.right - window.scrollX : undefined,
      });
    }

    reposition();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [anchorRef, align]);

  if (!coords) return null;

  return createPortal(
    <div style={{
      position: 'absolute',
      top:      coords.top,
      left:     coords.left,
      right:    coords.right,
      zIndex:   9990,
    }}>
      {children}
    </div>,
    document.body,
  );
}

// ── Trigger Button ────────────────────────────────────────────────────────────
function TriggerButton({ triggerRef, open, onClick, triggerStyle, triggerClassName, triggerContent }) {
  const [hovered, setHovered] = useState(false);
  const highlighted = open || hovered;

  return (
    <button
      ref={triggerRef}
      onClick={onClick}
      aria-label="Share post"
      aria-expanded={open}
      className={triggerClassName}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.45rem',
        background: highlighted ? 'var(--surface-alt)' : 'transparent',
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderColor: highlighted ? 'var(--brand-primary)' : 'var(--card-border)',
        borderRadius: 'var(--radius-pill)',
        padding: '0.42rem 0.85rem 0.42rem 0.52rem',
        fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 700,
        color: 'var(--brand-primary)',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background 0.15s, transform 0.15s',
        transform: hovered ? 'scale(1.02)' : 'scale(1)',
        flexShrink: 0,
        ...triggerStyle,
      }}
    >
      {triggerContent ?? (
        <>
          <div style={{
            width: 26, height: 26, borderRadius: '50%',
            background: 'var(--surface-alt)',
            display: 'grid', placeItems: 'center', flexShrink: 0,
          }}>
            <IconShare />
          </div>
          Share
        </>
      )}
    </button>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function MenuRow({ onClick, disabled, loading, icon, label, sublabel, hasBorderBottom }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.65rem',
        width: '100%', padding: '0.7rem 0.85rem',
        background: hovered ? 'var(--surface-alt)' : 'transparent',
        border: 'none',
        borderBottomWidth: hasBorderBottom ? '1px' : '0',
        borderBottomStyle: hasBorderBottom ? 'solid' : 'none',
        borderBottomColor: hasBorderBottom ? 'var(--card-border)' : 'transparent',
        fontFamily: 'var(--font-body)', fontSize: '0.85rem', fontWeight: 600,
        color: 'var(--text-primary)', cursor: disabled ? 'not-allowed' : 'pointer',
        textAlign: 'left', transition: 'background 0.1s',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
        background: 'rgba(77,184,154,0.15)',
        borderWidth: '1.5px', borderStyle: 'solid', borderColor: 'rgba(77,184,154,0.3)',
        display: 'grid', placeItems: 'center', color: 'var(--brand-primary)',
      }}>
        {loading
          ? <span style={{ width: 10, height: 10, borderWidth: '2px', borderStyle: 'solid', borderColor: 'var(--brand-primary)', borderTopColor: 'transparent', borderRadius: '50%', display: 'block', animation: 'shareSpin 0.6s linear infinite' }}/>
          : icon
        }
      </span>
      <div>
        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{label}</div>
        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400, marginTop: '0.1rem' }}>{sublabel}</div>
      </div>
    </button>
  );
}

function PlatformRow({ platform, isLast, isLoading, anyLoading, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={anyLoading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.6rem',
        width: '100%', padding: '0.6rem 0.85rem',
        background: hovered ? 'var(--surface-alt)' : 'transparent',
        border: 'none',
        borderBottomWidth: isLast ? '0' : '1px',
        borderBottomStyle: isLast ? 'none' : 'solid',
        borderBottomColor: isLast ? 'transparent' : 'var(--card-border)',
        fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 500,
        color: 'var(--text-primary)', cursor: anyLoading ? 'wait' : 'pointer',
        textAlign: 'left', transition: 'background 0.08s',
        opacity: anyLoading && !isLoading ? 0.5 : 1,
      }}
    >
      <span style={{
        width: 26, height: 26, borderRadius: '6px', flexShrink: 0,
        background: `${platform.color}18`,
        borderWidth: '1.5px', borderStyle: 'solid', borderColor: `${platform.color}40`,
        display: 'grid', placeItems: 'center',
        color: platform.color,
      }}>
        {isLoading
          ? <span style={{ width: 10, height: 10, borderWidth: '2px', borderStyle: 'solid', borderColor: platform.color, borderTopColor: 'transparent', borderRadius: '50%', display: 'block', animation: 'shareSpin 0.6s linear infinite' }}/>
          : PLATFORM_ICONS[platform.icon]
        }
      </span>
      {platform.label}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function ShareDropdown({
  postId,
  postText      = '',
  hashtags      = [],
  mediaFiles    = [],
  align         = 'right',
  triggerStyle,
  triggerClassName,
  triggerContent,
  onShared,
}) {
  const [open,         setOpen]         = useState(false);
  const [subOpen,      setSubOpen]      = useState(false);
  const [toastMsg,     setToastMsg]     = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [loading,      setLoading]      = useState(null);

  const triggerRef = useRef(null);
  const wrapperRef = useRef(null);
  const toastTimer = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (wrapperRef.current?.contains(e.target)) return;
      if (e.target.closest?.('[data-share-portal]')) return;
      setOpen(false);
      setSubOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const showToast = useCallback((msg) => {
    clearTimeout(toastTimer.current);
    setToastMsg(msg);
    setToastVisible(true);
    toastTimer.current = setTimeout(() => setToastVisible(false), 3000);
  }, []);

  const handleInternalShare = async () => {
    setLoading('internal');
    const result = await shareInternally({ postId, text: postText });
    setLoading(null);
    setOpen(false);
    setSubOpen(false);
    onShared?.();
    showToast(result.message || (result.ok ? '✓ Shared!' : 'Could not share.'));
  };

  const handleExternalShare = async (platformId) => {
    setLoading(platformId);
    const result = await shareToExternal(platformId, {
      postId, text: postText, hashtags, files: mediaFiles,
    });
    setLoading(null);
    setOpen(false);
    setSubOpen(false);
    onShared?.();
    if (result?.message) showToast(result.message);
  };

  return (
    <>
      <div ref={wrapperRef} style={{ position: 'relative', display: 'inline-block' }}>

        <TriggerButton
          triggerRef={triggerRef}
          open={open}
          onClick={() => { setOpen(o => !o); setSubOpen(false); }}
          triggerStyle={triggerStyle}
          triggerClassName={triggerClassName}
          triggerContent={triggerContent}
        />

        {/* ── Main dropdown portal ── */}
        {open && (
          <PortalMenu anchorRef={triggerRef} align={align}>
            <div
              data-share-portal="true"
              style={{
                background:   'var(--card-bg)',
                borderWidth:  '2px',
                borderStyle:  'solid',
                borderColor:  'var(--card-border)',
                borderRadius: 'var(--radius-md)',
                boxShadow:    '0 12px 36px rgba(0,0,0,0.22)',
                minWidth:     210,
                overflow:     'hidden',
                animation:    'shareMenuIn 0.16s cubic-bezier(.34,1.56,.64,1)',
              }}
            >
              {/* Header */}
              <div style={{
                padding:           '0.45rem 0.85rem',
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                borderBottomColor: 'var(--card-border)',
                fontFamily:        'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                color:             'var(--text-muted)', letterSpacing: '0.07em',
                background:        'var(--surface-alt)',
              }}>
                SHARE OPTIONS
              </div>

              {/* Share internally */}
              <MenuRow
                onClick={handleInternalShare}
                disabled={loading === 'internal'}
                loading={loading === 'internal'}
                icon={<IconLink />}
                label="Share"
                sublabel="Copy link on Ambag+"
                hasBorderBottom
              />

              {/* Share to external — click to expand/collapse inline sub-panel */}
              <div>
                {/* "Share to" row — acts as a toggle */}
                <ExternalMenuRow
                  subOpen={subOpen}
                  onClick={() => setSubOpen(s => !s)}
                />

                {/* Inline sub-panel, rendered directly below the row */}
                {subOpen && (
                  <div
                    data-share-portal="true"
                    style={{
                      borderTopWidth: '1px',
                      borderTopStyle: 'solid',
                      borderTopColor: 'var(--card-border)',
                      background:     'var(--surface-alt)',
                      animation:      'subPanelIn 0.18s cubic-bezier(.34,1.4,.64,1)',
                      overflow:       'hidden',
                    }}
                  >
                    <div style={{
                      padding:           '0.35rem 0.85rem',
                      borderBottomWidth: '1px',
                      borderBottomStyle: 'solid',
                      borderBottomColor: 'var(--card-border)',
                      fontFamily:        'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
                      color:             'var(--text-muted)', letterSpacing: '0.07em',
                    }}>
                      SHARE TO PLATFORM
                    </div>
                    {PLATFORMS.map((platform, i) => {
                      const isLast    = i === PLATFORMS.length - 1;
                      const isLoading = loading === platform.id;
                      return (
                        <PlatformRow
                          key={platform.id}
                          platform={platform}
                          isLast={isLast}
                          isLoading={isLoading}
                          anyLoading={!!loading}
                          onClick={() => handleExternalShare(platform.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </PortalMenu>
        )}
      </div>

      <Toast message={toastMsg} visible={toastVisible} />

      <style>{`
        @keyframes shareMenuIn {
          from { opacity: 0; transform: scale(0.94) translateY(-4px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        @keyframes subPanelIn {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0);    }
        }
        @keyframes shareSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
}

// ── ExternalMenuRow — now a click toggle with chevron ─────────────────────────
function ExternalMenuRow({ subOpen, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        width: '100%', padding: '0.7rem 0.85rem',
        background: subOpen || hovered ? 'var(--surface-alt)' : 'transparent',
        border: 'none',
        fontFamily: 'var(--font-body)', fontSize: '0.85rem', fontWeight: 600,
        color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left',
        transition: 'background 0.1s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        <span style={{
          width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
          background: 'rgba(77,184,154,0.15)',
          borderWidth: '1.5px', borderStyle: 'solid', borderColor: 'rgba(77,184,154,0.3)',
          display: 'grid', placeItems: 'center', color: 'var(--brand-primary)',
        }}>
          <IconShare />
        </span>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>Share to</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400, marginTop: '0.1rem' }}>Social platforms</div>
        </div>
      </div>
      {/* Chevron rotates to indicate open/closed */}
      <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
        <IconChevronDown flipped={subOpen} />
      </span>
    </button>
  );
}