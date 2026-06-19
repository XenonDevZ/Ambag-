'use client';

import { useState } from 'react';

const AVATAR_FRAMES = [
  {
    name: 'Default Frame',
    tier: 'Starter',
    color: '#0ea5e9',
    rarity: 'Starter',
    rarityColor: '#0ea5e9',
    animated: false,
    exclusive: false,
    season: null,
    unlock: 'Automatically equipped when you create your account.',
    visual: 'A clean, simple teal border that gives your profile a fresh look from day one.',
  },
  {
    name: 'Spark Frame',
    tier: 'Spark III',
    color: '#06b6d4',
    rarity: 'Common',
    rarityColor: '#4DB89A',
    animated: false,
    exclusive: false,
    season: null,
    unlock: 'Reach Spark III (51+ XP) through daily tasks and engagement.',
    visual: 'A thin white glow border that surrounds your avatar with an icy shimmer.',
  },
  {
    name: 'Rising Star Frame',
    tier: 'Rising Star I',
    color: '#f59e0b',
    rarity: 'Uncommon',
    rarityColor: '#4DB89A',
    animated: true,
    exclusive: false,
    season: null,
    unlock: 'Reach Rising Star I (100+ XP) by consistently completing daily tasks and posting SDG content.',
    visual: 'An animated shimmer border in silver that pulses with a soft sheen on your profile.',
  },
  {
    name: 'Contributor Frame',
    tier: 'Contributor I',
    color: '#10b981',
    rarity: 'Uncommon',
    rarityColor: '#4DB89A',
    animated: false,
    exclusive: false,
    season: null,
    unlock: 'Reach Contributor I (401+ XP) — a major milestone that proves sustained participation.',
    visual: 'A double border with a gold inner ring that communicates status and dedication at a glance.',
  },
  {
    name: 'Advocate Frame',
    tier: 'Verified Advocate',
    color: '#a855f7',
    rarity: 'Rare',
    rarityColor: '#3B82F6',
    animated: false,
    exclusive: false,
    season: null,
    unlock: 'Obtain your verified status badge and reach the Advocate tier (1,300+ XP).',
    visual: 'A purple glow frame with an SDG-color gradient edge — marking you as a verified community member.',
  },
  {
    name: 'Ambassador Frame (S1)',
    tier: 'Ambassador – Season 1',
    color: '#ec4899',
    rarity: 'Epic',
    rarityColor: '#8B5CF6',
    animated: false,
    exclusive: true,
    season: 'Season 1',
    unlock: 'Reach Ambassador rank during Season 1. This frame cannot be re-earned in future seasons.',
    visual: 'An exclusive seasonal design unique to Season 1 — once the season ends, this frame is permanently locked to those who earned it.',
  },
  {
    name: 'Catalyst Frame',
    tier: 'Catalyst (5,001+ CP)',
    color: '#f97316',
    rarity: 'Legendary',
    rarityColor: '#F59E0B',
    animated: true,
    exclusive: false,
    season: null,
    unlock: 'Reach 5,001+ Contribution Points — only achievable through long-term, high-effort campaign participation.',
    visual: 'An animated particle border in cosmic gold that flows around your avatar with glowing energy.',
  },
  {
    name: 'Campus Champion Frame',
    tier: 'Campus #1 – Season End',
    color: '#eab308',
    rarity: 'Legendary',
    rarityColor: '#F59E0B',
    animated: false,
    exclusive: true,
    season: 'Seasonal',
    unlock: 'Hold the #1 spot on your campus leaderboard at the end of the season.',
    visual: 'A campus color-branded frame with a crown icon — a seasonal trophy you wear on your profile permanently.',
  },
];

/** Append a hex alpha to a 6-char hex color. */
function hex(color, alpha) {
  return color + Math.round(alpha * 255).toString(16).padStart(2, '0');
}

function FrameIconShell({ frame, size = 84 }) {
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: hex(frame.color, 0.1),
      border: `1.5px solid ${hex(frame.color, 0.27)}`,
      display: 'grid',
      placeItems: 'center',
      position: 'relative',
      flexShrink: 0,
      overflow: 'hidden',
      transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
    }}>
      {/* Animated / static ring — uses frame accent color, intentional */}
      <div style={{
        position: 'absolute',
        inset: 0,
        borderRadius: '50%',
        border: `2.5px solid ${frame.color}`,
        animation: frame.animated ? 'spinRing 4s linear infinite' : 'none',
      }} />
      {/* Avatar placeholder — theme-aware via CSS var */}
      <span style={{
        fontSize: size * 0.38 + 'px',
        position: 'relative',
        zIndex: 1,
        color: 'var(--text-on-surface-muted)',
      }}>
        👤
      </span>
    </div>
  );
}

function FrameCard({ frame, isSelected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const active = isSelected || hovered;

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: active
          ? `linear-gradient(160deg, ${hex(frame.color, 0.08)}, ${hex(frame.color, 0.02)})`
          : 'var(--frame-card-bg-idle)',
        border: `1.5px solid ${active ? frame.color : 'var(--frame-card-border-idle)'}`,
        borderRadius: '24px',
        padding: '21px 15px',
        cursor: 'pointer',
        textAlign: 'center',
        transition: 'all 0.28s cubic-bezier(0.34, 1.2, 0.64, 1)',
        boxShadow: active
          ? 'var(--frame-card-shadow-active)'
          : 'var(--frame-card-shadow-idle)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px',
        transform: active ? 'translateY(-4px) scale(1.02)' : 'none',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Gloss strip — uses surface-gloss token */}
      <div style={{
        position: 'absolute',
        top: 0, left: 0, right: 0,
        height: '40%',
        background: 'linear-gradient(180deg, var(--surface-gloss) 0%, transparent 100%)',
        borderRadius: '24px 24px 0 0',
        pointerEvents: 'none',
      }} />

      <div style={{
        position: 'relative',
        zIndex: 1,
        transform: active ? 'scale(1.08) rotate(-2deg)' : 'scale(1)',
        transition: 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
      }}>
        <FrameIconShell frame={frame} size={84} />
      </div>

      {/* Rarity dot — frame.rarityColor is per-frame data, intentional */}
      <div style={{
        width: 9, height: 9, borderRadius: '50%',
        background: frame.rarityColor,
        position: 'relative', zIndex: 1,
      }} />

      {/* Frame name — active: frame accent; idle: on-surface-muted token */}
      <span style={{
        fontFamily: 'var(--font-display)',
        fontSize: '1.05rem',
        fontWeight: 700,
        color: active ? frame.color : 'var(--text-on-surface-muted)',
        letterSpacing: '0.03em',
        textAlign: 'center',
        lineHeight: 1.3,
        transition: 'color 0.2s',
        position: 'relative',
        zIndex: 1,
      }}>
        {frame.name}
      </span>

      {frame.exclusive && (
        <span style={{
          /* Exclusive badge: gold tint — works on all themes */
          background: 'rgba(255,215,0,0.18)',
          border: '1px solid rgba(255,215,0,0.44)',
          borderRadius: '999px',
          padding: '3px 12px',
          fontFamily: 'var(--font-body)',
          fontSize: '0.9rem',
          fontWeight: 700,
          color: '#ca9a00',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          position: 'relative',
          zIndex: 1,
        }}>
          Exclusive
        </span>
      )}
    </button>
  );
}

export default function AvatarFramesComponent() {
  const [selected, setSelected] = useState(AVATAR_FRAMES[0]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '21px' }}>

      {/* Frame grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))',
        gap: '15px',
      }}>
        {AVATAR_FRAMES.map(frame => (
          <FrameCard
            key={frame.name}
            frame={frame}
            isSelected={selected?.name === frame.name}
            onClick={() => setSelected(frame)}
          />
        ))}
      </div>

      {/* Detail panel */}
      {selected && (
        <div
          key={selected.name}
          style={{
            borderRadius: '24px',
            border: `1.5px solid ${hex(selected.color, 0.33)}`,
            background: `linear-gradient(160deg, ${hex(selected.color, 0.07)}, ${hex(selected.color, 0.02)})`,
            padding: '27px',
            boxShadow: 'var(--frame-card-shadow-active)',
            display: 'flex',
            gap: '27px',
            alignItems: 'flex-start',
            animation: 'fadeIn 0.22s ease-out',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Gloss strip */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: '35%',
            background: 'linear-gradient(180deg, var(--surface-gloss) 0%, transparent 100%)',
            borderRadius: '24px 24px 0 0',
            pointerEvents: 'none',
          }} />

          <FrameIconShell frame={selected} size={108} />

          <div style={{ flex: 1, minWidth: 0, position: 'relative', zIndex: 1 }}>

            {/* Name row */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '15px',
              marginBottom: '12px', flexWrap: 'wrap',
            }}>
              {/* Frame name — uses frame accent color (per-frame data, intentional) */}
              <h3 style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '1.575rem',
                fontWeight: 800,
                color: selected.color,
                letterSpacing: '0.03em',
              }}>
                {selected.name}
              </h3>

              {/* Rarity badge — uses frame rarityColor + on-surface token for bg tint */}
              <span style={{
                background: hex(selected.rarityColor, 0.1),
                border: `1px solid ${hex(selected.rarityColor, 0.27)}`,
                borderRadius: '999px',
                padding: '3px 15px',
                fontFamily: 'var(--font-body)',
                fontSize: '0.945rem',
                fontWeight: 700,
                color: selected.rarityColor,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}>
                {selected.rarity}
              </span>

              {/* Season badge */}
              {selected.season && (
                <span style={{
                  background: 'rgba(255,215,0,0.18)',
                  border: '1px solid rgba(255,215,0,0.44)',
                  borderRadius: '999px',
                  padding: '3px 15px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.945rem',
                  fontWeight: 700,
                  color: '#ca9a00',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}>
                  {selected.season}
                </span>
              )}

              {/* Animated badge */}
              {selected.animated && (
                <span style={{
                  background: hex(selected.color, 0.18),
                  border: `1px solid ${hex(selected.color, 0.44)}`,
                  borderRadius: '999px',
                  padding: '3px 15px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.945rem',
                  fontWeight: 700,
                  color: selected.color,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}>
                  Animated
                </span>
              )}
            </div>

            {/* Tier label — blends frame accent into on-surface-secondary token */}
            <div style={{
              fontFamily: 'var(--font-body)',
              fontSize: '1.05rem',
              color: `color-mix(in srgb, ${selected.color} 67%, var(--text-on-surface-secondary))`,
              marginBottom: '15px',
              letterSpacing: '0.04em',
            }}>
              Required: {selected.tier}
            </div>

            {/* Unlock pill */}
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              marginBottom: '15px',
              padding: '12px 18px',
              background: hex(selected.color, 0.05),
              border: `1px solid ${hex(selected.color, 0.2)}`,
              borderRadius: '14px',
            }}>
              <span style={{
                fontSize: '1.125rem',
                flexShrink: 0,
                marginTop: '1px',
                /* Emoji inherits no color — safe to leave as-is */
              }}>🎯</span>
              {/* Unlock text — frame accent color on a tinted bg: readable across all themes */}
              <p style={{
                margin: 0,
                fontFamily: 'var(--font-body)',
                fontSize: '1.17rem',
                fontWeight: 600,
                color: selected.color,
                lineHeight: 1.45,
              }}>
                {selected.unlock}
              </p>
            </div>

            {/* Visual description — on-surface-muted token, adapts light/dark */}
            <p style={{
              margin: 0,
              fontFamily: 'var(--font-body)',
              fontSize: '1.2rem',
              color: 'var(--text-on-surface-muted)',
              lineHeight: 1.6,
            }}>
              {selected.visual}
            </p>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes spinRing {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}