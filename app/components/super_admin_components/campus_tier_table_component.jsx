'use client';

import { useState } from 'react';

const CAMPUS_TIERS = [
  {
    group: 'New Campus',
    color: '#F59E0B',
    bgFrom: 'rgba(245,158,11,0.18)',
    bgTo: 'rgba(245,158,11,0.04)',
    borderColor: '#F59E0B',
    icon: '🏫',
    subRanks: [
      { rank: 'New Campus I',   cp: '0 – 12K',   unlock: 'Your campus starts here. Encourage members to log in daily and complete tasks to push the collective score.' },
      { rank: 'New Campus II',  cp: '12K – 25K',  unlock: 'Keep the momentum going with daily engagement. Every post and comment counts toward your campus total.' },
      { rank: 'New Campus III', cp: '25K – 50K',  unlock: 'Halfway to Rising Campus — coordinate campus-wide campaign pushes to break through faster.' },
    ],
  },
  {
    group: 'Rising Campus',
    color: '#4DB89A',
    bgFrom: 'rgba(77,184,154,0.18)',
    bgTo: 'rgba(77,184,154,0.04)',
    borderColor: '#4DB89A',
    icon: '📈',
    subRanks: [
      { rank: 'Rising Campus I',   cp: '50K – 75K',   unlock: 'Your campus is gaining visibility. Rally members to hit Contributor tier individually to boost campus CP.' },
      { rank: 'Rising Campus II',  cp: '75K – 100K',  unlock: 'Double down on verified campaign submissions. They award significantly more CP than daily tasks alone.' },
      { rank: 'Rising Campus III', cp: '100K – 125K', unlock: "You're on the leaderboard. Push for Model Campus status by mobilizing high-rank users to participate actively." },
    ],
  },
  {
    group: 'Model Campus',
    color: '#3B82F6',
    bgFrom: 'rgba(59,130,246,0.18)',
    bgTo: 'rgba(59,130,246,0.04)',
    borderColor: '#3B82F6',
    icon: '🏛️',
    subRanks: [
      { rank: 'Model Campus I',   cp: '125K – 175K', unlock: 'Your campus is recognized as a model contributor. Compete in SDG Campus Wars to earn CP multiplier bonuses.' },
      { rank: 'Model Campus II',  cp: '175K – 225K', unlock: 'Sustain high output through campaign completions. Monthly campaign bonuses add 75 CP per member who finishes.' },
      { rank: 'Model Campus III', cp: '225K – 275K', unlock: "You're among the top campuses. Leverage your Ambassador and Advocate-tier members for the heaviest CP gains." },
      { rank: 'Model Campus IV',  cp: '275K – 325K', unlock: 'Keep all active members contributing through social shares and Do-This-Too actions for consistent daily gains.' },
      { rank: 'Model Campus V',   cp: '325K – 375K', unlock: 'One tier away from Star Campus — a final campaign surge can push you over the threshold.' },
    ],
  },
  {
    group: 'Star Campus',
    color: '#8B5CF6',
    bgFrom: 'rgba(139,92,246,0.18)',
    bgTo: 'rgba(139,92,246,0.04)',
    borderColor: '#8B5CF6',
    icon: '⭐',
    subRanks: [
      { rank: 'Star Campus I',   cp: '375K – 425K', unlock: 'Your campus stands out nationally. Top-performing members become eligible for exclusive event invites.' },
      { rank: 'Star Campus II',  cp: '425K – 475K', unlock: 'Sustained output at this level puts your campus in contention for seasonal tournament eligibility.' },
      { rank: 'Star Campus III', cp: '475K – 525K', unlock: "You're in the upper tier. Push Catalyst-level users to complete global challenges for maximum CP bursts." },
      { rank: 'Star Campus IV',  cp: '525K – 575K', unlock: 'Keep your streak of active contributors going strong. Consistency beats single-day spikes every time.' },
      { rank: 'Star Campus V',   cp: '575K – 625K', unlock: "You're approaching Radiant status. One strong campaign completion wave can bridge the gap." },
    ],
  },
  {
    group: 'Radiant Campus',
    color: '#EC4899',
    bgFrom: 'rgba(236,72,153,0.18)',
    bgTo: 'rgba(236,72,153,0.04)',
    borderColor: '#EC4899',
    icon: '✨',
    subRanks: [
      { rank: 'Radiant Campus I',   cp: '625K – 700K',  unlock: 'Your campus is a top-tier SDG force. Members at this level are eligible for partner reward pools.' },
      { rank: 'Radiant Campus II',  cp: '700K – 775K',  unlock: 'Coordinate global challenge completions en masse. Each verified submission from your campus adds massive weight.' },
      { rank: 'Radiant Campus III', cp: '775K – 850K',  unlock: "You're competing for seasonal Campus Champion honors. Top 10 members will earn the Campus Champion Frame." },
      { rank: 'Radiant Campus IV',  cp: '850K – 950K',  unlock: 'Nearly at prestige level. Organize campus-wide social sharing drives to accelerate the final push.' },
      { rank: 'Radiant Campus V',   cp: '950K – 1.05M', unlock: 'The final stretch before Legend. Your campus is a recognized national SDG leader.' },
      { rank: 'Radiant Campus VI',  cp: '1.05M – 1.2M', unlock: 'Almost there — sustain your highest-activity weeks to cross into Legend Campus territory.' },
    ],
  },
  {
    group: 'Legend Campus',
    color: '#F97316',
    bgFrom: 'rgba(249,115,22,0.18)',
    bgTo: 'rgba(249,115,22,0.04)',
    borderColor: '#F97316',
    icon: '👑',
    subRanks: [
      { rank: 'Legend Campus', cp: '1.2M+', unlock: 'The absolute peak — no ceiling. Your campus is crowned the definitive SDG champion of the season, earning the Legend Campus Aura and eternal bragging rights.' },
    ],
  },
];

function CampusTierSection({ group, isOpen, onToggle }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div style={{
      borderRadius: '20px',
      overflow: 'hidden',
      border: `1.5px solid ${isOpen ? group.borderColor : 'var(--frame-card-border-idle)'}`,
      background: isOpen
        ? `linear-gradient(160deg, ${group.bgFrom} 0%, ${group.bgTo} 100%)`
        : 'var(--frame-card-bg-idle)',
      boxShadow: isOpen
        ? 'var(--frame-card-shadow-active)'
        : 'var(--frame-card-shadow-idle)',
      transition: 'all 0.28s cubic-bezier(0.34, 1.2, 0.64, 1)',
      position: 'relative',
    }}>
      {/* Top gloss strip */}
      <div style={{
        position: 'absolute',
        top: 0, left: 0, right: 0,
        height: '40%',
        background: 'linear-gradient(180deg, var(--surface-gloss) 0%, transparent 100%)',
        borderRadius: '20px 20px 0 0',
        pointerEvents: 'none',
      }} />

      {/* Header button */}
      <button
        onClick={onToggle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          padding: '1.1rem 1.25rem',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Icon block */}
        <div style={{
          width: 52,
          height: 52,
          borderRadius: '14px',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
          background: `${group.color}1a`,
          border: `1.5px solid ${group.color}44`,
          fontSize: '1.5rem',
          transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
          transform: hovered ? 'scale(1.08) rotate(-2deg)' : 'scale(1) rotate(0deg)',
        }}>
          {group.icon}
        </div>

        {/* Title block */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1rem',
            fontWeight: 800,
            color: group.color,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}>
            {group.group}
          </div>
          {/* Sub-label — theme-adaptive faint text */}
          <div style={{
            fontFamily: 'var(--font-body)',
            fontSize: '0.72rem',
            color: 'var(--text-on-surface-faint)',
            marginTop: '0.15rem',
            letterSpacing: '0.03em',
          }}>
            {group.subRanks[0].cp.split('–')[0].trim()} – {group.subRanks[group.subRanks.length - 1].cp.split('–').pop().trim()} CP · {group.subRanks.length} Sub-Rank{group.subRanks.length > 1 ? 's' : ''}
          </div>
        </div>

        {/* CP range pill */}
        <div style={{
          padding: '0.3rem 0.75rem',
          borderRadius: '999px',
          background: `${group.color}1a`,
          border: `1px solid ${group.color}44`,
          fontFamily: 'var(--font-body)',
          fontSize: '0.68rem',
          fontWeight: 700,
          color: group.color,
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}>
          {group.subRanks[0].cp.split('–')[0].trim()}
          {' – '}
          {group.subRanks[group.subRanks.length - 1].cp.split('–').pop().trim()} CP
        </div>

        {/* Chevron */}
        <svg
          width="16" height="16" viewBox="0 0 24 24"
          fill="none" stroke={group.color} strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round"
          style={{
            flexShrink: 0,
            opacity: 0.75,
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.3s ease',
          }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Sub-rank rows */}
      {isOpen && (
        <div style={{ padding: '0 1.25rem 1.25rem', position: 'relative', zIndex: 1 }}>

          {/* Divider */}
          <div style={{
            height: '1px',
            background: `linear-gradient(90deg, transparent, ${group.color}33, transparent)`,
            marginBottom: '0.9rem',
          }} />

          {/* Column headers */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '180px 140px 1fr',
            gap: '0.75rem',
            padding: '0 0.75rem 0.5rem',
          }}>
            {['Sub-Rank', 'CP Range', 'How to Advance'].map(h => (
              <span key={h} style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.63rem',
                fontWeight: 700,
                color: `${group.color}88`,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}>{h}</span>
            ))}
          </div>

          {/* Rows */}
          {group.subRanks.map((sr, i) => (
            <div
              key={sr.rank}
              style={{
                display: 'grid',
                gridTemplateColumns: '180px 140px 1fr',
                gap: '0.75rem',
                padding: '0.7rem 0.75rem',
                borderRadius: '14px',
                marginBottom: '0.25rem',
                background: i % 2 === 0
                  ? `linear-gradient(90deg, ${group.color}0d, transparent)`
                  : 'transparent',
                transition: 'background 0.2s',
              }}
            >
              {/* Sub-rank label — theme-adaptive primary text */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{
                  width: 7, height: 7,
                  borderRadius: '50%',
                  background: group.color,
                  flexShrink: 0,
                }} />
                <span style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--text-on-surface-primary)',
                  letterSpacing: '0.02em',
                }}>{sr.rank}</span>
              </div>

              {/* CP badge */}
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{
                  background: `${group.color}1a`,
                  border: `1px solid ${group.color}44`,
                  borderRadius: '8px',
                  padding: '3px 9px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: group.color,
                  letterSpacing: '0.03em',
                  whiteSpace: 'nowrap',
                }}>{sr.cp} CP</span>
              </div>

              {/* Unlock description — theme-adaptive muted text */}
              <p style={{
                margin: 0,
                fontFamily: 'var(--font-body)',
                fontSize: '0.76rem',
                color: 'var(--text-on-surface-muted)',
                lineHeight: 1.55,
              }}>{sr.unlock}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CampusTierTableComponent() {
  const [openGroup, setOpenGroup] = useState('New Campus');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {CAMPUS_TIERS.map(group => (
        <CampusTierSection
          key={group.group}
          group={group}
          isOpen={openGroup === group.group}
          onToggle={() => setOpenGroup(openGroup === group.group ? null : group.group)}
        />
      ))}
    </div>
  );
}