'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useCurrentUser } from '@/app/lib/user_info';

const MAIN_NAV = [
  { key: 'dashboard',             label: 'Dashboard',             icon: 'dashboard_icon'       },
  { key: 'challenge-submissions', label: 'Challenge Submissions',  icon: 'com_challenges_icon'  },
  { key: 'badge-status',          label: 'Badge & Status',         icon: 'badge_icon'           },
  { key: 'create-account',        label: 'Create Account',         icon: 'solo_icon'            },
];

const NU_BRANCHES = [
  'NU Manila', 'NU Nazareth School', 'NU Fairview', 'NU MOA',
  'NU Laguna', 'NU Dasmariñas', 'NU Lipa', 'NU Baliwag',
  'NU Clark', 'NU East Ortigas', 'NU Bacolod', 'NU Cebu', 'NU Las Piñas',
];

function HamburgerIcon({ open }) {
  return open ? (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-inverse)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ) : (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-inverse)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
    </svg>
  );
}

export default function SuperAdminLeftNavbar({
  activeView     = 'dashboard',
  onViewChange,
  selectedCampus = null,
  onBranchChange,
}) {
  const user = useCurrentUser();

  const [isOpen,   setIsOpen]   = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const displayCampus = user?.campus ?? '';

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setIsOpen(false);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => { if (isMobile) setIsOpen(false); }, [activeView, isMobile]);

  useEffect(() => {
    document.body.style.overflow = isMobile && isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isMobile, isOpen]);

  useEffect(() => {
    if (!isMobile) return;
    const SWIPE_THRESHOLD = 50;
    const EDGE_ZONE       = 30;

    const onTouchStart = (e) => {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
    };
    const onTouchEnd = (e) => {
      if (touchStartX.current === null) return;
      const dx    = e.changedTouches[0].clientX - touchStartX.current;
      const dy    = e.changedTouches[0].clientY - touchStartY.current;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      if (absDy > absDx || absDx < SWIPE_THRESHOLD) { touchStartX.current = null; return; }
      const startedNearEdge = touchStartX.current <= EDGE_ZONE;
      if (dx > 0 && !isOpen && startedNearEdge) setIsOpen(true);
      else if (dx < 0 && isOpen)               setIsOpen(false);
      touchStartX.current = null;
    };
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend',   onTouchEnd,   { passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend',   onTouchEnd);
    };
  }, [isMobile, isOpen]);

  const handleNavClick = (key) => {
    if (onViewChange) onViewChange(key);
    if (isMobile) setIsOpen(false);
  };

  const handleBranchClick = (branch) => {
    if (onBranchChange) onBranchChange(branch);
    if (isMobile) setIsOpen(false);
  };

  return (
    <>
      {/* Backdrop */}
      {isMobile && isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.55)',
            zIndex: 9997,
            animation: 'fadeIn 0.2s ease-out',
          }}
        />
      )}

      <aside style={{
        position:      'fixed',
        top:           isMobile ? 0 : '72px',
        left:          isMobile && !isOpen ? '-240px' : 0,
        bottom:        0,
        width:         '240px',
        background:    'var(--sidebar-bg)',
        borderRight:   '1px solid var(--sidebar-border)',
        display:       'flex',
        flexDirection: 'column',
        overflowY:     'auto',
        zIndex:        isMobile ? 9999 : 90,
        paddingBottom: '6rem',
        paddingTop:    isMobile ? '72px' : '0',
        transition:    'left 0.3s ease-out',
        boxShadow:     isMobile && isOpen ? '4px 0 24px rgba(0,0,0,0.35)' : 'none',
      }}>

        {/* User profile card — display only, not a button */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.75rem',
          padding: '1rem 1.1rem', margin: '0.75rem 0.75rem 0',
          borderRadius: 'var(--radius-md)',
          background: 'var(--sidebar-profile-bg)',
          border: '1px solid var(--sidebar-profile-border)',
          width: 'calc(100% - 1.5rem)', boxSizing: 'border-box',
        }}>
          <div style={{ flexShrink: 0, width: 40, height: 40, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.1)' }}>
            <Image src="/assets/logos/nu_logo.png" alt="NU" width={40} height={40} style={{ objectFit: 'cover', width: '100%', height: '100%' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{
              fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.95rem',
              color: 'var(--sidebar-profile-text)', display: 'block',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {displayCampus || 'NU Campus'}
            </span>
            <span style={{
              fontFamily: 'var(--font-body)', fontSize: '0.72rem',
              color: 'var(--sidebar-text)', opacity: 0.7, display: 'block',
            }}>
              Campus Star
            </span>
            <span style={{
              fontFamily: 'var(--font-body)', fontSize: '0.72rem',
              color: 'var(--sidebar-text)', opacity: 0.7, display: 'block',
            }}>
              Super Admin
            </span>
          </div>
        </div>

        {/* ── Main nav tabs ─────────────────────────────────────────────────── */}
        <nav style={{ padding: '0.85rem 0.75rem 0' }}>
          {MAIN_NAV.map(item => {
            const isActive = !selectedCampus && activeView === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNavClick(item.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.85rem',
                  padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)',
                  marginBottom: '0.25rem', width: '100%',
                  background: isActive ? 'var(--sidebar-active-bg)' : 'transparent',
                  color: isActive ? 'var(--sidebar-active-text)' : 'var(--sidebar-text)',
                  fontFamily: 'var(--font-body)', fontWeight: isActive ? 700 : 500, fontSize: '0.95rem',
                  border: 'none',
                  borderLeft: isActive ? '3px solid var(--sidebar-active-border)' : '3px solid transparent',
                  cursor: 'pointer', textAlign: 'left', lineHeight: 1.3,
                  transition: 'background 0.15s, color 0.15s',
                }}
                onMouseEnter={e => { if (!isActive) { e.currentTarget.style.background = 'var(--sidebar-active-bg)'; e.currentTarget.style.color = 'var(--sidebar-active-text)'; } }}
                onMouseLeave={e => { if (!isActive) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-text)'; } }}
              >
                <div style={{ width: 26, height: 26, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                  <Image src={`/assets/icons/${item.icon}.png`} alt="" width={24} height={24} style={{ objectFit: 'contain', filter: 'var(--sidebar-icon-filter)', opacity: 1, transition: 'opacity 0.15s' }} />
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ margin: '1rem 1.1rem', height: '1px', background: 'var(--sidebar-divider)' }} />

        {/* ── NU Campuses ──────────────────────────────────────────────────── */}
        <div style={{ padding: '0 0.75rem' }}>
          <p style={{
            fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 700,
            letterSpacing: '0.1em', textTransform: 'uppercase',
            color: 'var(--sidebar-section-label)',
            padding: '0 1rem', marginBottom: '0.5rem',
          }}>
            NU Campuses
          </p>
          {NU_BRANCHES.map(branch => {
            const isActive = selectedCampus === branch;
            return (
              <button
                key={branch}
                onClick={() => handleBranchClick(branch)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.7rem',
                  width: '100%', padding: '0.6rem 1rem',
                  borderRadius: 'var(--radius-md)', marginBottom: '0.15rem',
                  background: isActive ? 'var(--sidebar-active-bg)' : 'transparent',
                  color: isActive ? 'var(--sidebar-active-text)' : 'var(--sidebar-branch-text)',
                  fontFamily: 'var(--font-body)', fontWeight: isActive ? 700 : 400, fontSize: '0.88rem',
                  border: 'none',
                  borderLeft: isActive ? '3px solid var(--sidebar-active-border)' : '3px solid transparent',
                  cursor: 'pointer', textAlign: 'left',
                  transition: 'background 0.15s, color 0.15s',
                }}
                onMouseEnter={e => { if (!isActive) { e.currentTarget.style.background = 'var(--sidebar-active-bg)'; e.currentTarget.style.color = 'var(--sidebar-active-text)'; } }}
                onMouseLeave={e => { if (!isActive) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-branch-text)'; } }}
              >
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: isActive ? 'var(--sidebar-active-border)' : 'var(--sidebar-branch-dot)',
                  flexShrink: 0, transition: 'background 0.15s',
                }} />
                <span style={{ lineHeight: 1.3 }}>{branch}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Mobile hamburger */}
      {isMobile && (
        <button
          onClick={() => setIsOpen(v => !v)}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          className="sa-hamburger-button"
          style={{
            position: 'fixed', bottom: '20px',
            left: isOpen ? '256px' : '16px',
            zIndex: 9996,
            background: 'var(--brand-primary)',
            border: '2px solid var(--sidebar-active-border)',
            borderRadius: '50%', width: '56px', height: '56px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            transition: 'left 0.3s ease-out, transform 0.2s, box-shadow 0.2s',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          <HamburgerIcon open={isOpen} />
        </button>
      )}

      <style jsx>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .sa-hamburger-button:hover  { transform: scale(1.08); box-shadow: 0 6px 20px rgba(0,0,0,0.5); }
        .sa-hamburger-button:active { transform: scale(0.95); }
      `}</style>
    </>
  );
}