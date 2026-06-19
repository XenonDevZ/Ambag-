'use client';

import Image from 'next/image';
import { useState } from 'react';

const navItems = [
  { label: 'About',        id: 'about' },
  { label: 'SDGs',         id: 'sdgs' },
  { label: 'How it works', id: 'how-it-works' },
  { label: 'Features',     id: 'features' },
  { label: 'Team',         id: 'team' },
  { label: 'Contacts',     id: 'contacts' },
];

function scrollToSection(id, closeMobileMenu) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (closeMobileMenu) closeMobileMenu();
}

export default function NavBarComponent() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    // 1. `position: relative` on the nav so the absolute dropdown is anchored to it
    <nav
      className="relative z-50 rounded-2xl"
      style={{
        position:        'relative',
        backgroundColor: 'rgba(255,255,255,0.97)',
        border:          '4px solid #40ba7c',
        maxWidth:        'calc(100vw - 2rem)',
        boxSizing:       'border-box',
        marginTop:       '2rem',
        marginLeft:      '1rem',
        marginRight:     '1rem',
      }}
    >
      {/* ── Top row ── */}
      <div
        style={{
          display:     'flex',
          alignItems:  'center',
          flexWrap:    'nowrap',
          padding:     '0.5rem 1.25rem',
          gap:         '0.75rem',
          overflow:    'hidden',
        }}
      >
        {/* Logo */}
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          style={{
            background: 'none',
            border:     'none',
            cursor:     'pointer',
            padding:     0,
            flexShrink: 0,
          }}
          aria-label="Back to top"
        >
          {/* 2. Fixed: `sizes` is explicit so Next.js image optimisation works correctly */}
          <div style={{ position: 'relative', width: '150px', height: '48px' }}>
            <Image
              src="/assets/logos/ambag_plus_logo.png"
              alt="Ambag+ Logo"
              fill
              sizes="150px"
              className="object-contain object-left"
              priority
            />
          </div>
        </button>

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Desktop nav links — visible on md+ */}
        <ul
          className="hidden md:flex"
          style={{
            listStyle:  'none',
            margin:     0,
            padding:    0,
            alignItems: 'center',
            flexWrap:   'wrap',
            gap:        '0.5rem 1.5rem',
            fontFamily: 'BatangasBold, sans-serif',
            fontWeight: 700,
          }}
        >
          {navItems.map(({ label, id }) => (
            <li key={id} style={{ whiteSpace: 'nowrap' }}>
              <button
                onClick={() => scrollToSection(id)}
                style={{
                  background:    'none',
                  border:        'none',
                  cursor:        'pointer',
                  color:         '#2d7a2d',
                  fontSize:      'clamp(0.95rem, 1.1vw, 1.4rem)',
                  fontFamily:    'BatangasBold, sans-serif',
                  fontWeight:    700,
                  letterSpacing: '0.01em',
                  padding:       0,
                  transition:    'color 0.2s',
                }}
                onMouseEnter={e => (e.currentTarget.style.color = '#1a4f1a')}
                onMouseLeave={e => (e.currentTarget.style.color = '#2d7a2d')}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>

        {/* Hamburger — Hidden on desktop (md:hidden) */}
        {/* 3. Removed transform animation from the spans */}
        <button
          className="md:hidden flex flex-col justify-center items-center gap-[7px]"
          onClick={() => setMenuOpen(prev => !prev)}
          aria-label="Toggle menu"
          style={{
            background: 'none',
            border:     'none',
            cursor:     'pointer',
            flexShrink: 0,
            padding:    '0.4rem',
          }}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                display:         'block',
                width:           '24px',
                height:          '3px',
                backgroundColor: '#2d7a2d',
                borderRadius:    '2px',
              }}
            />
          ))}
        </button>
      </div>

      {/* ── Mobile dropdown ── */}
      {/* Mobile dropdown — overlays page content, animates in */}
      <style>{`
        @keyframes dropdownReveal {
          from {
            opacity: 0;
            transform: translateY(-6px);
            clip-path: inset(0 0 100% 0);
          }
          to {
            opacity: 1;
            transform: translateY(0);
            clip-path: inset(0 0 0% 0);
          }
        }
      `}</style>
      {menuOpen && (
        <ul
          className="md:hidden"
          style={{
            position:        'absolute',
            top:             '100%',
            left:            '-4px',
            right:           '-4px',
            zIndex:          100,
            listStyle:       'none',
            margin:          0,
            padding:         '0 1.25rem 0.75rem',
            display:         'flex',
            flexDirection:   'column',
            gap:             '0',
            fontFamily:      'BatangasBold, sans-serif',
            fontWeight:      700,
            backgroundColor: 'rgba(255,255,255,0.97)',
            border:          '4px solid #40ba7c',
            borderTop:       'none',
            borderRadius:    '0 0 1rem 1rem',
            boxSizing:       'border-box',
            animation:       'dropdownReveal 0.25s ease forwards',
          }}
        >
          {navItems.map(({ label, id }) => (
            <li key={id}>
              <button
                onClick={() => scrollToSection(id, closeMenu)}
                style={{
                  display:       'block',
                  width:         '100%',
                  textAlign:     'left',
                  background:    'none',
                  border:        'none',
                  borderBottom:  '1px solid #e0f0e0',
                  cursor:        'pointer',
                  color:         '#2d7a2d',
                  fontSize:      '1.2rem',
                  fontFamily:    'BatangasBold, sans-serif',
                  fontWeight:    700,
                  letterSpacing: '0.01em',
                  padding:       '0.6rem 0.25rem',
                  transition:    'color 0.2s',
                }}
                onMouseEnter={e => (e.currentTarget.style.color = '#1a4f1a')}
                onMouseLeave={e => (e.currentTarget.style.color = '#2d7a2d')}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}