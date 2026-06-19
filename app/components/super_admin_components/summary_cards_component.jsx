'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';

// ── Card definitions ───────────────────────────────────────────────────────────
const STAT_CARDS = [
  {
    key:        'active-campaigns',
    label:      'ACTIVE CAMPAIGNS',
    borderColor:'var(--brand-primary-light)',
    iconColor:  'var(--brand-primary-light)',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.18">
        <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
      </svg>
    ),
    valueKey:   'activeCampaigns',
    changeKey:  'activeCampaignsChange',
    changeLabel:'from last month',
    changeUp:   true,
  },
  {
    key:        'total-submissions',
    label:      'TOTAL SUBMISSIONS',
    borderColor:'var(--tier-contributor)',
    iconColor:  'var(--tier-contributor)',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.18">
        <path d="M12 2a5 5 0 1 1 0 10A5 5 0 0 1 12 2zm0 12c-5.33 0-8 2.67-8 4v2h16v-2c0-1.33-2.67-4-8-4z"/>
      </svg>
    ),
    valueKey:   'totalSubmissions',
    changeKey:  'totalSubmissionsChange',
    changeLabel:'this week',
    changeUp:   true,
    isPercent:  true,
  },
  {
    key:        'total-points',
    label:      'TOTAL POINTS AWARDED',
    borderColor:'var(--brand-accent)',
    iconColor:  'var(--brand-accent)',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.18">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
      </svg>
    ),
    valueKey:   'totalPoints',
    changeKey:  null,
    // 13 campuses contributing — derived from CAMPUS_DATA_RAW in feed page leaderboard
    changeLabel:'Across 13 campuses',
    changeUp:   null,
  },
  {
    key:        'flagged-submissions',
    label:      'FLAGGED SUBMISSIONS',
    borderColor:'var(--tier-ambassador)',
    iconColor:  'var(--tier-ambassador)',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.18">
        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>
      </svg>
    ),
    valueKey:   'flaggedSubmissions',
    changeKey:  'flaggedSubmissionsChange',
    changeLabel:'needs review',
    changeUp:   false,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Total campus CP — mirrors CAMPUS_DATA_RAW in feed_page leaderboard exactly:
//   NU Manila (99,844) + NU Laguna (31,510) + NU Baliwag (26,900)
//   + NU Fairview (22,150) + NU MOA (18,040) + NU Lipa (13,400)
//   + NU Dasmariñas (9,600) + NU Clark (8,750) + NU East Ortigas (7,320)
//   + NU Bacolod (6,180) + NU Cebu (5,040) + NU Las Piñas (3,900)
//   + NU Nazareth School (2,210)
//   = 254,844
// ─────────────────────────────────────────────────────────────────────────────
const CAMPUS_POINTS = [
  99844, // NU Manila        — sum of 50 NU_MANILA_STUDENTS
  31510, // NU Laguna
  26900, // NU Baliwag
  22150, // NU Fairview
  18040, // NU MOA
  13400, // NU Lipa
   9600, // NU Dasmariñas
   8750, // NU Clark
   7320, // NU East Ortigas
   6180, // NU Bacolod
   5040, // NU Cebu
   3900, // NU Las Piñas
   2210, // NU Nazareth School
];
const TOTAL_CAMPUS_POINTS = CAMPUS_POINTS.reduce((s, p) => s + p, 0); // 254,844

function formatValue(val) {
  if (val === null || val === undefined) return '—';
  if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
  if (val >= 1000)    return `${Math.round(val / 1000)}K`;
  return val.toLocaleString();
}

function StatCard({ card, stats, loading }) {
  const value      = stats?.[card.valueKey];
  const change     = card.changeKey ? stats?.[card.changeKey] : null;
  const showArrow  = card.changeUp !== null && change !== null && change !== undefined;
  const arrowUp    = card.changeUp !== false;
  const arrowColor = arrowUp ? 'var(--tier-contributor)' : 'var(--tier-ambassador)';

  return (
    <div
      style={{
        flex: '1 1 0', minWidth: '180px',
        background: 'var(--card-bg)', borderRadius: 'var(--radius-md)',
        border: '1px solid var(--card-border)', borderTop: `3px solid ${card.borderColor}`,
        padding: '1.1rem 1.2rem 1rem', position: 'relative', overflow: 'hidden',
        boxShadow: 'var(--card-shadow)', transition: 'box-shadow 0.2s',
        display: 'flex', flexDirection: 'column', gap: '0.15rem',
      }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'}
      onMouseLeave={e => e.currentTarget.style.boxShadow = 'var(--card-shadow)'}
    >
      <div style={{ position: 'absolute', top: '0.6rem', right: '0.8rem', color: card.iconColor, pointerEvents: 'none' }}>
        {card.icon}
      </div>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.09em', color: 'var(--text-muted)', textTransform: 'uppercase', lineHeight: 1.2 }}>
        {card.label}
      </p>
      <p style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.02em' }}>
        {loading ? (
          <span style={{ display: 'inline-block', width: 80, height: 28, borderRadius: 'var(--radius-sm)', background: 'var(--surface-alt)', animation: 'skeletonPulse 1.4s ease-in-out infinite' }} />
        ) : formatValue(value)}
      </p>
      <p style={{ margin: '0.35rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 500, color: showArrow ? arrowColor : 'var(--text-muted)', lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
        {showArrow && (
          <span style={{ fontWeight: 700, fontSize: '0.8rem', color: arrowColor }}>
            ↑ {card.isPercent ? `${change}%` : change}
          </span>
        )}
        <span style={{ color: showArrow ? 'var(--text-muted)' : undefined }}>{card.changeLabel}</span>
      </p>
    </div>
  );
}

export default function SummaryCardsComponent({ onNewChallenge }) {
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setStats({
        activeCampaigns:        8,
        activeCampaignsChange:  2,
        totalSubmissions:       4872,
        totalSubmissionsChange: 18,
        // Exact sum of all 13 campus CP values from feed_page leaderboard
        totalPoints:            TOTAL_CAMPUS_POINTS, // 254,844
        flaggedSubmissions:     23,
        flaggedSubmissionsChange: 5,
      });
      setLoading(false);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 700, color: 'var(--brand-primary)', letterSpacing: '0.01em', lineHeight: 1.1 }}>
        Super Admin Dashboard
      </h1>

      <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.85rem', flexWrap: 'wrap' }}>
        <button
          onClick={onNewChallenge}
          style={{
            flexShrink: 0, width: '88px', minHeight: '100px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: '0.45rem', background: 'var(--brand-primary)', border: 'none',
            borderRadius: 'var(--radius-md)', cursor: 'pointer', color: 'var(--text-inverse)',
            fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700,
            letterSpacing: '0.02em', lineHeight: 1.3, textAlign: 'center',
            padding: '0.75rem 0.5rem',
            transition: 'background 0.15s, transform 0.15s, box-shadow 0.15s',
            boxShadow: 'var(--card-shadow)',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-primary-dark)'; e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'var(--card-shadow)'; }}
        >
          <Image src="/assets/icons/add_story_icon.png" alt="" width={30} height={30} style={{ objectFit: 'contain', pointerEvents: 'none' }} />
          New Challenge
        </button>

        {STAT_CARDS.map(card => (
          <StatCard key={card.key} card={card} stats={stats} loading={loading} />
        ))}
      </div>

      <style>{`
        @keyframes skeletonPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>
    </div>
  );
}