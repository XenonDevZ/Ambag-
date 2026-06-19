'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { logout } from '../../lib/firebase';
import { auth } from '@/app/lib/firebase';
import { saveThemeToFirestore, loadThemeFromFirestore } from '@/app/utils/themes';
import UserSettingsModal from '@/app/components/feed_page_components/user_settings_component';
import NotificationBell from '@/app/components/shared/notification_component';

// ── Theme → gear icon color map ───────────────────────────────────────────────
const GEAR_COLOR = {
  forest:    '#4db89a',   // Light Mode   → mint green
  meadow:    '#ffffff',   // Dark Mode    → white
  arcade:    '#00e5c8',   // Arcade Mode  → neon cyan-green
  nationalu: '#f9a825',   // National U   → NU gold
};

export default function SuperAdminTopNavbar() {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loggingOut,   setLoggingOut]   = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [currentTheme, setCurrentTheme] = useState('forest');
  const [currentUser,  setCurrentUser]  = useState(null);
  const [logoPressed,  setLogoPressed]  = useState(false);
  const dropdownRef = useRef(null);
  const router = useRouter();

  // ── Resolve the authenticated user ────────────────────────────────────────
  useEffect(() => {
    const { onAuthStateChanged } = require('firebase/auth');

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) { setCurrentUser(null); return; }

      const base = {
        uid:       firebaseUser.uid,
        email:     firebaseUser.email,
        photoURL:  firebaseUser.photoURL  ?? null,
        firstName: firebaseUser.displayName?.split(' ')[0] ?? '',
        lastName:  firebaseUser.displayName?.split(' ').slice(1).join(' ') ?? '',
      };

      try {
        const { doc, getDoc } = await import('firebase/firestore');
        const { db }          = await import('@/app/lib/firebase');
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (snap.exists()) {
          const d = snap.data();
          base.firstName = d.firstName ?? base.firstName;
          base.lastName  = d.lastName  ?? base.lastName;
          base.photoURL  = d.photoURL  ?? base.photoURL;
        }
      } catch (_) {
        // Non-fatal — fall back to Auth profile
      }

      setCurrentUser(base);
    });

    return () => unsub();
  }, []);

  // ── Theme ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      loadThemeFromFirestore(uid).then(saved => { if (saved) setCurrentTheme(saved); });
    } else {
      setCurrentTheme(localStorage.getItem('ambag-theme') ?? 'forest');
    }
  }, []);

  // ── Sync theme from data-theme attribute changes ───────────────────────────
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const attr = document.documentElement.getAttribute('data-theme');
      setCurrentTheme(attr ?? 'forest');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // ── Close dropdown on outside click ───────────────────────────────────────
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  const handleLogout = async () => {
    setLoggingOut(true);
    const { error } = await logout();
    if (error) {
      console.error('[SuperAdminTopNavbar] Logout error:', error);
      setLoggingOut(false);
      return;
    }
    setDropdownOpen(false);
    router.push('/landing_page');
  };

  const handleThemeChange = async (themeName) => {
    setCurrentTheme(themeName);
    await saveThemeToFirestore(themeName);
  };

  const handleOpenSettings = () => {
    setDropdownOpen(false);
    setShowSettings(true);
  };

  const handleLogoClick = () => {
    setLogoPressed(true);
    setTimeout(() => setLogoPressed(false), 300);
  };

  const gearColor = GEAR_COLOR[currentTheme] ?? 'rgba(255,255,255,0.85)';

  return (
    <>
      {/* ── Settings Modal ── */}
      {showSettings && (
        <UserSettingsModal
          onClose={() => setShowSettings(false)}
          currentTheme={currentTheme}
          onThemeChange={handleThemeChange}
        />
      )}

      <header style={{
        position:      'fixed',
        top:           0,
        left:          0,
        right:         0,
        zIndex:        100,
        height:        '72px',
        background:    'var(--nav-bg)',
        borderBottom:  '1px solid var(--nav-border)',
        display:       'flex',
        alignItems:    'center',
        paddingInline: '1.5rem',
        gap:           '1rem',
        boxShadow:     'var(--nav-shadow)',
      }}>

        {/* ── Logo + SUPER ADMIN badge ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
          <div
            onClick={handleLogoClick}
            role="button"
            tabIndex={0}
            aria-label="Super Admin home"
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleLogoClick(); }}
            style={{
              display:      'flex',
              alignItems:   'center',
              cursor:       'pointer',
              transform:    logoPressed ? 'scale(0.94)' : 'scale(1)',
              transition:   'transform 0.15s cubic-bezier(0.34,1.56,0.64,1)',
              borderRadius: '8px',
              outline:      'none',
            }}
          >
            <Image
              src="/assets/logos/ambag_plus_logo.png"
              alt="Ambag+"
              width={160}
              height={48}
              style={{ objectFit: 'contain', height: '48px', width: 'auto', pointerEvents: 'none' }}
              priority
            />
          </div>

          {/* ── SUPER ADMIN badge ── */}
          <span style={{
            display:       'inline-flex',
            alignItems:    'center',
            padding:       '2px 10px',
            borderRadius:  '999px',
            border:        `1.5px solid ${gearColor}`,
            color:         gearColor,
            fontSize:      '0.65rem',
            fontWeight:    700,
            letterSpacing: '0.08em',
            lineHeight:    1,
            whiteSpace:    'nowrap',
            userSelect:    'none',
            background:    'transparent',
            transition:    'color 0.2s, border-color 0.2s',
          }}>
            SUPER ADMIN
          </span>
        </div>

        <div style={{ flex: 1 }} />

        {/* ── Right actions ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>

          {/* Notification Bell */}
          <NotificationBell currentUser={currentUser} />

          {/* Gear icon + dropdown */}
          <div ref={dropdownRef} style={{ position: 'relative' }}>
            <button
              aria-label="Settings menu"
              aria-expanded={dropdownOpen}
              onClick={() => setDropdownOpen(v => !v)}
              style={{
                width:        40,
                height:       40,
                borderRadius: '50%',
                background:   'var(--surface-alt)',
                border:       dropdownOpen
                                ? `2px solid ${gearColor}`
                                : '2px solid var(--border-strong)',
                display:      'grid',
                placeItems:   'center',
                cursor:       'pointer',
                flexShrink:   0,
                padding:      0,
                color:        gearColor,
                transition:   'border-color 0.15s, color 0.15s, transform 0.25s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = gearColor;
                e.currentTarget.style.transform   = 'rotate(60deg)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = dropdownOpen ? gearColor : 'var(--border-strong)';
                e.currentTarget.style.transform   = 'rotate(0deg)';
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3"/>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
              </svg>
            </button>

            {/* ── Dropdown ── */}
            {dropdownOpen && (
              <div style={{
                position:     'absolute',
                top:          'calc(100% + 10px)',
                right:        0,
                background:   'var(--nav-bg, #1a2e23)',
                border:       '1px solid rgba(64,186,124,0.25)',
                borderRadius: '12px',
                minWidth:     '180px',
                boxShadow:    '0 8px 24px rgba(0,0,0,0.35)',
                overflow:     'hidden',
                animation:    'dropdownIn 0.15s cubic-bezier(0.34,1.56,0.64,1)',
                zIndex:       200,
              }}>

                {/* Log out */}
                <button
                  onClick={handleLogout}
                  disabled={loggingOut}
                  style={{
                    display:    'flex',
                    alignItems: 'center',
                    gap:        '0.65rem',
                    width:      '100%',
                    padding:    '0.75rem 1rem',
                    background: 'none',
                    border:     'none',
                    cursor:     loggingOut ? 'not-allowed' : 'pointer',
                    color:      loggingOut ? 'rgba(255,255,255,0.4)' : '#ff6b6b',
                    fontFamily: 'var(--font-body)',
                    fontWeight: 600,
                    fontSize:   '0.9rem',
                    textAlign:  'left',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => { if (!loggingOut) e.currentTarget.style.background = 'rgba(255,107,107,0.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
                >
                  {loggingOut ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 0.8s linear infinite', flexShrink: 0 }}>
                      <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                      <polyline points="16 17 21 12 16 7"/>
                      <line x1="21" y1="12" x2="9" y2="12"/>
                    </svg>
                  )}
                  {loggingOut ? 'Logging out…' : 'Log out'}
                </button>

                {/* Divider */}
                <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', margin: '0 0.5rem' }} />

                {/* App Settings */}
                <button
                  onClick={handleOpenSettings}
                  style={{
                    display:    'flex',
                    alignItems: 'center',
                    gap:        '0.65rem',
                    width:      '100%',
                    padding:    '0.75rem 1rem',
                    background: 'none',
                    border:     'none',
                    cursor:     'pointer',
                    color:      gearColor,
                    fontFamily: 'var(--font-body)',
                    fontWeight: 600,
                    fontSize:   '0.9rem',
                    textAlign:  'left',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(77,184,154,0.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
                  App Settings
                </button>

              </div>
            )}
          </div>
        </div>
      </header>

      <style>{`
        @keyframes dropdownIn {
          from { opacity: 0; transform: translateY(-6px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)    scale(1);    }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
}