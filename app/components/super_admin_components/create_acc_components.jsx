'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/app/lib/firebase'; // ← adjust path if your client firebase export differs
import CreateAccountModal from './create_acc_modal';
import AccountDetailsModal from './acc_details_modal';

// ─── Campus Data ──────────────────────────────────────────────────────────────
const NU_CAMPUSES = [
  { id: 'nu-manila',       label: 'NU Manila',          file: 'nu_main.png'         },
  { id: 'nu-nazareth',     label: 'NU Nazareth School', file: 'nu_naza.jpg'         },
  { id: 'nu-fairview',     label: 'NU Fairview',        file: 'nu_fairview.png'     },
  { id: 'nu-moa',          label: 'NU MOA',             file: 'nu_moa.jpg'          },
  { id: 'nu-laguna',       label: 'NU Laguna',          file: 'nu_laguna.jpg'       },
  { id: 'nu-dasmarinas',   label: 'NU Dasmariñas',      file: 'nu_dasma.jpg'        },
  { id: 'nu-lipa',         label: 'NU Lipa',            file: 'nu_lipa.jpg'         },
  { id: 'nu-baliwag',      label: 'NU Baliwag',         file: 'nu_baliwag.jpg'      },
  { id: 'nu-clark',        label: 'NU Clark',           file: 'nu_clark.jpg'        },
  { id: 'nu-east-ortigas', label: 'NU East Ortigas',    file: 'nu_east_ortigas.jpg' },
  { id: 'nu-bacolod',      label: 'NU Bacolod',         file: 'nu_bacolod.jpg'      },
  { id: 'nu-cebu',         label: 'NU Cebu',            file: 'nu_cebu.jpg'         },
  { id: 'nu-las-pinas',    label: 'NU Las Piñas',       file: 'nu_laspinas.jpg'     },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function maskPassword(password) {
  if (!password) return '••••••••';
  return '•'.repeat(Math.max(8, password.length));
}

/**
 * Normalise a Firestore campusAdmin doc so the card always reads `emails`
 * (the card uses account.emails ?? account.altEmails, but let's be explicit).
 */
function normaliseAccount(doc) {
  const data = doc.data ? doc.data() : doc; // support both QueryDocumentSnapshot and plain obj
  return {
    ...data,
    id: doc.id ?? data.uid,
    // Firestore stores alternative emails as `altEmails`; cards expect `emails`
    emails: data.emails ?? data.altEmails ?? [],
  };
}

// ─── Campus Carousel Card ─────────────────────────────────────────────────────
function CampusCarouselCard({ campus, isSelected, onClick }) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={() => onClick(campus)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flexShrink:    0,
        width:         '324px',
        height:        '198px',
        borderRadius:  'var(--radius-lg)',
        overflow:      'hidden',
        position:      'relative',
        cursor:        'pointer',
        border:        isSelected
          ? '2.5px solid var(--brand-primary)'
          : hovered
            ? '2px solid var(--brand-primary)'
            : '2px solid transparent',
        outline:       'none',
        background:    'var(--surface-alt)',
        transition:    'border-color 0.18s, transform 0.18s, box-shadow 0.18s',
        transform:     isSelected ? 'translateY(-4px) scale(1.03)' : hovered ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow:     isSelected
          ? '0 8px 28px rgba(0,0,0,0.35), 0 0 0 3px rgba(var(--brand-primary-rgb,77,184,154),0.25)'
          : hovered
            ? '0 4px 16px rgba(0,0,0,0.25)'
            : '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      <img
        src={`/assets/campuses/${campus.file}`}
        alt={campus.label}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'none', transition: 'filter 0.2s' }}
      />

      {isSelected && (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'rgba(var(--brand-primary-rgb,77,184,154),0.12)',
          pointerEvents: 'none',
        }} />
      )}

      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        padding: '0.75rem 0.9rem 0.8rem',
        background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 100%)',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '0.25rem',
      }}>
        <span style={{
          fontFamily: 'var(--font-display)', fontSize: '0.92rem', fontWeight: 700,
          color: '#fff', lineHeight: 1.2, letterSpacing: '0.01em', textShadow: '0 1px 4px rgba(0,0,0,0.5)',
        }}>
          {campus.label.replace('NU ', '')}
        </span>
        {isSelected && (
          <div style={{
            flexShrink: 0, width: 20, height: 20, borderRadius: '50%',
            background: 'var(--brand-primary)', display: 'grid', placeItems: 'center',
          }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
        )}
      </div>

      {isSelected && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--brand-primary)' }} />
      )}
    </button>
  );
}

// ─── Campus Carousel ──────────────────────────────────────────────────────────
function CampusCarousel({ selectedCampusId, onSelectCampus }) {
  const railRef   = useRef(null);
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
  }, []);

  const scroll = (dir) => railRef.current?.scrollBy({ left: dir * 600, behavior: 'smooth' });

  const arrowBtn = (dir, visible, onClick) => visible ? (
    <button
      onClick={onClick}
      style={{
        position: 'absolute',
        [dir === -1 ? 'left' : 'right']: '-14px',
        top: '50%', transform: 'translateY(-50%)', zIndex: 5,
        width: 32, height: 32, borderRadius: '50%',
        background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
        display: 'grid', placeItems: 'center', cursor: 'pointer',
        boxShadow: 'var(--card-shadow)', color: 'var(--brand-primary)', transition: 'background 0.15s',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        {dir === -1 ? <polyline points="15 18 9 12 15 6"/> : <polyline points="9 18 15 12 9 6"/>}
      </svg>
    </button>
  ) : null;

  return (
    <div style={{
      position: 'relative', background: 'var(--card-bg)',
      border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
      borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem',
    }}>
      <p style={{
        margin: '0 0 0.75rem', fontFamily: 'var(--font-body)', fontSize: '0.65rem',
        fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)',
      }}>
        Select Campus
      </p>
      <div style={{ position: 'relative' }}>
        {arrowBtn(-1, canLeft,  () => scroll(-1))}
        <div
          ref={railRef}
          onScroll={updateArrows}
          style={{
            display: 'flex', gap: '0.75rem',
            overflowX: 'auto', overflowY: 'visible',
            paddingBottom: '0.25rem', paddingTop: '0.15rem',
            paddingLeft: '0.1rem', paddingRight: '0.1rem',
            scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
          }}
        >
          {NU_CAMPUSES.map(campus => (
            <CampusCarouselCard
              key={campus.id}
              campus={campus}
              isSelected={selectedCampusId === campus.id}
              onClick={onSelectCampus}
            />
          ))}
        </div>
        {arrowBtn(1, canRight, () => scroll(1))}
      </div>
    </div>
  );
}

// ─── Admin Account Card ───────────────────────────────────────────────────────
function AdminAccountCard({ account, onClick }) {
  const [hovered, setHovered] = useState(false);

  const displayName = account.displayName
    || [account.firstName, account.lastName].filter(Boolean).join(' ')
    || 'Campus Admin';

  return (
    <button
      onClick={() => onClick(account)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '100%',
        background: 'var(--card-bg)',
        border: `1.5px solid ${hovered ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.08))'}`,
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        cursor: 'pointer',
        textAlign: 'left',
        boxShadow: hovered ? 'var(--card-shadow-hover)' : 'var(--card-shadow)',
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        transition: 'box-shadow 0.2s, border-color 0.2s, transform 0.2s',
        padding: 0,
        WebkitTapHighlightColor: 'transparent',
        position: 'relative',
      }}
    >
      {hovered && (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(135deg, rgba(var(--brand-primary-rgb,77,184,154),0.04) 0%, transparent 60%)',
          pointerEvents: 'none', zIndex: 0,
        }} />
      )}

      {/* ── Top: avatar + name/email/password ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', padding: '0.9rem 1rem 0.85rem', position: 'relative', zIndex: 1 }}>
        <div style={{
          flexShrink: 0, width: 52, height: 52, borderRadius: '50%',
          overflow: 'hidden', border: '2px solid var(--brand-primary)',
          background: 'var(--surface-alt)', position: 'relative',
        }}>
          {account.profilePicture?.url ? (
            <img src={account.profilePicture.url} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : account.avatarUrl ? (
            <img src={account.avatarUrl} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : (
            <Image src="/assets/logos/nu_logo.png" alt="NU Logo" fill style={{ objectFit: 'contain', padding: '6px' }} />
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{
            margin: '0 0 0.08rem', fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: '0.95rem', color: 'var(--brand-primary)', lineHeight: 1.25,
            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', letterSpacing: '0.01em',
          }}>{displayName}</p>
          <p style={{
            margin: '0 0 0.12rem', fontFamily: 'var(--font-body)', fontSize: '0.72rem',
            fontWeight: 600, color: 'var(--brand-primary)', opacity: 0.75, lineHeight: 1.35,
            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
          }}>{account.email || '—'}</p>
          <p style={{
            margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600,
            color: 'var(--text-muted)', letterSpacing: '0.06em', lineHeight: 1,
            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
          }}>{maskPassword(account.password)}</p>
        </div>
      </div>

      <div style={{ height: '1px', background: 'var(--brand-primary)', opacity: 0.18, margin: '0 0.85rem' }} />

      {/* ── Bottom: dept/id (left) + contacts/emails (right) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, position: 'relative', zIndex: 1 }}>
        <div style={{ padding: '0.65rem 0.85rem 0.75rem', borderRight: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.18)', display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
          <MetaRow label="College Dept" value={account.collegeDept || '—'} />
          <MetaRow label="Faculty ID"   value={account.facultyId   || '—'} />
        </div>

        <div style={{ padding: '0.65rem 0.85rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
          <p style={{ margin: '0 0 0.08rem', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.64rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', lineHeight: 1 }}>Contact numbers:</p>
          {(account.contacts || []).slice(0, 2).map((c, i) => (
            <p key={i} style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.35, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>• {c || '—'}</p>
          ))}
          {(!account.contacts || account.contacts.length === 0) && (
            <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.35 }}>• —</p>
          )}

          <p style={{ margin: '0.25rem 0 0.08rem', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.64rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', lineHeight: 1 }}>Alternative Emails:</p>
          {/* Support both `emails` (local state after creation) and `altEmails` (Firestore field name) */}
          {((account.emails ?? account.altEmails) || []).slice(0, 2).map((e, i) => (
            <p key={i} style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.35, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>• {e || '—'}</p>
          ))}
          {(!(account.emails ?? account.altEmails) || (account.emails ?? account.altEmails).length === 0) && (
            <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.35 }}>• —</p>
          )}
        </div>
      </div>

      {hovered && (
        <div style={{ position: 'absolute', bottom: '0.5rem', right: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.25rem', opacity: 0.55, zIndex: 2 }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
          </svg>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700, color: 'var(--brand-primary)', letterSpacing: '0.04em' }}>View details</span>
        </div>
      )}
    </button>
  );
}

// ─── Meta Row ─────────────────────────────────────────────────────────────────
function MetaRow({ label, value }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.05rem' }}>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', lineHeight: 1 }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{value}</span>
    </div>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────────
function AccountsSkeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '0.85rem' }}>
      {[1, 2, 3].map(i => (
        <div key={i} style={{
          height: 160, borderRadius: 'var(--radius-lg)',
          background: 'var(--surface-alt)',
          border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
          animation: 'caSkeletonPulse 1.4s ease-in-out infinite',
          animationDelay: `${i * 0.15}s`,
        }} />
      ))}
      <style>{`@keyframes caSkeletonPulse { 0%,100%{opacity:0.5} 50%{opacity:1} }`}</style>
    </div>
  );
}

// ─── Fetch Error State ────────────────────────────────────────────────────────
function FetchErrorState({ message, onRetry }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '2.5rem 1rem', background: 'rgba(239,68,68,0.06)',
      borderRadius: 'var(--radius-lg)', border: '1.5px dashed #ef4444',
      gap: '0.65rem', textAlign: 'center',
    }}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.9rem', fontWeight: 700, color: '#ef4444' }}>Failed to load accounts</p>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '38ch', lineHeight: 1.55 }}>{message}</p>
      <button onClick={onRetry} style={{
        marginTop: '0.25rem', padding: '0.45rem 1.1rem',
        background: 'transparent', border: '1.5px solid #ef4444',
        borderRadius: 'var(--radius-pill)', cursor: 'pointer',
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: '#ef4444',
      }}>Try again</button>
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
function EmptyAccountsState({ campusLabel }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '3.5rem 1rem', background: 'var(--surface-alt)', borderRadius: 'var(--radius-lg)',
      border: '1.5px dashed var(--brand-primary)', opacity: 0.7, gap: '0.65rem', textAlign: 'center',
    }}>
      <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1.5px solid var(--brand-primary)', display: 'grid', placeItems: 'center' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
        </svg>
      </div>
      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-muted)' }}>No admin accounts yet</p>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '32ch', lineHeight: 1.55 }}>
        No campus admin accounts have been created for {campusLabel} yet. Click the button above to get started.
      </p>
    </div>
  );
}

// ─── Campus Panel ─────────────────────────────────────────────────────────────
function CampusAccountsPanel({ campus, accounts, searchQuery, onCardClick, isLoading, fetchError, onRetry }) {
  if (isLoading) {
    return (
      <div style={{ background: 'var(--card-bg)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        <CampusBanner campus={campus} />
        <div style={{ padding: '1.25rem 1.5rem' }}><AccountsSkeleton /></div>
      </div>
    );
  }

  const filtered = accounts.filter(acc => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const name = acc.displayName || [acc.firstName, acc.lastName].filter(Boolean).join(' ');
    return (
      name?.toLowerCase().includes(q) ||
      acc.emails?.[0]?.toLowerCase().includes(q) ||
      acc.altEmails?.[0]?.toLowerCase().includes(q) ||
      acc.email?.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ background: 'var(--card-bg)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-lg)', overflow: 'hidden', animation: 'caPanelIn 0.26s cubic-bezier(.34,1.35,.64,1) both' }}>
      <style>{`@keyframes caPanelIn { from { opacity:0; transform:translateY(12px) scale(0.985); } to { opacity:1; transform:translateY(0) scale(1); } }`}</style>
      <CampusBanner campus={campus} />
      <div style={{ padding: '1.25rem 1.5rem' }}>
        {fetchError ? (
          <FetchErrorState message={fetchError} onRetry={onRetry} />
        ) : filtered.length === 0 && searchQuery ? (
          <div style={{ padding: '2rem 1rem', textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            No accounts match "<strong>{searchQuery}</strong>"
          </div>
        ) : filtered.length === 0 ? (
          <EmptyAccountsState campusLabel={campus.label} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '0.85rem' }}>
            {filtered.map(acc => (
              <AdminAccountCard key={acc.id || acc.uid || acc.email} account={acc} onClick={onCardClick} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Campus Banner (shared between panel states) ──────────────────────────────
function CampusBanner({ campus }) {
  return (
    <div style={{ height: '72px', position: 'relative', overflow: 'hidden' }}>
      <img src={`/assets/campuses/${campus.file}`} alt={campus.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'brightness(0.4)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(var(--brand-primary-rgb,77,184,154),0.25) 0%, transparent 60%)' }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, top: 0, display: 'flex', alignItems: 'center', padding: '0 1.5rem', gap: '0.6rem' }}>
        <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--brand-primary)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
          </svg>
        </div>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(0.95rem, 2vw, 1.15rem)', color: '#fff', textShadow: '0 1px 6px rgba(0,0,0,0.5)', letterSpacing: '0.01em' }}>
          {campus.label}
        </span>
      </div>
    </div>
  );
}

// ─── Welcome Banner ───────────────────────────────────────────────────────────
function CreateAccountWelcomeBanner() {
  return (
    <>
      <style>{`
        @keyframes caWelcomeFadeUp { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
        .ca-welcome-card { display:flex; align-items:center; gap:1.25rem; padding:1.5rem 2rem; background:var(--card-bg); border:1px solid var(--card-border, rgba(255,255,255,0.08)); border-radius:var(--radius-lg); animation:caWelcomeFadeUp 0.4s cubic-bezier(.34,1.4,.64,1) both; position:relative; overflow:hidden; }
        .ca-welcome-card::before { content:''; position:absolute; inset:0; background:linear-gradient(135deg, rgba(var(--brand-primary-rgb,77,184,154),0.07) 0%, transparent 60%); pointer-events:none; }
        .ca-logo-wrap { flex-shrink:0; width:64px; height:64px; border-radius:50%; background:var(--surface-alt); border:2px solid var(--card-border, rgba(255,255,255,0.1)); display:flex; align-items:center; justify-content:center; overflow:hidden; position:relative; }
        .ca-text { flex:1; min-width:0; }
        .ca-eyebrow { font-family:var(--font-body); font-size:0.72rem; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; color:var(--text-muted); margin:0 0 0.3rem; }
        .ca-title { font-family:var(--font-display); font-size:clamp(1.1rem,2.5vw,1.5rem); font-weight:800; color:var(--text-primary); margin:0 0 0.5rem; line-height:1.2; letter-spacing:0.01em; }
        .ca-body { font-family:var(--font-body); font-size:0.875rem; color:var(--text-secondary, var(--text-muted)); margin:0; line-height:1.6; max-width:56ch; }
        @media (max-width:540px) { .ca-welcome-card { flex-direction:column; align-items:flex-start; padding:1.25rem; } .ca-title { font-size:1.1rem; } }
      `}</style>
      <div className="ca-welcome-card">
        <div className="ca-logo-wrap">
          <Image src="/assets/logos/nu_logo.png" alt="NU Logo" fill style={{ objectFit: 'contain', padding: '6px' }} priority />
        </div>
        <div className="ca-text">
          <p className="ca-eyebrow">Account Management</p>
          <h2 className="ca-title">Campus Admin Accounts</h2>
          <p className="ca-body">
            Create and manage administrator accounts for each NU campus below.
            Select a campus from the carousel to view or manage its admin accounts.
            Passwords are stored securely and displayed as hashed for your reference only.
          </p>
        </div>
      </div>
    </>
  );
}

// ─── Create Account Button ────────────────────────────────────────────────────
function CreateAccountButton({ onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.48rem 1rem',
        background: hovered ? 'var(--brand-primary)' : 'rgba(var(--brand-primary-rgb,77,184,154),0.12)',
        border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)',
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
        color: hovered ? 'var(--text-inverse)' : 'var(--brand-primary)',
        cursor: 'pointer', transition: 'background 0.18s, color 0.18s', whiteSpace: 'nowrap',
      }}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
      </svg>
      Create account
    </button>
  );
}

// ─── Search Bar ───────────────────────────────────────────────────────────────
function SearchBar({ value, onChange }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--surface-alt)',
      border: `1.5px solid ${focused ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.1))'}`,
      borderRadius: 'var(--radius-pill)', padding: '0.4rem 0.85rem',
      transition: 'border-color 0.18s', minWidth: '200px', maxWidth: '260px',
    }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={focused ? 'var(--brand-primary)' : 'var(--text-muted)'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transition: 'stroke 0.18s' }}>
        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
      <input
        type="text" placeholder="Search accounts…" value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: 1.4 }}
      />
      {value && (
        <button onClick={() => onChange('')} style={{ flexShrink: 0, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'grid', placeItems: 'center', padding: 0 }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      )}
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
function CampusSectionHeader({ campus, accountCount, onCreateAccount, searchQuery, onSearchChange, isLoading }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(1.1rem, 2.5vw, 1.5rem)', color: 'var(--brand-primary)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
        Campus Admin Accounts
      </h2>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--surface-alt)', border: '1px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-pill)', padding: '0.1rem 0.5rem' }}>
        {isLoading ? '…' : `${accountCount} account${accountCount !== 1 ? 's' : ''}`}
      </span>
      <div style={{ flex: 1, minWidth: '0.5rem' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <CreateAccountButton onClick={onCreateAccount} />
        <SearchBar value={searchQuery} onChange={onSearchChange} />
      </div>
    </div>
  );
}

// ─── No Campus Prompt ─────────────────────────────────────────────────────────
function NoCampusPrompt() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3.5rem 1rem', background: 'var(--surface-alt)', borderRadius: 'var(--radius-lg)', border: '1.5px dashed var(--card-border, rgba(255,255,255,0.12))', gap: '0.65rem', textAlign: 'center', opacity: 0.6 }}>
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-muted)' }}>No campus selected</p>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '32ch', lineHeight: 1.55 }}>
        Tap a campus from the carousel above to view and manage its admin accounts.
      </p>
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────
export default function CreateAccountComponent({ superAdminUid }) {
  const [selectedCampus,  setSelectedCampus]  = useState(null);
  const [searchQuery,     setSearchQuery]     = useState('');
  const [isModalOpen,     setIsModalOpen]     = useState(false);
  const [detailsAccount,  setDetailsAccount]  = useState(null);

  // ── Accounts state keyed by campus ID ─────────────────────────────────────
  const [accountsByCampus, setAccountsByCampus] = useState({});
  const [loadingCampusId,  setLoadingCampusId]  = useState(null);
  const [errorByCampus,    setErrorByCampus]    = useState({});

  // ── Fetch accounts for a campus from Firestore ────────────────────────────
  const fetchAccountsForCampus = useCallback(async (campusId) => {
    setLoadingCampusId(campusId);
    setErrorByCampus(prev => ({ ...prev, [campusId]: null }));

    try {
      const q = query(
        collection(db, 'campusAdmins'),
        where('campusId', '==', campusId)
      );
      const snapshot = await getDocs(q);
      const accounts = snapshot.docs.map(normaliseAccount);

      setAccountsByCampus(prev => ({ ...prev, [campusId]: accounts }));
    } catch (err) {
      console.error('[CreateAccountComponent] Firestore fetch failed:', err);
      setErrorByCampus(prev => ({
        ...prev,
        [campusId]: err?.message || 'Could not load accounts. Check your connection and try again.',
      }));
    } finally {
      setLoadingCampusId(null);
    }
  }, []);

  // ── Fetch when campus is selected (skip if already loaded) ────────────────
  useEffect(() => {
    if (!selectedCampus) return;
    // Only fetch if we haven't loaded this campus yet (or there was an error)
    const alreadyLoaded = accountsByCampus[selectedCampus.id] !== undefined
      && !errorByCampus[selectedCampus.id];
    if (!alreadyLoaded) {
      fetchAccountsForCampus(selectedCampus.id);
    }
  }, [selectedCampus]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectCampus = useCallback((campus) => {
    setSelectedCampus(prev => prev?.id === campus.id ? null : campus);
    setSearchQuery('');
  }, []);

  const handleOpenModal  = useCallback(() => { if (selectedCampus) setIsModalOpen(true); }, [selectedCampus]);
  const handleCloseModal = useCallback(() => setIsModalOpen(false), []);
  const handleCardClick  = useCallback((account) => setDetailsAccount(account), []);
  const handleCloseDetails = useCallback(() => setDetailsAccount(null), []);

  // ── Append newly created account to local state immediately ───────────────
  const handleCreateAccount = useCallback(async (newAccount) => {
    const campusId = newAccount.campusId;
    if (!campusId) return { error: 'Campus ID is missing from the new account.' };

    setAccountsByCampus(prev => ({
      ...prev,
      [campusId]: [...(prev[campusId] ?? []), newAccount],
    }));

    return { success: true };
  }, []);

  const accounts   = selectedCampus ? (accountsByCampus[selectedCampus.id] ?? []) : [];
  const isLoading  = !!selectedCampus && loadingCampusId === selectedCampus.id;
  const fetchError = selectedCampus ? (errorByCampus[selectedCampus.id] ?? null) : null;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <CreateAccountWelcomeBanner />

      <CampusCarousel
        selectedCampusId={selectedCampus?.id ?? null}
        onSelectCampus={handleSelectCampus}
      />

      {selectedCampus ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', animation: 'caFadeUp 0.22s ease both' }}>
          <style>{`@keyframes caFadeUp { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }`}</style>

          <CampusSectionHeader
            campus={selectedCampus}
            accountCount={accounts.length}
            onCreateAccount={handleOpenModal}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            isLoading={isLoading}
          />

          <CampusAccountsPanel
            campus={selectedCampus}
            accounts={accounts}
            searchQuery={searchQuery}
            onCardClick={handleCardClick}
            isLoading={isLoading}
            fetchError={fetchError}
            onRetry={() => fetchAccountsForCampus(selectedCampus.id)}
          />
        </div>
      ) : (
        <NoCampusPrompt />
      )}

      {isModalOpen && (
        <CreateAccountModal
          campus={selectedCampus}
          superAdminUid={superAdminUid}
          onClose={handleCloseModal}
          onCreate={handleCreateAccount}
        />
      )}

      {detailsAccount && (
        <AccountDetailsModal
          account={detailsAccount}
          onClose={handleCloseDetails}
        />
      )}
    </section>
  );
}