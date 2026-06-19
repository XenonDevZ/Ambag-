'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function maskPassword(password) {
  if (!password) return '••••••••';
  return '•'.repeat(Math.max(8, password.length));
}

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

// ─── Inline detail row ────────────────────────────────────────────────────────
function DetailRow({ label, value, mono }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
      <span style={{
        fontFamily: 'var(--font-body)',
        fontSize: '0.6rem',
        fontWeight: 700,
        color: 'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        lineHeight: 1,
      }}>
        {label}
      </span>
      <span style={{
        fontFamily: mono ? 'monospace' : 'var(--font-body)',
        fontSize: '0.82rem',
        fontWeight: 600,
        color: 'var(--text-primary)',
        lineHeight: 1.4,
        wordBreak: 'break-all',
      }}>
        {value || '—'}
      </span>
    </div>
  );
}

// ─── Section divider ──────────────────────────────────────────────────────────
function SectionDivider({ label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: '0.1rem 0' }}>
      <div style={{ flex: 1, height: '1px', background: 'var(--brand-primary)', opacity: 0.18 }} />
      <span style={{
        fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 800,
        color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.1em',
        opacity: 0.6, whiteSpace: 'nowrap',
      }}>{label}</span>
      <div style={{ flex: 1, height: '1px', background: 'var(--brand-primary)', opacity: 0.18 }} />
    </div>
  );
}

// ─── Main Modal ───────────────────────────────────────────────────────────────
export default function AccountDetailsModal({ account, onClose }) {
  const isMobile   = useIsMobile();
  const overlayRef = useRef(null);
  const [closing,      setClosing]      = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const displayName = account.displayName
    || [account.firstName, account.lastName].filter(Boolean).join(' ')
    || 'Campus Admin';

  const primaryEmail = account.emails?.[0] || account.email || '—';

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose]);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [handleClose]);

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) handleClose();
  };

  const overlayStyle = {
    position: 'fixed', inset: 0, zIndex: 9998,
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
    display: 'flex',
    alignItems: isMobile ? 'flex-end' : 'center',
    justifyContent: 'center',
    padding: isMobile ? 0 : '1rem',
    animation: closing ? 'admFadeOut 0.22s ease forwards' : 'admFadeIn 0.22s ease forwards',
  };

  const modalStyle = isMobile ? {
    background: 'var(--card-bg)',
    border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
    boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: '100%',
    height: '92dvh', maxHeight: '92dvh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    animation: closing
      ? 'admMobileSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards'
      : 'admMobileSlideIn 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards',
  } : {
    background: 'var(--card-bg)',
    border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl)',
    boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: 520,
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    animation: closing
      ? 'admSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards'
      : 'admSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
  };

  return createPortal(
    <div ref={overlayRef} onClick={handleOverlayClick} style={overlayStyle}>
      <div style={modalStyle}>

        {/* Mobile drag handle */}
        {isMobile && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '0.65rem', paddingBottom: '0.1rem', flexShrink: 0 }}>
            <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--card-border)' }} />
          </div>
        )}

        {/* ── Header bar ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: isMobile ? '0.75rem 1rem 0.5rem' : '1.1rem 1.5rem 0',
          flexShrink: 0,
        }}>
          <div>
            <h2 style={{
              margin: 0,
              fontFamily: 'var(--font-display)', fontWeight: 800,
              fontSize: isMobile ? '1rem' : '1.1rem',
              color: 'var(--brand-primary)', letterSpacing: '-0.01em',
            }}>
              Account Details
            </h2>
            {account.campusLabel && (
              <p style={{
                margin: '0.12rem 0 0',
                fontFamily: 'var(--font-body)', fontSize: '0.7rem',
                color: 'var(--text-muted)', fontWeight: 600,
              }}>
                {account.campusLabel}
              </p>
            )}
          </div>
          <button
            onClick={handleClose}
            style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)',
              display: 'grid', placeItems: 'center', cursor: 'pointer',
              color: 'var(--text-muted)', transition: 'background 0.15s, color 0.15s',
              flexShrink: 0, WebkitTapHighlightColor: 'transparent',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.color = 'var(--text-inverse)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-alt)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div style={{
          flex: 1, overflowY: 'auto',
          padding: isMobile ? '0.85rem 1rem 1.25rem' : '1.1rem 1.5rem 1.5rem',
          scrollbarWidth: 'none',
          display: 'flex', flexDirection: 'column', gap: '1rem',
        }}>

          {/* ── ID-card style display card ── */}
          <div style={{
            background: 'var(--surface-alt)',
            border: '1.5px solid var(--brand-primary)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            position: 'relative',
          }}>
            {/* Subtle brand gradient overlay */}
            <div style={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(135deg, rgba(var(--brand-primary-rgb,77,184,154),0.05) 0%, transparent 55%)',
              pointerEvents: 'none', zIndex: 0,
            }} />

            {/* ── Top half: avatar + name/email/password ── */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '1rem',
              padding: '1.1rem 1.25rem 1rem',
              position: 'relative', zIndex: 1,
            }}>
              {/* Avatar — larger in the detail view */}
              <div style={{
                flexShrink: 0,
                width: 72, height: 72,
                borderRadius: '50%',
                border: '2.5px solid var(--brand-primary)',
                background: 'var(--card-bg)',
                overflow: 'hidden',
                position: 'relative',
                boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
              }}>
                {account.profilePicture?.url ? (
                  <img
                    src={account.profilePicture.url}
                    alt={displayName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : account.avatarUrl ? (
                  <img
                    src={account.avatarUrl}
                    alt={displayName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <Image
                    src="/assets/logos/nu_logo.png"
                    alt="NU Logo"
                    fill
                    style={{ objectFit: 'contain', padding: '8px' }}
                  />
                )}
              </div>

              {/* Name / email / password */}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                {/* Display name */}
                <p style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: '1.1rem', color: 'var(--brand-primary)',
                  lineHeight: 1.2, letterSpacing: '0.01em',
                  overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                }}>
                  {displayName}
                </p>

                {/* Account email */}
                <p style={{
                  margin: 0,
                  fontFamily: 'var(--font-body)', fontSize: '0.78rem',
                  fontWeight: 600, color: 'var(--brand-primary)', opacity: 0.75,
                  lineHeight: 1.35,
                  overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                }}>
                  {account.accountEmail || primaryEmail}
                </p>

                {/* Password row with reveal toggle */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.05rem' }}>
                  <span style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    letterSpacing: showPassword ? '0.01em' : '0.07em',
                    lineHeight: 1,
                    flex: 1,
                    overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                  }}>
                    {showPassword ? (account.password || '(not stored)') : maskPassword(account.password)}
                  </span>
                  <button
                    onClick={() => setShowPassword(p => !p)}
                    title={showPassword ? 'Hide password' : 'Reveal password'}
                    style={{
                      flexShrink: 0, width: 22, height: 22, borderRadius: '50%',
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      color: 'var(--text-muted)', display: 'grid', placeItems: 'center',
                      padding: 0, transition: 'color 0.15s',
                      WebkitTapHighlightColor: 'transparent',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--brand-primary)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                  >
                    {showPassword ? (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: '1px', background: 'var(--brand-primary)', opacity: 0.2, margin: '0 1rem' }} />

            {/* ── Bottom half: left column + right column ── */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              position: 'relative', zIndex: 1,
            }}>
              {/* Left: College dept + Faculty ID */}
              <div style={{
                padding: '0.85rem 1.1rem 1rem',
                borderRight: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.2)',
                display: 'flex', flexDirection: 'column', gap: '0.65rem',
              }}>
                <DetailRow label="College Dept" value={account.collegeDept} />
                <DetailRow label="Faculty ID"   value={account.facultyId}   />
              </div>

              {/* Right: Contact numbers + Alt emails */}
              <div style={{
                padding: '0.85rem 1.1rem 1rem',
                display: 'flex', flexDirection: 'column', gap: '0.55rem',
              }}>
                {/* Contact numbers */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <span style={{
                    fontFamily: 'var(--font-body)', fontSize: '0.64rem', fontWeight: 800,
                    color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.07em', lineHeight: 1,
                  }}>
                    Contact numbers:
                  </span>
                  {(account.contacts || []).length > 0
                    ? account.contacts.slice(0, 2).map((c, i) => (
                        <span key={i} style={{
                          fontFamily: 'var(--font-body)', fontSize: '0.72rem',
                          fontWeight: 500, color: 'var(--text-muted)', lineHeight: 1.4,
                          overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                        }}>• {c}</span>
                      ))
                    : <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)', lineHeight: 1.4 }}>• —</span>
                  }
                </div>

                {/* Alternative emails */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <span style={{
                    fontFamily: 'var(--font-body)', fontSize: '0.64rem', fontWeight: 800,
                    color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.07em', lineHeight: 1,
                    marginTop: '0.2rem',
                  }}>
                    Alternative Emails:
                  </span>
                  {(account.emails || []).length > 0
                    ? account.emails.slice(0, 2).map((e, i) => (
                        <span key={i} style={{
                          fontFamily: 'var(--font-body)', fontSize: '0.72rem',
                          fontWeight: 500, color: 'var(--text-muted)', lineHeight: 1.4,
                          overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                        }}>• {e}</span>
                      ))
                    : <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)', lineHeight: 1.4 }}>• —</span>
                  }
                </div>
              </div>
            </div>
          </div>

          {/* ── Extended details section ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>

            <SectionDivider label="Account Info" />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <DetailRow label="First Name"    value={account.firstName} />
              <DetailRow label="Last Name"     value={account.lastName}  />
            </div>

            <DetailRow label="Account Email" value={account.accountEmail || account.emails?.[0] || account.email} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <DetailRow label="College / Dept" value={account.collegeDept} />
              <DetailRow label="Faculty ID"      value={account.facultyId}  />
            </div>

            {account.campusLabel && (
              <DetailRow label="Campus" value={account.campusLabel} />
            )}

            <SectionDivider label="Contact & Emails" />

            {(account.contacts || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <span style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
                  color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em',
                }}>
                  Contact Numbers
                </span>
                {account.contacts.map((c, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%',
                      background: i === 0 ? 'var(--brand-primary)' : 'var(--surface-alt)',
                      border: i === 0 ? 'none' : '1.5px solid var(--brand-primary)',
                      display: 'grid', placeItems: 'center', flexShrink: 0,
                    }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.6rem', color: i === 0 ? 'var(--text-inverse)' : 'var(--brand-primary)' }}>{i + 1}</span>
                    </div>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.4 }}>{c}</span>
                  </div>
                ))}
              </div>
            )}

            {(account.emails || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <span style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
                  color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em',
                }}>
                  Alternative Emails
                </span>
                {account.emails.map((e, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%',
                      background: i === 0 ? 'var(--brand-primary)' : 'var(--surface-alt)',
                      border: i === 0 ? 'none' : '1.5px solid var(--brand-primary)',
                      display: 'grid', placeItems: 'center', flexShrink: 0,
                    }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.6rem', color: i === 0 ? 'var(--text-inverse)' : 'var(--brand-primary)' }}>{i + 1}</span>
                    </div>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.4, wordBreak: 'break-all' }}>{e}</span>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

        {/* ── Footer ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
          padding: isMobile ? '0.85rem 1rem' : '0.9rem 1.5rem',
          borderTop: '1.5px solid var(--card-border)',
          background: 'var(--card-bg)', flexShrink: 0,
        }}>
          <button
            onClick={handleClose}
            style={{
              padding: '0.55rem 1.5rem',
              background: 'var(--brand-primary)', border: 'none',
              borderRadius: 'var(--radius-md)', cursor: 'pointer',
              fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem',
              color: 'var(--text-inverse)',
              boxShadow: 'var(--card-shadow)',
              transition: 'transform 0.15s, box-shadow 0.15s',
              WebkitTapHighlightColor: 'transparent',
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'var(--card-shadow)'; }}
          >
            Close
          </button>
        </div>

      </div>

      <style>{`
        @keyframes admFadeIn         { from { opacity: 0; } to { opacity: 1; } }
        @keyframes admFadeOut        { from { opacity: 1; } to { opacity: 0; } }
        @keyframes admSlideIn        { from { opacity: 0; transform: scale(0.95) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes admSlideOut       { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
        @keyframes admMobileSlideIn  { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes admMobileSlideOut { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(40px); } }
      `}</style>
    </div>,
    document.body
  );
}
