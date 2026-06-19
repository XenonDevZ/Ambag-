'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useCurrentUser } from '@/app/lib/user_info';
import UserAvatar from '@/app/components/shared/user_avatar';

const MAIN_NAV = [
  { key: 'feed',                      label: 'My Feed',                 icon: 'profile_icon'          },
  { key: 'leaderboard',               label: 'Leaderboard',             icon: 'leaderboard_icon'       },
  { key: 'daily-tasks',               label: 'Daily Tasks',             icon: 'daily_tasks_icon'       },
  { key: 'community-contributions',   label: 'Community Contributions', icon: 'com_contributions_icon' },
  { key: 'trending-activities',       label: 'Trending Activities',     icon: 'trending_icon'          },
];

const NU_BRANCHES = [
  'NU Manila', 'NU Nazareth School', 'NU Fairview', 'NU MOA',
  'NU Laguna', 'NU Dasmariñas', 'NU Lipa', 'NU Baliwag',
  'NU Clark', 'NU East Ortigas', 'NU Bacolod', 'NU Cebu', 'NU Las Piñas',
];

// ── Z-index ladder ────────────────────────────────────────────────────────────
const Z_SIDEBAR_MOBILE  = 105;
const Z_BACKDROP_MOBILE = 100;
const Z_HAMBURGER       = 110;
const Z_SIDEBAR_DESKTOP = 90;

function HamburgerIcon({ open }) {
  return open ? (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ) : (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
    </svg>
  );
}

// Props:
//   activeView      {string}      — current main nav tab key
//   onViewChange    {Function}    — called when a main nav item is clicked
//   selectedCampus  {string|null} — whichever campus branch is active (null = none)
//   onBranchChange  {Function}    — called with branch name when a campus is clicked;
//                                   NEVER triggers a tab change
export default function LeftNavbar({
  activeView     = 'feed',
  onViewChange,
  selectedCampus = null,
  onBranchChange,
}) {
  const user = useCurrentUser();

  const [isOpen,   setIsOpen]   = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  const displayName   = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : '…';
  const displayCampus = user?.campus   ?? '';
  const photoURL      = user?.photoURL ?? null;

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
    if (isMobile && isOpen) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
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

  // Main nav click — changes tab AND clears any selected campus.
  const handleNavClick = (key) => {
    if (onViewChange) onViewChange(key);
    if (isMobile) setIsOpen(false);
  };

  // Campus branch click — tells the parent which campus to show.
  // Never touches tab state.
  const handleBranchClick = (branch) => {
    if (onBranchChange) onBranchChange(branch);
    if (isMobile) setIsOpen(false);
  };

  return (
    <>
      {/* Mobile backdrop — dims content behind open sidebar */}
      {isMobile && isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          style={{
            position:   'fixed',
            inset:      0,
            background: 'rgba(0,0,0,0.55)',
            zIndex:     Z_BACKDROP_MOBILE,
            animation:  'fadeIn 0.2s ease-out',
          }}
        />
      )}

      <aside style={{
        position:   'fixed',
        top:        isMobile ? 0 : '72px',
        left:       isMobile && !isOpen ? '-240px' : 0,
        bottom:     0,
        width:      '240px',
        background: 'var(--sidebar-bg)',
        borderRight:'1px solid var(--sidebar-border)',
        display:    'flex',
        flexDirection: 'column',
        overflowY:  'auto',
        zIndex:     isMobile ? Z_SIDEBAR_MOBILE : Z_SIDEBAR_DESKTOP,
        paddingBottom: '6rem',
        paddingTop: isMobile ? '72px' : '0',
        transition: 'left 0.3s ease-out',
        boxShadow:  isMobile && isOpen ? '4px 0 24px rgba(0,0,0,0.35)' : 'none',
      }}>

        {/* ── User profile row ── */}
        <button
          onClick={() => handleNavClick('profile')}
          style={{
            display:     'flex',
            alignItems:  'center',
            gap:         '0.75rem',
            padding:     '1rem 1.1rem',
            margin:      '0.75rem 0.75rem 0',
            borderRadius:'var(--radius-md)',
            background:  !selectedCampus && activeView === 'profile'
              ? 'var(--sidebar-active-bg)'
              : 'var(--sidebar-profile-bg)',
            border:      !selectedCampus && activeView === 'profile'
              ? '1px solid var(--sidebar-active-border)'
              : '1px solid var(--sidebar-profile-border)',
            cursor:      'pointer',
            textAlign:   'left',
            width:       'calc(100% - 1.5rem)',
            boxSizing:   'border-box',
            transition:  'background 0.15s, border-color 0.15s',
          }}
        >
          <UserAvatar
            photoURL={photoURL}
            firstName={user?.firstName ?? ''}
            lastName={user?.lastName  ?? ''}
            size={40}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.95rem', color: '#ffffff', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayName}
            </span>
            {displayCampus && (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'rgba(255,255,255,0.6)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {displayCampus}
              </span>
            )}
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6"/>
          </svg>
        </button>

        {/* ── Main nav ── */}
        <nav style={{ padding: '0.85rem 0.75rem 0' }}>
          {MAIN_NAV.map(item => {
            const isActive = !selectedCampus && activeView === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNavClick(item.key)}
                style={{
                  display:      'flex',
                  alignItems:   'center',
                  gap:          '0.85rem',
                  padding:      '0.8rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '0.25rem',
                  width:        '100%',
                  background:   isActive ? 'var(--sidebar-active-bg)' : 'transparent',
                  color:        '#ffffff',
                  fontFamily:   'var(--font-body)',
                  fontWeight:   isActive ? 700 : 500,
                  fontSize:     '0.95rem',
                  border:       'none',
                  cursor:       'pointer',
                  textAlign:    'left',
                  lineHeight:   1.3,
                  transition:   'background 0.15s',
                  position:     'relative',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(77,184,154,0.08)'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{ width: 26, height: 26, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                  <Image src={`/assets/icons/${item.icon}.png`} alt="" width={24} height={24} style={{ objectFit: 'contain', filter: 'var(--sidebar-icon-filter)', opacity: isActive ? 1 : 0.75 }} />
                </div>
                <span style={{ flex: 1 }}>{item.label}</span>
                {/* Active indicator: glowing dot on the right */}
                {isActive && (
                  <span style={{
                    width:        8,
                    height:       8,
                    borderRadius: '50%',
                    background:   'var(--sidebar-active-border)',
                    flexShrink:   0,
                    boxShadow:    '0 0 6px 2px rgba(64,186,124,0.55)',
                  }} />
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ margin: '1rem 1.1rem', height: '1px', background: 'var(--sidebar-divider)' }} />

        {/* ── NU Branches ── */}
        <div style={{ padding: '0 0.75rem' }}>
          <p style={{
            fontFamily:    'var(--font-body)',
            fontSize:      '0.7rem',
            fontWeight:    700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color:         'rgba(255,255,255,0.6)',
            padding:       '0 1rem',
            marginBottom:  '0.5rem',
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
                  display:      'flex',
                  alignItems:   'center',
                  gap:          '0.7rem',
                  width:        '100%',
                  padding:      '0.6rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '0.15rem',
                  background:   isActive ? 'var(--sidebar-active-bg)' : 'transparent',
                  color:        '#ffffff',
                  fontFamily:   'var(--font-body)',
                  fontWeight:   isActive ? 700 : 400,
                  fontSize:     '0.88rem',
                  border:       'none',
                  cursor:       'pointer',
                  textAlign:    'left',
                  transition:   'background 0.15s',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(77,184,154,0.08)'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{
                  width:        8,
                  height:       8,
                  borderRadius: '50%',
                  background:   isActive ? 'var(--sidebar-active-border)' : 'rgba(255,255,255,0.4)',
                  flexShrink:   0,
                  transition:   'background 0.15s',
                  boxShadow:    isActive ? '0 0 6px 2px rgba(64,186,124,0.55)' : 'none',
                }} />
                <span style={{ lineHeight: 1.3 }}>{branch}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Mobile hamburger FAB */}
      {isMobile && (
        <button
          onClick={() => setIsOpen(v => !v)}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          className="hamburger-button"
          style={{
            position:   'fixed',
            bottom:     '20px',
            left:       isOpen ? '256px' : '16px',
            zIndex:     Z_HAMBURGER,
            background: '#1a6b3c',
            border:     '2px solid rgba(64,186,124,0.4)',
            borderRadius: '50%',
            width:      '56px',
            height:     '56px',
            display:    'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor:     'pointer',
            boxShadow:  '0 4px 16px rgba(0,0,0,0.4)',
            transition: 'left 0.3s ease-out, transform 0.2s, box-shadow 0.2s',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          <HamburgerIcon open={isOpen} />
        </button>
      )}

      <style jsx>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .hamburger-button:hover  { transform: scale(1.08); box-shadow: 0 6px 20px rgba(0,0,0,0.5); }
        .hamburger-button:active { transform: scale(0.95); }
      `}</style>
    </>
  );
}