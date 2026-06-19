'use client';

import { useState } from 'react';

const BADGES = [
  {
    name: 'Founding Member',
    icon: '🏅',
    color: '#F59E0B',
    bgFrom: 'rgba(245,158,11,0.18)',
    bgTo: 'rgba(245,158,11,0.04)',
    trigger: 'Be among the first 500 users to join the platform.',
    description: "An exclusive gold laurel badge with an \"OG\" label. Once this batch fills up, it's gone forever — it marks you as one of the platform's original builders.",
    style: 'Gold laurel with "OG" label',
    rarity: 'Legendary',
    rarityColor: '#F59E0B',
  },
  {
    name: 'Trailblazer',
    icon: '🔥',
    color: '#F97316',
    bgFrom: 'rgba(249,115,22,0.18)',
    bgTo: 'rgba(249,115,22,0.04)',
    trigger: 'Complete your first 3 daily tasks.',
    description: 'Finish any 3 daily tasks to light up your profile with this flame icon badge. It shows the community you hit the ground running.',
    style: 'Flame icon, amber color',
    rarity: 'Common',
    rarityColor: '#4DB89A',
  },
  {
    name: 'SDG Champion',
    icon: '🌍',
    color: '#3B82F6',
    bgFrom: 'rgba(59,130,246,0.18)',
    bgTo: 'rgba(59,130,246,0.04)',
    trigger: 'Tag 5 different SDGs across your posts.',
    description: "Post content that spans 5 distinct SDG categories. It proves you're not just focused on one cause — you're a broad-spectrum changemaker.",
    style: 'Globe icon with 17-colored ring',
    rarity: 'Uncommon',
    rarityColor: '#4DB89A',
  },
  {
    name: 'Streak Legend',
    icon: '⚡',
    color: '#4DB89A',
    bgFrom: 'rgba(77,184,154,0.18)',
    bgTo: 'rgba(77,184,154,0.04)',
    trigger: 'Maintain a 30-day consecutive daily login streak.',
    description: 'Log in every single day for 30 days without breaking your streak. This electric blue badge is your proof of iron discipline.',
    style: 'Lightning bolt, electric blue',
    rarity: 'Rare',
    rarityColor: '#3B82F6',
  },
  {
    name: 'Vocal Advocate',
    icon: '📣',
    color: '#4DB89A',
    bgFrom: 'rgba(77,184,154,0.18)',
    bgTo: 'rgba(77,184,154,0.04)',
    trigger: "Leave 50 comments on other users' posts.",
    description: "Engage with the community by leaving 50 meaningful comments. Build relationships and show the platform you're here to uplift others, not just post.",
    style: 'Megaphone icon, teal',
    rarity: 'Uncommon',
    rarityColor: '#4DB89A',
  },
  {
    name: 'Impact Starter',
    icon: '🌟',
    color: '#F59E0B',
    bgFrom: 'rgba(245,158,11,0.18)',
    bgTo: 'rgba(245,158,11,0.04)',
    trigger: 'Reach Contributor tier (401+ XP).',
    description: 'Cross the Contributor threshold by stacking daily tasks, posting SDG content, and engaging consistently. This silver-gold gradient badge marks your evolution.',
    style: 'Rising star, silver-gold gradient',
    rarity: 'Uncommon',
    rarityColor: '#4DB89A',
  },
  {
    name: 'Top Nationalian',
    icon: '🛡️',
    color: '#3B82F6',
    bgFrom: 'rgba(59,130,246,0.18)',
    bgTo: 'rgba(59,130,246,0.04)',
    trigger: 'Enter the top 50 on the overall leaderboard.',
    description: 'Climb the ranks to a top-50 position by outpacing other users in XP accumulation. The NU-branded navy gold shield marks your elite standing.',
    style: 'NU-branded shield, navy gold',
    rarity: 'Rare',
    rarityColor: '#3B82F6',
  },
  {
    name: 'Grenadier / SMG Master',
    icon: '🎖️',
    color: '#8B5CF6',
    bgFrom: 'rgba(139,92,246,0.18)',
    bgTo: 'rgba(139,92,246,0.04)',
    trigger: 'Complete 25 verified task submissions.',
    description: 'Submit 25 tasks that pass validation review. Every verified submission shows real-world SDG action — this military-inspired badge honors your dedication.',
    style: 'Military-inspired, dark purple gold',
    rarity: 'Epic',
    rarityColor: '#8B5CF6',
  },
  {
    name: 'Community Catalyst',
    icon: '💎',
    color: '#EC4899',
    bgFrom: 'rgba(236,72,153,0.18)',
    bgTo: 'rgba(236,72,153,0.04)',
    trigger: 'Reach Advocate I tier (1,300+ XP).',
    description: 'Push past the Advocate threshold through a mix of campaigns and daily tasks. This badge signals your verified status and deep community impact.',
    style: 'Diamond glow, magenta accent',
    rarity: 'Epic',
    rarityColor: '#8B5CF6',
  },
  {
    name: 'Global Visionary',
    icon: '✦',
    color: '#F97316',
    bgFrom: 'rgba(249,115,22,0.18)',
    bgTo: 'rgba(249,115,22,0.04)',
    trigger: 'Reach Catalyst I tier (8,001+ XP).',
    description: "Achieve the Catalyst tier by grinding campaigns, verified submissions, and sustained daily engagement over many weeks. This prestige badge places you among the platform's elite.",
    style: 'Cosmic flame, prestige orange',
    rarity: 'Legendary',
    rarityColor: '#F59E0B',
  },
];

function BadgeCard({ badge, isSelected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const active = isSelected || hovered;

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: active
          ? `linear-gradient(160deg, ${badge.bgFrom}, ${badge.bgTo})`
          : 'var(--frame-card-bg-idle)',
        border: `1.5px solid ${active ? badge.color : 'var(--frame-card-border-idle)'}`,
        borderRadius: '20px',
        padding: '1rem 0.75rem',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.28s cubic-bezier(0.34, 1.2, 0.64, 1)',
        boxShadow: active
          ? 'var(--frame-card-shadow-active)'
          : 'var(--frame-card-shadow-idle)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
        transform: active ? 'translateY(-4px) scale(1.02)' : 'none',
        position: 'relative',
        overflow: 'hidden',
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

      {/* Badge icon shell */}
      <div style={{
        width: 56, height: 56,
        borderRadius: '14px',
        background: `${badge.color}1a`,
        border: `1.5px solid ${badge.color}44`,
        display: 'grid',
        placeItems: 'center',
        fontSize: '1.75rem',
        transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
        transform: active ? 'scale(1.08) rotate(-2deg)' : 'scale(1) rotate(0deg)',
        position: 'relative',
        zIndex: 1,
      }}>
        {badge.icon}
      </div>

      {/* Rarity dot */}
      <div style={{
        width: 6, height: 6, borderRadius: '50%',
        background: badge.rarityColor,
        position: 'relative',
        zIndex: 1,
      }} />

      {/* Name */}
      <span style={{
        fontFamily: 'var(--font-display)',
        fontSize: '0.7rem',
        fontWeight: 700,
        color: active ? badge.color : 'var(--text-on-surface-muted)',
        letterSpacing: '0.03em',
        textAlign: 'center',
        lineHeight: 1.3,
        transition: 'color 0.2s',
        position: 'relative',
        zIndex: 1,
      }}>{badge.name}</span>
    </button>
  );
}

export default function BadgesComponent() {
  const [selected, setSelected] = useState(BADGES[0]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Badge grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
        gap: '0.65rem',
      }}>
        {BADGES.map(badge => (
          <BadgeCard
            key={badge.name}
            badge={badge}
            isSelected={selected?.name === badge.name}
            onClick={() => setSelected(badge)}
          />
        ))}
      </div>

      {/* Detail panel */}
      {selected && (
        <div
          key={selected.name}
          style={{
            borderRadius: '20px',
            border: `1.5px solid ${selected.color}55`,
            background: `linear-gradient(160deg, ${selected.bgFrom}, ${selected.bgTo})`,
            padding: '1.25rem',
            boxShadow: 'var(--frame-card-shadow-active)',
            display: 'flex',
            gap: '1.25rem',
            alignItems: 'flex-start',
            animation: 'fadeIn 0.22s ease-out',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Top gloss strip */}
          <div style={{
            position: 'absolute',
            top: 0, left: 0, right: 0,
            height: '35%',
            background: 'linear-gradient(180deg, var(--surface-gloss) 0%, transparent 100%)',
            borderRadius: '20px 20px 0 0',
            pointerEvents: 'none',
          }} />

          {/* Large icon */}
          <div style={{
            width: 72, height: 72, flexShrink: 0,
            borderRadius: '18px',
            background: `${selected.color}1a`,
            border: `1.5px solid ${selected.color}44`,
            display: 'grid',
            placeItems: 'center',
            fontSize: '2.4rem',
            position: 'relative',
            zIndex: 1,
          }}>
            {selected.icon}
          </div>

          <div style={{ flex: 1, minWidth: 0, position: 'relative', zIndex: 1 }}>
            {/* Name + rarity */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              marginBottom: '0.5rem',
              flexWrap: 'wrap',
            }}>
              <h3 style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                fontWeight: 800,
                color: selected.color,
                letterSpacing: '0.03em',
              }}>{selected.name}</h3>
              <span style={{
                background: `${selected.rarityColor}1a`,
                border: `1px solid ${selected.rarityColor}44`,
                borderRadius: '999px',
                padding: '2px 10px',
                fontFamily: 'var(--font-body)',
                fontSize: '0.63rem',
                fontWeight: 700,
                color: selected.rarityColor,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}>{selected.rarity}</span>
            </div>

            {/* Trigger pill */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              marginBottom: '0.65rem',
              padding: '0.5rem 0.75rem',
              background: `${selected.color}0d`,
              border: `1px solid ${selected.color}33`,
              borderRadius: '12px',
            }}>
              <span style={{ fontSize: '0.75rem', flexShrink: 0 }}>🎯</span>
              <p style={{
                margin: 0,
                fontFamily: 'var(--font-body)',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: selected.color,
                lineHeight: 1.45,
              }}>{selected.trigger}</p>
            </div>

            {/* Description — theme-adaptive muted text */}
            <p style={{
              margin: 0,
              fontFamily: 'var(--font-body)',
              fontSize: '0.8rem',
              color: 'var(--text-on-surface-muted)',
              lineHeight: 1.6,
            }}>{selected.description}</p>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}