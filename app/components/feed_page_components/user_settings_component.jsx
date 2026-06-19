'use client';

import { useState, useEffect, useRef } from 'react';
import { THEME_META, saveThemeToFirestore } from '@/app/utils/themes';

// ─── Reusable row button ──────────────────────────────────────────────────────
function SettingsRow({ icon, label, onClick, style }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      style={{
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'space-between',
        width:          '100%',
        padding:        '0.85rem 1rem',
        background:     hovered ? 'var(--surface-alt)' : 'transparent',
        border:         `1.5px solid ${hovered ? 'var(--brand-primary)' : 'var(--border)'}`,
        borderRadius:   'var(--radius-md)',
        cursor:         'pointer',
        transition:     'background 0.15s, border-color 0.15s',
        ...style,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {icon}
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: '0.9rem', color: 'var(--brand-primary)' }}>
          {label}
        </span>
      </div>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 18 15 12 9 6"/>
      </svg>
    </button>
  );
}

// ─── Build a flat list from THEME_META for the picker ────────────────────────
const THEME_LIST = Object.entries(THEME_META).map(([key, meta]) => ({
  key,
  label:   meta.label,
  palette: meta.palette,
}));

// ─── UserSettingsModal ────────────────────────────────────────────────────────
export default function UserSettingsModal({ onClose, currentTheme, onThemeChange }) {
  const backdropRef = useRef(null);
  const [skinsOpen, setSkinsOpen]   = useState(false);
  const [saving,    setSaving]      = useState(false);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const activeTheme = THEME_LIST.find(t => t.key === currentTheme) ?? THEME_LIST[0];

  /** Save to Firestore + notify parent. */
  async function handleThemeSelect(key) {
    setSaving(true);
    try {
      await saveThemeToFirestore(key);   // applies to DOM + localStorage + Firestore
      onThemeChange?.(key);              // let parent update its own currentTheme state
    } finally {
      setSaving(false);
      setSkinsOpen(false);
    }
  }

  return (
    <div
      ref={backdropRef}
      onClick={(e) => { if (e.target === backdropRef.current) onClose(); }}
      style={{
        position:       'fixed',
        inset:          0,
        background:     'rgba(0,0,0,0.6)',
        zIndex:         10000,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        backdropFilter: 'blur(4px)',
        animation:      'smFadeIn 0.18s ease-out',
      }}
    >
      <div style={{
        background:   'var(--card-bg)',
        border:       '2px solid var(--card-border)',
        borderRadius: 'var(--radius-xl)',
        padding:      '2rem',
        width:        'min(420px, calc(100vw - 2rem))',
        boxShadow:    'var(--card-shadow-hover)',
        animation:    'smSlideUp 0.22s ease-out',
      }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: 'var(--brand-primary)', letterSpacing: '0.03em', margin: 0 }}>
            User Settings
          </h2>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', transition: 'color 0.15s', padding: '0.25rem' }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* ── Privacy Policy ── */}
        <SettingsRow
          icon={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          }
          label="Privacy Policy"
          style={{ marginBottom: '0.6rem' }}
        />

        {/* ── Terms of Service ── */}
        <SettingsRow
          icon={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
            </svg>
          }
          label="Terms of Service"
          style={{ marginBottom: '1.25rem' }}
        />

        {/* ── App Skins — collapsible dropdown ── */}
        <div style={{ border: '1.5px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>

          {/* Trigger */}
          <button
            onClick={() => setSkinsOpen(o => !o)}
            disabled={saving}
            style={{
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'space-between',
              width:          '100%',
              padding:        '0.75rem 1rem',
              background:     'var(--surface-alt)',
              border:         'none',
              borderBottom:   skinsOpen ? '1.5px solid var(--border)' : 'none',
              cursor:         saving ? 'wait' : 'pointer',
              opacity:        saving ? 0.7 : 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.9rem', color: currentTheme === 'nationalu' ? '#f9a825' : 'var(--text-primary)' }}>
                App Skins
              </span>
              {/* Active theme palette preview */}
              <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                {activeTheme.palette.map((color, i) => (
                  <div
                    key={i}
                    style={{
                      width:        i === activeTheme.palette.length - 1 ? 28 : 16,
                      height:       12,
                      borderRadius: '3px',
                      background:   color,
                      border:       '1px solid rgba(0,0,0,0.15)',
                    }}
                  />
                ))}
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {activeTheme.label}
              </span>
            </div>
            <svg
              width="16" height="16" viewBox="0 0 24 24" fill="none"
              stroke="var(--text-muted)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
              style={{ transition: 'transform 0.22s ease', transform: skinsOpen ? 'rotate(180deg)' : 'rotate(0deg)', flexShrink: 0 }}
            >
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>

          {/* Options — driven entirely by THEME_LIST from THEME_META */}
          <div style={{ maxHeight: skinsOpen ? '320px' : '0', overflow: 'hidden', transition: 'max-height 0.28s cubic-bezier(0.4,0,0.2,1)' }}>
            <div style={{ padding: '0.5rem' }}>
              {THEME_LIST.map(theme => {
                const isActive = currentTheme === theme.key;
                return (
                  <button
                    key={theme.key}
                    onClick={() => handleThemeSelect(theme.key)}
                    disabled={saving}
                    style={{
                      display:        'flex',
                      alignItems:     'center',
                      justifyContent: 'space-between',
                      width:          '100%',
                      padding:        '0.65rem 0.75rem',
                      borderRadius:   'var(--radius-sm)',
                      background:     isActive ? 'var(--surface-alt)' : 'transparent',
                      border:         isActive ? '1.5px solid var(--brand-primary)' : '1.5px solid transparent',
                      cursor:         saving ? 'wait' : 'pointer',
                      marginBottom:   '0.15rem',
                      transition:     'background 0.15s, border-color 0.15s',
                    }}
                    onMouseEnter={e => { if (!isActive && !saving) e.currentTarget.style.background = 'var(--surface-alt)'; }}
                    onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: isActive ? 700 : 500, fontSize: '0.88rem', color: isActive ? 'var(--brand-primary)' : 'var(--text-primary)' }}>
                        {theme.label}
                      </span>
                      {isActive && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                      {theme.palette.map((color, i) => (
                        <div
                          key={i}
                          style={{
                            width:        i === theme.palette.length - 1 ? 36 : 22,
                            height:       16,
                            borderRadius: '4px',
                            background:   color,
                            border:       '1px solid rgba(0,0,0,0.15)',
                          }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Saving indicator ── */}
        {saving && (
          <p style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
            Saving theme…
          </p>
        )}
      </div>

      <style jsx>{`
        @keyframes smFadeIn  { from { opacity: 0 } to { opacity: 1 } }
        @keyframes smSlideUp { from { transform: translateY(14px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
      `}</style>
    </div>
  );
}