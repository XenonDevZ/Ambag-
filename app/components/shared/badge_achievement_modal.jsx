'use client';

/**
 * badge_achievement_modal.jsx
 * Path: app/components/shared/badge_achievement_modal.jsx
 *
 * Fires whenever a user crosses a sub-rank OR a major tier boundary.
 * All content (badge image, accent colour, description, unlocks, notes) is
 * resolved directly from STATUS_TIERS / SUB_RANKS in status_tiers.js so
 * everything stays in sync automatically as tiers are updated.
 *
 * Props:
 *   achievement  {object|null}  — built by buildAchievement() in page.js
 *   onClose      {function}     — called when the user dismisses the modal
 *
 * Achievement shape expected:
 *   Major tier  → { ...StatusTier, isMajorTier: true }
 *   Sub-rank    → { ...SubRank,    isMajorTier: false, parentTier: StatusTier }
 */

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';

// ─── Confetti particles ───────────────────────────────────────────────────────
function generateParticles(count = 26) {
  const COLOURS = [
    '#f9c74f', '#f8961e', '#ffffff',
    '#90be6d', '#4db89a', '#43aa8b',
    '#a8dadc', '#c77dff',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id:    i,
    left:  `${3 + Math.random() * 94}%`,
    delay: `${Math.random() * 1.1}s`,
    dur:   `${1.7 + Math.random() * 1.6}s`,
    size:  `${4 + Math.random() * 10}px`,
    color: COLOURS[Math.floor(Math.random() * COLOURS.length)],
    drift: `${(Math.random() - 0.5) * 190}px`,
    round: Math.random() > 0.45,
  }));
}

// ─── Colour helpers ───────────────────────────────────────────────────────────
function getAccentColor(achievement) {
  // Major tier → tier's own tierColor
  // Sub-rank   → parent tier's tierColor
  return (
    achievement?.tierColor ??
    achievement?.parentTier?.tierColor ??
    '#4db89a'
  );
}

// ─── Badge image ──────────────────────────────────────────────────────────────
// Major tier → tier.src   (e.g. /assets/badges/catalyst.png)
// Sub-rank   → parentTier.src  (same badge image, smaller sub-rank step)
function BadgeImage({ achievement, accent }) {
  const src = achievement?.src ?? achievement?.parentTier?.src ?? null;
  const alt = achievement?.label ?? 'Badge';

  if (src) {
    return (
      <div style={{ position: 'relative', width: 104, height: 104 }}>
        <Image
          src={src}
          alt={alt}
          fill
          style={{
            objectFit: 'contain',
            filter: `drop-shadow(0 0 22px ${accent}88)`,
          }}
        />
      </div>
    );
  }

  // Emoji fallback (used only if badge asset is missing)
  const EMOJI = {
    spark:       '✨',
    rising_star: '🌟',
    contributor: '💡',
    advocate:    '📣',
    ambassador:  '🏆',
    catalyst:    '💎',
  };
  const tierId  = achievement?.tierId ?? achievement?.id ?? '';
  const emoji   = EMOJI[tierId] ?? '🏅';
  return (
    <span style={{ fontSize: '84px', lineHeight: 1, display: 'block' }}>
      {emoji}
    </span>
  );
}

// ─── Main modal ───────────────────────────────────────────────────────────────
export default function BadgeAchievementModal({ achievement, onClose }) {
  const [visible,   setVisible]   = useState(false);
  const [exiting,   setExiting]   = useState(false);
  const [particles, setParticles] = useState([]);

  useEffect(() => {
    if (!achievement) { setVisible(false); return; }
    setParticles(generateParticles(26));
    const t = setTimeout(() => setVisible(true), 30);
    return () => clearTimeout(t);
  }, [achievement]);

  const handleClose = useCallback(() => {
    setExiting(true);
    setTimeout(() => {
      setExiting(false);
      setVisible(false);
      onClose?.();
    }, 320);
  }, [onClose]);

  useEffect(() => {
    if (!visible) return;
    const h = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [visible, handleClose]);

  if (!achievement) return null;

  // ── Derived display values ─────────────────────────────────────────────────
  const isMajor  = achievement.isMajorTier ?? false;
  const accent   = getAccentColor(achievement);
  const accentBg = `${accent}22`;

  // Rank headline
  const rankLabel = achievement.label ?? 'New Rank';

  // For sub-ranks, show which major tier this belongs to
  const parentTierLabel = !isMajor ? (achievement.parentTier?.label ?? null) : null;
  const parentTierSrc   = !isMajor ? (achievement.parentTier?.src   ?? null) : null;

  // Achievement description
  // Major tier → StatusTier.achievement  (the rich modal copy defined in status_tiers.js)
  // Sub-rank   → SubRank.notes, fall back to parent tier's achievement copy
  const description = isMajor
    ? (achievement.achievement ?? '')
    : (achievement.notes ?? achievement.parentTier?.achievement ?? '');

  // Unlocks list — only meaningful on major tier promotions
  const unlocks = isMajor ? (achievement.unlocks ?? []) : [];

  // CTA label
  const ctaLabel =
    achievement.id === 'catalyst' || achievement.tierId === 'catalyst'
      ? 'Keep Igniting Change'
      : 'Continue to Contribute';

  const isShown = visible && !exiting;

  return (
    <>
      <style>{`
        @keyframes bam_confettiFall {
          0%   { transform: translateY(-14px) rotate(0deg)    translateX(0);           opacity: 1; }
          80%  { opacity: 1; }
          100% { transform: translateY(370px) rotate(740deg)  translateX(var(--drift)); opacity: 0; }
        }
        @keyframes bam_badgePop {
          0%   { transform: scale(0.55);  opacity: 0; }
          65%  { transform: scale(1.14);  opacity: 1; }
          100% { transform: scale(1);     opacity: 1; }
        }
        @keyframes bam_badgePulse {
          0%, 100% { transform: scale(1); }
          50%       { transform: scale(1.06); }
        }
        @keyframes bam_shimmer {
          0%   { background-position: -200% center; }
          100% { background-position:  200% center; }
        }
        @keyframes bam_ringPulse {
          0%, 100% { opacity: 0.4;  transform: scale(1);    }
          50%       { opacity: 0.82; transform: scale(1.08); }
        }
        @keyframes bam_glowCta {
          0%, 100% { box-shadow: 0 4px 20px ${accent}44; }
          50%       { box-shadow: 0 6px 30px ${accent}88; }
        }
        @keyframes bam_subBadgeIn {
          from { opacity: 0; transform: translateY(5px) scale(0.92); }
          to   { opacity: 1; transform: translateY(0)   scale(1); }
        }
      `}</style>

      {/* ── Backdrop ── */}
      <div
        onClick={handleClose}
        aria-modal="true"
        role="dialog"
        aria-label={`Achievement unlocked: ${rankLabel}`}
        style={{
          position:       'fixed',
          inset:          0,
          zIndex:         9999,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          padding:        '1rem',
          background:     `rgba(0,0,0,${isShown ? '0.76' : '0'})`,
          backdropFilter: isShown ? 'blur(8px)' : 'blur(0px)',
          transition:     'background 0.35s ease, backdrop-filter 0.35s ease',
          pointerEvents:  visible ? 'all' : 'none',
        }}
      >

        {/* ── Card ── */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position:      'relative',
            width:         '100%',
            maxWidth:      '424px',
            background:    'var(--card-bg, #15191f)',
            borderRadius:  'var(--radius-lg, 20px)',
            border:        `1.5px solid ${accent}55`,
            boxShadow:     `0 36px 80px rgba(0,0,0,0.7), 0 0 0 1px ${accent}18`,
            overflow:      'hidden',
            display:       'flex',
            flexDirection: 'column',
            alignItems:    'center',
            padding:       '2.6rem 2rem 2rem',
            gap:           0,
            transform:     isShown ? 'scale(1) translateY(0)' : 'scale(0.85) translateY(30px)',
            opacity:       isShown ? 1 : 0,
            transition:    'transform 0.42s cubic-bezier(0.34,1.56,0.64,1), opacity 0.32s ease',
            textAlign:     'center',
          }}
        >

          {/* Top accent stripe */}
          <div style={{
            position:   'absolute',
            top:        0, left: 0, right: 0,
            height:     '3px',
            background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
          }} />

          {/* Confetti */}
          {visible && particles.map(p => (
            <div key={p.id} style={{
              position:      'absolute',
              top:           '-14px',
              left:          p.left,
              width:         p.size,
              height:        p.size,
              borderRadius:  p.round ? '50%' : '3px',
              background:    p.color,
              '--drift':     p.drift,
              animation:     `bam_confettiFall ${p.dur} ${p.delay} ease-in forwards`,
              pointerEvents: 'none',
              zIndex:        1,
            }} />
          ))}

          {/* Glow ring */}
          <div style={{
            position:      'absolute',
            top:           '1.5rem',
            left:          '50%',
            transform:     'translateX(-50%)',
            width:         '170px',
            height:        '170px',
            borderRadius:  '50%',
            background:    `radial-gradient(circle, ${accentBg} 0%, transparent 68%)`,
            animation:     'bam_ringPulse 2.6s ease-in-out infinite',
            zIndex:        0,
            pointerEvents: 'none',
          }} />

          {/* Badge icon */}
          <div style={{
            position:     'relative',
            zIndex:       2,
            marginBottom: '1.1rem',
            animation:    'bam_badgePop 0.55s cubic-bezier(0.34,1.56,0.64,1) both, bam_badgePulse 3s 0.6s ease-in-out infinite',
          }}>
            <BadgeImage achievement={achievement} accent={accent} />
          </div>

          {/* "Congratulations!" eyebrow */}
          <p style={{
            fontFamily:    'var(--font-body, sans-serif)',
            fontSize:      '0.62rem',
            fontWeight:    800,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color:         accent,
            margin:        '0 0 0.28rem',
            position:      'relative',
            zIndex:        2,
          }}>
            Congratulations!
          </p>

          {/* Rank name — shimmer for major tier, solid for sub-rank */}
          {isMajor ? (
            <h2 style={{
              fontFamily:           'var(--font-display, serif)',
              fontSize:             '1.7rem',
              fontWeight:           800,
              margin:               '0 0 0.2rem',
              lineHeight:           1.1,
              letterSpacing:        '-0.01em',
              background:           `linear-gradient(90deg, ${accent}, #fff, ${accent})`,
              backgroundSize:       '200% auto',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor:  'transparent',
              backgroundClip:       'text',
              animation:            'bam_shimmer 2.8s linear infinite',
              position:             'relative',
              zIndex:               2,
            }}>
              {rankLabel}
            </h2>
          ) : (
            <h2 style={{
              fontFamily:    'var(--font-display, serif)',
              fontSize:      '1.4rem',
              fontWeight:    800,
              margin:        '0 0 0.2rem',
              lineHeight:    1.2,
              letterSpacing: '-0.01em',
              color:         'var(--text-primary, #f0f0f0)',
              position:      'relative',
              zIndex:        2,
            }}>
              {rankLabel}
            </h2>
          )}

          {/* Sub-rank: parent tier badge pill */}
          {!isMajor && parentTierLabel && (
            <div style={{
              display:       'inline-flex',
              alignItems:    'center',
              gap:           '0.3rem',
              background:    accentBg,
              border:        `1px solid ${accent}50`,
              borderRadius:  '999px',
              padding:       '0.18rem 0.7rem 0.18rem 0.45rem',
              marginBottom:  '0.5rem',
              animation:     'bam_subBadgeIn 0.3s 0.18s ease both',
              position:      'relative',
              zIndex:        2,
            }}>
              {parentTierSrc && (
                <div style={{ width: 15, height: 15, position: 'relative', flexShrink: 0 }}>
                  <Image
                    src={parentTierSrc}
                    alt={parentTierLabel}
                    fill
                    style={{ objectFit: 'contain' }}
                  />
                </div>
              )}
              <span style={{
                fontFamily:    'var(--font-body, sans-serif)',
                fontSize:      '0.65rem',
                fontWeight:    700,
                color:         accent,
                letterSpacing: '0.04em',
              }}>
                {parentTierLabel} Tier
              </span>
            </div>
          )}

          {/* Divider */}
          <div style={{
            width:        '52px',
            height:       '2px',
            background:   `linear-gradient(90deg, transparent, ${accent}, transparent)`,
            borderRadius: '2px',
            margin:       '0.5rem 0 0.75rem',
            position:     'relative',
            zIndex:       2,
          }} />

          {/* Achievement description */}
          <p style={{
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize:   '0.875rem',
            color:      'var(--text-secondary, rgba(240,240,240,0.72))',
            lineHeight: 1.7,
            margin:     '0 0 0.85rem',
            position:   'relative',
            zIndex:     2,
            maxWidth:   '346px',
          }}>
            {description}
          </p>

          {/* Major tier: unlocks panel */}
          {isMajor && unlocks.length > 0 && (
            <div style={{
              width:         '100%',
              background:    accentBg,
              border:        `1px solid ${accent}35`,
              borderRadius:  'var(--radius-md, 10px)',
              padding:       '0.7rem 1rem',
              marginBottom:  '0.85rem',
              position:      'relative',
              zIndex:        2,
              textAlign:     'left',
            }}>
              <p style={{
                fontFamily:    'var(--font-body, sans-serif)',
                fontSize:      '0.58rem',
                fontWeight:    800,
                color:         accent,
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                margin:        '0 0 0.4rem',
              }}>
                🎁 Newly Unlocked
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
                {unlocks.map((item, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
                    <div style={{
                      width:        5,
                      height:       5,
                      borderRadius: '50%',
                      background:   accent,
                      flexShrink:   0,
                    }} />
                    <span style={{
                      fontFamily: 'var(--font-body, sans-serif)',
                      fontSize:   '0.77rem',
                      color:      'var(--text-primary, #f0f0f0)',
                      fontWeight: 500,
                    }}>
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-rank: notes banner */}
          {!isMajor && achievement.notes && (
            <div style={{
              width:         '100%',
              background:    accentBg,
              border:        `1px solid ${accent}35`,
              borderRadius:  'var(--radius-md, 10px)',
              padding:       '0.55rem 0.9rem',
              marginBottom:  '0.85rem',
              position:      'relative',
              zIndex:        2,
              textAlign:     'left',
              display:       'flex',
              alignItems:    'flex-start',
              gap:           '0.5rem',
            }}>
              <span style={{ fontSize: '0.88rem', flexShrink: 0, lineHeight: 1.4 }}>🔓</span>
              <span style={{
                fontFamily: 'var(--font-body, sans-serif)',
                fontSize:   '0.73rem',
                color:      'var(--text-primary, #f0f0f0)',
                lineHeight: 1.6,
              }}>
                {achievement.notes}
              </span>
            </div>
          )}

          {/* Encouragement tagline */}
          <p style={{
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize:   '0.71rem',
            color:      'var(--text-muted, rgba(240,240,240,0.38))',
            margin:     '0 0 1.15rem',
            lineHeight: 1.55,
            fontStyle:  'italic',
            position:   'relative',
            zIndex:     2,
          }}>
            Continue to share, shape, and contribute to unlock more badges!
          </p>

          {/* CTA button */}
          <button
            onClick={handleClose}
            style={{
              position:      'relative',
              zIndex:        2,
              padding:       '0.8rem 2rem',
              background:    `linear-gradient(135deg, ${accent} 0%, ${accent}bb 100%)`,
              border:        'none',
              borderRadius:  'var(--radius-md, 12px)',
              color:         '#ffffff',
              fontFamily:    'var(--font-body, sans-serif)',
              fontSize:      '0.9rem',
              fontWeight:    700,
              letterSpacing: '0.03em',
              cursor:        'pointer',
              width:         '100%',
              animation:     'bam_glowCta 2.5s ease-in-out infinite',
              transition:    'transform 0.15s ease, filter 0.15s ease',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform  = 'translateY(-2px)';
              e.currentTarget.style.filter     = 'brightness(1.12)';
              e.currentTarget.style.animation  = 'none';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform  = 'translateY(0)';
              e.currentTarget.style.filter     = 'brightness(1)';
              e.currentTarget.style.animation  = 'bam_glowCta 2.5s ease-in-out infinite';
            }}
          >
            {ctaLabel}
          </button>

        </div>
      </div>
    </>
  );
}