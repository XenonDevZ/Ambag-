'use client';

import { useState } from 'react';

const TIER_DATA = [
  {
    tier: 'Spark',
    icon: '/assets/badges/spark.png',
    color: '#F59E0B',
    bgFrom: 'rgba(245,158,11,0.18)',
    bgTo: 'rgba(245,158,11,0.04)',
    borderColor: '#F59E0B',
    subRanks: [
      { rank: 'Spark I',    xp: '0 – 25',    unlock: 'Your journey begins here. Default avatar with a clean slate — get your first login streak going.' },
      { rank: 'Spark II',   xp: '26 – 50',   unlock: "Keep posting and engaging daily. You'll become eligible to earn the Trailblazer badge." },
      { rank: 'Spark III',  xp: '51 – 75',   unlock: 'Stay consistent with daily tasks. Your profile unlocks the Spark Frame cosmetic.' },
      { rank: 'Spark IV',   xp: '76 – 100',  unlock: "One more CP gain after hitting 100 and you'll promote straight into Rising Star I." },
    ],
  },
  {
    tier: 'Rising Star',
    icon: '/assets/badges/rising_star.png',
    color: '#4DB89A',
    bgFrom: 'rgba(77,184,154,0.18)',
    bgTo: 'rgba(77,184,154,0.04)',
    borderColor: '#4DB89A',
    subRanks: [
      { rank: 'Rising Star I',   xp: '100 – 175',  unlock: 'Season 1 members who reach this rank earn the exclusive Founding Member badge. Your shimmer frame activates.' },
      { rank: 'Rising Star II',  xp: '176 – 250',  unlock: 'Your streak counter becomes publicly visible on your profile. Keep that streak alive!' },
      { rank: 'Rising Star III', xp: '251 – 325',  unlock: 'Complete 10 daily tasks in one week to unlock Glow: Teal aura eligibility.' },
      { rank: 'Rising Star IV',  xp: '326 – 400',  unlock: "You're on the verge of something bigger — your next CP gain promotes you to Contributor I." },
    ],
  },
  {
    tier: 'Contributor',
    icon: '/assets/badges/contributor.png',
    color: '#3B82F6',
    bgFrom: 'rgba(59,130,246,0.18)',
    bgTo: 'rgba(59,130,246,0.04)',
    borderColor: '#3B82F6',
    subRanks: [
      { rank: 'Contributor I',   xp: '401 – 625',     unlock: "Your Contributor Frame unlocks automatically. You'll also receive the Impact Starter badge." },
      { rank: 'Contributor II',  xp: '626 – 850',     unlock: 'Your SDG interest data becomes visible on the campus leaderboard for the community to see.' },
      { rank: 'Contributor III', xp: '851 – 1,075',   unlock: 'You become eligible to receive an online course coupon reward once a partner is confirmed.' },
      { rank: 'Contributor IV',  xp: '1,076 – 1,300', unlock: 'Complete enough campaigns and dailies to reach this rank and earn the Consistency Actor Badge.' },
    ],
  },
  {
    tier: 'Advocate',
    icon: '/assets/badges/advocate.png',
    color: '#8B5CF6',
    bgFrom: 'rgba(139,92,246,0.18)',
    bgTo: 'rgba(139,92,246,0.04)',
    borderColor: '#8B5CF6',
    subRanks: [
      { rank: 'Advocate I',   xp: '1,300 – 1,800', unlock: 'You can now submit a verified badge request. The Community Catalyst Badge becomes available.' },
      { rank: 'Advocate II',  xp: '1,801 – 2,300', unlock: 'Reach here to unlock eligibility for NU event ticket rewards. Attend campus events for free!' },
      { rank: 'Advocate III', xp: '2,301 – 2,800', unlock: 'Your aura upgrades — the Glow: Gold aura becomes available to equip on your profile.' },
      { rank: 'Advocate IV',  xp: '2,800 – 3,500', unlock: 'The purple frame glow activates. Your next CP gain crosses you over into Ambassador I.' },
    ],
  },
  {
    tier: 'Ambassador',
    icon: '/assets/badges/ambassador.png',
    color: '#EC4899',
    bgFrom: 'rgba(236,72,153,0.18)',
    bgTo: 'rgba(236,72,153,0.04)',
    borderColor: '#EC4899',
    subRanks: [
      { rank: 'Ambassador I',   xp: '3,501 – 4,250', unlock: 'You earn the Verified Impact Badge plus an exclusive seasonal Ambassador Frame tied to this season forever.' },
      { rank: 'Ambassador II',  xp: '4,251 – 5,500', unlock: 'You become eligible for SM discount codes and entry into the GCash seasonal prize pool.' },
      { rank: 'Ambassador III', xp: '5,501 – 6,750', unlock: 'Partner reward eligibility opens up — merch drops, vouchers, and more become redeemable.' },
      { rank: 'Ambassador IV',  xp: '6,751 – 8,000', unlock: 'Your certification pathway opens. One more push and you cross the threshold into Catalyst I.' },
    ],
  },
  {
    tier: 'Catalyst',
    icon: '/assets/badges/catalyst.png',
    color: '#F97316',
    bgFrom: 'rgba(249,115,22,0.18)',
    bgTo: 'rgba(249,115,22,0.04)',
    borderColor: '#F97316',
    subRanks: [
      { rank: 'Catalyst I',   xp: '8,001 – 10,500',  unlock: 'You earn the Global Visionary Badge and get featured on the Campus Leaderboard Feed.' },
      { rank: 'Catalyst II',  xp: '10,501 – 13,000', unlock: 'The Catalyst Fire Aura unlocks — an animated flame aura exclusive to this prestige tier. NFT badge minting opens in a future update.' },
      { rank: 'Catalyst III', xp: '13,001 – 16,500', unlock: 'Your campus becomes eligible for the Campus vs Campus trophy competition.' },
      { rank: 'Catalyst IV',  xp: '16,501+',          unlock: "No ceiling — the highest prestige. If you're #1 ranked on your campus, the Campus Legend Aura activates." },
    ],
  },
];

function TierSection({ tier, isOpen, onToggle }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      style={{
        borderRadius: '20px',
        overflow: 'hidden',
        border: `1.5px solid ${isOpen ? tier.borderColor : 'var(--frame-card-border-idle)'}`,
        background: isOpen
          ? `linear-gradient(160deg, ${tier.bgFrom} 0%, ${tier.bgTo} 100%)`
          : 'var(--frame-card-bg-idle)',
        boxShadow: isOpen
          ? 'var(--frame-card-shadow-active)'
          : 'var(--frame-card-shadow-idle)',
        transition: 'all 0.28s cubic-bezier(0.34, 1.2, 0.64, 1)',
        position: 'relative',
      }}
    >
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
        {/* Badge image */}
        <div style={{
          width: 52,
          height: 52,
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
          filter: `drop-shadow(0 2px 8px rgba(0,0,0,0.5))`,
          transition: 'filter 0.3s ease, transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
          transform: hovered ? 'scale(1.08) rotate(-2deg)' : 'scale(1) rotate(0deg)',
        }}>
          <img
            src={tier.icon}
            alt={tier.tier}
            style={{ width: 44, height: 44, objectFit: 'contain' }}
          />
        </div>

        {/* Title block */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1rem',
            fontWeight: 800,
            color: tier.color,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}>
            {tier.tier}
          </div>
          {/* Sub-label — theme-adaptive faint text */}
          <div style={{
            fontFamily: 'var(--font-body)',
            fontSize: '0.72rem',
            color: 'var(--text-on-surface-faint)',
            marginTop: '0.15rem',
            letterSpacing: '0.03em',
          }}>
            {tier.subRanks[0].xp.split('–')[0].trim()} – {tier.subRanks[tier.subRanks.length - 1].xp.split('–').pop().trim()} XP · {tier.subRanks.length} Sub-Ranks
          </div>
        </div>

        {/* XP range pill */}
        <div style={{
          padding: '0.3rem 0.75rem',
          borderRadius: '999px',
          background: `${tier.color}1a`,
          border: `1px solid ${tier.color}44`,
          fontFamily: 'var(--font-body)',
          fontSize: '0.68rem',
          fontWeight: 700,
          color: tier.color,
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}>
          {tier.subRanks[0].xp.split('–')[0].trim()}
          {' – '}
          {tier.subRanks[tier.subRanks.length - 1].xp.split('–').pop().trim()} XP
        </div>

        {/* Chevron */}
        <svg
          width="16" height="16" viewBox="0 0 24 24"
          fill="none" stroke={tier.color} strokeWidth="2.5"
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
            background: `linear-gradient(90deg, transparent, ${tier.color}33, transparent)`,
            marginBottom: '0.9rem',
          }} />

          {/* Column headers */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '170px 140px 1fr',
            gap: '0.75rem',
            padding: '0 0.75rem 0.5rem',
          }}>
            {['Sub-Rank', 'XP Range', 'How to Unlock'].map(h => (
              <span key={h} style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.63rem',
                fontWeight: 700,
                color: `${tier.color}88`,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}>{h}</span>
            ))}
          </div>

          {/* Rows */}
          {tier.subRanks.map((sr, i) => (
            <div
              key={sr.rank}
              style={{
                display: 'grid',
                gridTemplateColumns: '170px 140px 1fr',
                gap: '0.75rem',
                padding: '0.7rem 0.75rem',
                borderRadius: '14px',
                marginBottom: '0.25rem',
                background: i % 2 === 0
                  ? `linear-gradient(90deg, ${tier.color}0d, transparent)`
                  : 'transparent',
                transition: 'background 0.2s',
              }}
            >
              {/* Sub-rank label — theme-adaptive primary text */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{
                  width: 7, height: 7,
                  borderRadius: '50%',
                  background: tier.color,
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

              {/* XP badge */}
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{
                  background: `${tier.color}1a`,
                  border: `1px solid ${tier.color}44`,
                  borderRadius: '8px',
                  padding: '3px 9px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: tier.color,
                  letterSpacing: '0.03em',
                  whiteSpace: 'nowrap',
                }}>{sr.xp} XP</span>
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

export default function StatusTableRanksComponent() {
  const [openTier, setOpenTier] = useState('Spark');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {TIER_DATA.map(tier => (
        <TierSection
          key={tier.tier}
          tier={tier}
          isOpen={openTier === tier.tier}
          onToggle={() => setOpenTier(openTier === tier.tier ? null : tier.tier)}
        />
      ))}
    </div>
  );
}