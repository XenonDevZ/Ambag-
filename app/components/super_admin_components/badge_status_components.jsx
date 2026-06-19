'use client';

import { useState, useRef } from 'react';
import StatusTableRanksComponent from './status_table_ranks_component';
import CampusTierTableComponent from './campus_tier_table_component';
import BadgesComponent from './badges_component';
import AvatarFramesComponent from './avatar_frames_component';

const TABS = [
  {
    id: 'user-ranks',
    label: 'User Ranks',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
    description: 'Individual XP tiers from Spark to Catalyst — and how to climb them.',
  },
  {
    id: 'campus-ranks',
    label: 'Campus Ranks',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
    ),
    description: 'Collective campus CP tiers from New Campus to Legend Campus.',
  },
  {
    id: 'badges',
    label: 'Badges',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="6"/>
        <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/>
      </svg>
    ),
    description: 'Achievement badges earned through specific actions and milestones.',
  },
  {
    id: 'frames',
    label: 'Avatar Frames',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3" ry="3"/>
        <circle cx="12" cy="12" r="4"/>
      </svg>
    ),
    description: 'Cosmetic profile frames unlocked by tier progression and seasonal achievements.',
  },
];

const TIER_CARDS = [
  {
    id:          'spark',
    label:       'Spark',
    src:         '/assets/badges/spark.png',
    description: 'Every great impact begins here.',
    color:       '#F59E0B',
    borderColor: '#F59E0B',
    bgFrom:      'rgba(245,158,11,0.18)',
    bgTo:        'rgba(245,158,11,0.04)',
    points:      '0 – 50 pts',
  },
  {
    id:          'rising_star',
    label:       'Rising Star',
    src:         '/assets/badges/rising_star.png',
    description: 'Welcome to Ambag+!',
    color:       '#4DB89A',
    borderColor: '#4DB89A',
    bgFrom:      'rgba(77,184,154,0.18)',
    bgTo:        'rgba(77,184,154,0.04)',
    points:      '51 – 200 pts',
  },
  {
    id:          'contributor',
    label:       'Contributor',
    src:         '/assets/badges/contributor.png',
    description: 'Keep contributing!',
    color:       '#3B82F6',
    borderColor: '#3B82F6',
    bgFrom:      'rgba(59,130,246,0.18)',
    bgTo:        'rgba(59,130,246,0.04)',
    points:      '201 – 750 pts',
  },
  {
    id:          'advocate',
    label:       'Advocate',
    src:         '/assets/badges/advocate.png',
    description: 'Making a difference.',
    color:       '#8B5CF6',
    borderColor: '#8B5CF6',
    bgFrom:      'rgba(139,92,246,0.18)',
    bgTo:        'rgba(139,92,246,0.04)',
    points:      '751 – 2,000 pts',
  },
  {
    id:          'ambassador',
    label:       'Ambassador',
    src:         '/assets/badges/ambassador.png',
    description: 'An SDG champion!',
    color:       '#EC4899',
    borderColor: '#EC4899',
    bgFrom:      'rgba(236,72,153,0.18)',
    bgTo:        'rgba(236,72,153,0.04)',
    points:      '2,001 – 5,000 pts',
  },
  {
    id:          'catalyst',
    label:       'Catalyst',
    src:         '/assets/badges/catalyst.png',
    description: 'True SDG legend!',
    color:       '#F97316',
    borderColor: '#F97316',
    bgFrom:      'rgba(249,115,22,0.18)',
    bgTo:        'rgba(249,115,22,0.04)',
    points:      '5,001+ pts',
  },
];

function TierCard({ tier, index }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flex:            '0 0 220px',
        display:         'flex',
        flexDirection:   'column',
        alignItems:      'center',
        gap:             '0.75rem',
        padding:         '1.5rem 1.25rem 1.25rem',
        borderRadius:    '20px',
        background:      `linear-gradient(160deg, ${tier.bgFrom} 0%, ${tier.bgTo} 100%)`,
        border:          `1.5px solid ${hovered ? tier.borderColor : 'var(--frame-card-border-idle)'}`,
        boxShadow:       hovered
          ? `0 0 28px ${tier.color}44, var(--frame-card-shadow-active)`
          : 'var(--frame-card-shadow-idle)',
        cursor:          'default',
        transition:      'all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
        transform:       hovered ? 'translateY(-6px) scale(1.02)' : 'translateY(0) scale(1)',
        position:        'relative',
        overflow:        'hidden',
        animationDelay:  `${index * 0.06}s`,
        animation:       'cardEntrance 0.5s cubic-bezier(0.34,1.2,0.64,1) both',
      }}
    >
      {/* Shimmer overlay on hover */}
      <div style={{
        position:   'absolute',
        inset:      0,
        background: hovered
          ? `radial-gradient(ellipse at 50% 0%, ${tier.color}18 0%, transparent 65%)`
          : 'none',
        transition: 'all 0.3s ease',
        pointerEvents: 'none',
      }} />

      {/* Top gloss strip */}
      <div style={{
        position:   'absolute',
        top:        0, left: 0, right: 0,
        height:     '35%',
        background: 'linear-gradient(180deg, var(--surface-gloss) 0%, transparent 100%)',
        borderRadius: '20px 20px 0 0',
        pointerEvents: 'none',
      }} />

      {/* Badge image */}
      <div style={{
        width:        '120px',
        height:       '120px',
        display:      'grid',
        placeItems:   'center',
        position:     'relative',
        zIndex:       1,
        filter:       hovered
          ? `drop-shadow(0 0 18px ${tier.color}cc) drop-shadow(0 4px 12px rgba(0,0,0,0.6))`
          : `drop-shadow(0 4px 12px rgba(0,0,0,0.5))`,
        transition:   'filter 0.3s ease',
      }}>
        <img
          src={tier.src}
          alt={tier.label}
          style={{
            width:      '110px',
            height:     '110px',
            objectFit:  'contain',
            transform:  hovered ? 'scale(1.08) rotate(-2deg)' : 'scale(1) rotate(0deg)',
            transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
          }}
        />
      </div>

      {/* Tier label */}
      <span style={{
        fontFamily:  'var(--font-display)',
        fontSize:    '1rem',
        fontWeight:  800,
        color:       tier.color,
        letterSpacing: '0.04em',
        position:    'relative',
        zIndex:      1,
        textShadow:  `0 0 12px ${tier.color}66`,
      }}>
        {tier.label}
      </span>

      {/* Description */}
      <p style={{
        margin:      0,
        fontFamily:  'var(--font-body)',
        fontSize:    '0.78rem',
        color:       'var(--text-on-surface-muted)',
        textAlign:   'center',
        lineHeight:  1.5,
        position:    'relative',
        zIndex:      1,
      }}>
        {tier.description}
      </p>

      {/* Points badge */}
      <div style={{
        marginTop:   'auto',
        padding:     '0.3rem 0.75rem',
        borderRadius: '999px',
        background:  `${tier.color}1a`,
        border:      `1px solid ${tier.color}44`,
        fontFamily:  'var(--font-body)',
        fontSize:    '0.68rem',
        fontWeight:  700,
        color:       tier.color,
        letterSpacing: '0.06em',
        position:    'relative',
        zIndex:      1,
      }}>
        {tier.points}
      </div>
    </div>
  );
}

export default function BadgeStatusComponents() {
  const [activeTab, setActiveTab] = useState('user-ranks');

  const current = TABS.find(t => t.id === activeTab);

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* ── Header card ─────────────────────────────────────────────────── */}
      <div style={{
        borderRadius:    '20px',
        background:      'var(--frame-card-bg-idle)',
        border:          '1.5px solid var(--frame-card-border-idle)',
        padding:         '1.5rem 1.5rem 1.25rem',
        display:         'flex',
        flexDirection:   'column',
        gap:             '1.25rem',
        boxShadow:       'var(--frame-card-shadow-active)',
        position:        'relative',
        overflow:        'hidden',
      }}>
        {/* Ambient glow blobs */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'radial-gradient(ellipse at 15% 60%, rgba(245,158,11,0.06) 0%, transparent 55%), radial-gradient(ellipse at 85% 40%, rgba(249,115,22,0.06) 0%, transparent 55%)',
        }} />

        {/* Title */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h2 style={{
            margin:        '0 0 0.25rem',
            fontFamily:    'var(--font-display)',
            fontSize:      '1.25rem',
            fontWeight:    800,
            color:         'var(--text-primary)',
            letterSpacing: '0.03em',
          }}>
            My Badges &amp; Perks
          </h2>
          <p style={{
            margin:     0,
            fontFamily: 'var(--font-body)',
            fontSize:   '0.8rem',
            color:      'var(--text-on-surface-faint)',
            lineHeight: 1.5,
          }}>
            Track every rank tier, campus standing, achievement badge, and profile cosmetic in one place.
          </p>
        </div>

        {/* Horizontally scrollable tier card strip */}
        <div
          style={{
            display:         'flex',
            gap:             '1rem',
            overflowX:       'auto',
            paddingBottom:   '0.5rem',
            scrollSnapType:  'x mandatory',
            scrollBehavior:  'smooth',
            msOverflowStyle: 'none',
            scrollbarWidth:  'none',
            position:        'relative',
            zIndex:          1,
          }}
        >
          <style>{`.tier-strip::-webkit-scrollbar { display: none; }`}</style>
          {TIER_CARDS.map((tier, i) => (
            <div key={tier.id} style={{ scrollSnapAlign: 'start', flex: '0 0 auto' }}>
              <TierCard tier={tier} index={i} />
            </div>
          ))}
        </div>
      </div>

      {/* ── Tab bar ───────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display:       'flex',
                alignItems:    'center',
                gap:           '0.45rem',
                padding:       '0.55rem 1.1rem',
                borderRadius:  '12px',
                border:        `1.5px solid ${isActive ? 'var(--brand-primary, #4db89a)' : 'var(--frame-card-border-idle)'}`,
                background:    isActive
                  ? 'linear-gradient(135deg, rgba(77,184,154,0.18), rgba(77,184,154,0.06))'
                  : 'var(--frame-card-bg-idle)',
                color:         isActive ? 'var(--brand-primary, #4db89a)' : 'var(--text-on-surface-muted)',
                cursor:        'pointer',
                fontFamily:    'var(--font-display)',
                fontSize:      '0.82rem',
                fontWeight:    700,
                letterSpacing: '0.03em',
                transition:    'all 0.22s ease',
                boxShadow:     isActive ? '0 0 14px rgba(77,184,154,0.22)' : 'none',
                transform:     isActive ? 'translateY(-1px)' : 'none',
              }}
            >
              <span style={{ opacity: isActive ? 1 : 0.5, transition: 'opacity 0.2s' }}>
                {tab.icon}
              </span>
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Active tab description pill ───────────────────────────────────── */}
      <div style={{
        borderRadius: '14px',
        background:   'var(--frame-card-bg-idle)',
        border:       '1px solid var(--frame-card-border-idle)',
        padding:      '0.75rem 1rem',
        display:      'flex',
        alignItems:   'center',
        gap:          '0.65rem',
      }}>
        <span style={{ color: 'var(--brand-primary, #4db89a)', opacity: 0.85 }}>{current.icon}</span>
        <p style={{
          margin:     0,
          fontFamily: 'var(--font-body)',
          fontSize:   '0.8rem',
          color:      'var(--text-on-surface-faint)',
          lineHeight: 1.5,
        }}>
          {current.description}
        </p>
      </div>

      {/* ── Tab content ──────────────────────────────────────────────────── */}
      <div key={activeTab} style={{ animation: 'tabFadeIn 0.22s ease-out' }}>
        {activeTab === 'user-ranks'   && <StatusTableRanksComponent />}
        {activeTab === 'campus-ranks' && <CampusTierTableComponent />}
        {activeTab === 'badges'       && <BadgesComponent />}
        {activeTab === 'frames'       && <AvatarFramesComponent />}
      </div>

      <style>{`
        @keyframes tabFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes cardEntrance {
          from { opacity: 0; transform: translateY(16px) scale(0.95); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}