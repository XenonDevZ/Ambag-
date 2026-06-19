'use client';

/**
 * streak_details_modal.jsx
 * Path: app/components/profile_page_components/streak_details_modal.jsx
 *
 * Props:
 *   streaks        {number}
 *   streakStage    {StreakStage}
 *   isActiveToday  {boolean}
 *   onClose        {() => void}
 */

import { useState, useEffect, useRef } from 'react';
import { createPortal }                from 'react-dom';
import Image                           from 'next/image';
import { STREAK_STAGES }               from '@/app/utils/streak_tracker';
import { getActiveTheme }              from '@/app/utils/themes';

// ─── Quotes ───────────────────────────────────────────────────────────────────
const QUOTES = [
  "Every post you share plants a seed for a better world.",
  "Consistency is the bridge between who you are and who you want to be.",
  "Small daily actions, compounded over time, move mountains.",
  "The SDGs aren't someone else's job — they start with you, today.",
  "Show up. Contribute. Inspire. Repeat.",
  "Your streak is proof that change is built one day at a time.",
  "A single voice can spark a movement. Keep yours alive.",
  "Sustainability is a daily practice, not a distant goal.",
  "Don't break the chain. Your community is watching and being inspired.",
  "Every SDG contribution is a vote for the future you want to live in.",
  "Habits of good shape the world more than grand gestures ever will.",
  "You are part of something bigger. Keep showing up.",
  "Your daily commitment ripples further than you can see.",
  "Be the consistent contributor the planet is waiting for.",
  "What you post today might be the push someone else needed.",
  "Discipline is choosing the world's future over today's comfort.",
  "Each day you contribute, you invest in a legacy worth leaving.",
  "Momentum is fragile. Protect your streak, protect your impact.",
  "The SDGs need champions who show up even on their hardest days.",
  "Greatness is just consistency, dressed up over time.",
  "Keep going. The version of you that never quit is worth becoming.",
  "Contribution is contagious. Your streak inspires others to start theirs.",
  "You don't have to be loud. You just have to be consistent.",
  "A streak isn't about perfection — it's about intention, renewed daily.",
  "Do something today that your future self — and your planet — will thank you for.",
  "Your fire doesn't have to be big. It just has to keep burning.",
  "Real impact isn't viral — it's daily.",
  "Show the world what dedication to a better future looks like.",
  "Don't wait for the right moment. Your streak started with an ordinary day.",
  "Your voice matters more on the days you least feel like using it.",
  "Every streak milestone is a reminder: you are someone who follows through.",
  "Be the reason someone else believes consistent action is possible.",
  "A 365-day streak is just 365 individual decisions to care.",
  "Every day you contribute, you prove that the SDGs are achievable.",
  "Your streak is your signature on the story of a better world.",
];

function getCurrentQuote() {
  const now    = new Date();
  const period = Math.floor(now.getUTCHours() / 12);
  const seed   = now.getUTCDate() * 31 + now.getUTCMonth() * 12 + period;
  return QUOTES[seed % QUOTES.length];
}

// ─── Per-theme skin ───────────────────────────────────────────────────────────
function getModalSkin(theme) {
  switch (theme) {
    case 'meadow':
      return {
        shellBorder:     '1px solid #5ec9ab',
        shellShadow:     '0 0 0 1px rgba(94,201,171,0.15), 0 8px 32px rgba(0,0,0,0.55)',
        divider:         '1px solid rgba(94,201,171,0.22)',
        progressTrack:   'rgba(94,201,171,0.15)',
        progressBorder:  '1px solid rgba(94,201,171,0.35)',
        progressFill:    'linear-gradient(90deg, #44b393, #5ec9ab)',
        tileBg:          'rgba(94,201,171,0.07)',
        tileBorder:      '1.5px solid rgba(94,201,171,0.25)',
        tileCompletedBg: 'rgba(94,201,171,0.12)',
        footerBg:        '#1e2e26',
        footerBorder:    '1px solid rgba(94,201,171,0.25)',
        sectionLabel:    '#5ec9ab',
        closeBorder:     '1px solid rgba(94,201,171,0.30)',
        closeHoverBg:    'rgba(94,201,171,0.15)',
      };
    case 'arcade':
      return {
        shellBorder:     '1px solid #00e5c8',
        shellShadow:     '0 0 0 1px rgba(0,229,200,0.12), 0 8px 32px rgba(94,23,235,0.4)',
        divider:         '1px solid rgba(0,229,200,0.20)',
        progressTrack:   'rgba(0,229,200,0.10)',
        progressBorder:  '1px solid rgba(0,229,200,0.30)',
        progressFill:    'linear-gradient(90deg, #00b8a0, #00e5c8)',
        tileBg:          'rgba(0,229,200,0.05)',
        tileBorder:      '1.5px solid rgba(0,229,200,0.22)',
        tileCompletedBg: 'rgba(0,229,200,0.10)',
        footerBg:        '#0d0930',
        footerBorder:    '1px solid rgba(0,229,200,0.20)',
        sectionLabel:    '#00e5c8',
        closeBorder:     '1px solid rgba(0,229,200,0.22)',
        closeHoverBg:    'rgba(0,229,200,0.10)',
      };
    case 'nationalu':
      return {
        shellBorder:     '1px solid #c5cae9',
        shellShadow:     '0 2px 10px rgba(26,35,126,0.10)',
        divider:         '1px solid #e8eaf6',
        progressTrack:   '#edf0fa',
        progressBorder:  '1px solid #c5cae9',
        progressFill:    'linear-gradient(90deg, #3949ab, #1a237e)',
        tileBg:          '#edf0fa',
        tileBorder:      '1.5px solid #c5cae9',
        tileCompletedBg: '#e8eaf6',
        footerBg:        '#edf0fa',
        footerBorder:    '1px solid #e8eaf6',
        sectionLabel:    '#5c6bc0',
        closeBorder:     '1px solid #c5cae9',
        closeHoverBg:    '#e8eaf6',
      };
    default: // forest
      return {
        shellBorder:     '1px solid #c8e4c4',
        shellShadow:     '0 2px 10px rgba(31,92,26,0.07)',
        divider:         '1px solid #e4f0e2',
        progressTrack:   '#eef6ec',
        progressBorder:  '1px solid #c8e4c4',
        progressFill:    'linear-gradient(90deg, #2d7a25, #1f5c1a)',
        tileBg:          '#f4f8f3',
        tileBorder:      '1.5px solid #c8e4c4',
        tileCompletedBg: '#eef6ec',
        footerBg:        '#eef6ec',
        footerBorder:    '1px solid #e4f0e2',
        sectionLabel:    '#6a9e6a',
        closeBorder:     '1px solid #c8e4c4',
        closeHoverBg:    '#e4f0e2',
      };
  }
}

// ─── Breakpoint hook ──────────────────────────────────────────────────────────
function useIsMobile(breakpoint = 560) {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    setIsMobile(mq.matches);
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [breakpoint]);
  return isMobile;
}

// ─── Stage tile ───────────────────────────────────────────────────────────────
function StageTile({ stageObj, status, skin, compact }) {
  const isCurrent   = status === 'current';
  const isCompleted = status === 'completed';
  const isUpcoming  = status === 'upcoming';
  const accent      = stageObj.accentColor;

  return (
    <div style={{
      position:      'relative',
      display:       'flex',
      flexDirection: 'column',
      alignItems:    'center',
      gap:           compact ? '0.3rem' : '0.5rem',
      padding:       compact ? '0.65rem 0.35rem 0.6rem' : '0.9rem 0.5rem 0.8rem',
      borderRadius:  '14px',
      background:    isCurrent
        ? `linear-gradient(155deg, ${accent}26, ${accent}0e)`
        : isCompleted
        ? skin.tileCompletedBg
        : skin.tileBg,
      border:    isCurrent
        ? `1.5px solid ${accent}`
        : isCompleted
        ? `1.5px solid ${accent}55`
        : skin.tileBorder,
      boxShadow: isCurrent ? `0 0 20px ${accent}2e` : 'none',
      opacity:   isUpcoming ? 0.82 : 1,
    }}>

      {/* Completed checkmark badge */}
      {isCompleted && (
        <div style={{
          position:     'absolute',
          top:          6,
          right:        6,
          width:        16,
          height:       16,
          borderRadius: '50%',
          background:   accent,
          display:      'grid',
          placeItems:   'center',
          border:       '2px solid var(--card-bg)',
        }}>
          <svg width="7" height="7" viewBox="0 0 24 24" fill="none"
            stroke="var(--text-inverse)" strokeWidth="3.5"
            strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>
      )}

      {/* Live pulse dot — current stage only */}
      {isCurrent && (
        <div style={{
          position:     'absolute',
          top:          8,
          right:        8,
          width:        7,
          height:       7,
          borderRadius: '50%',
          background:   accent,
          boxShadow:    `0 0 7px ${accent}`,
          animation:    'sdDotPulse 1.8s ease-in-out infinite',
        }} />
      )}

      {/* Stage image */}
      <div style={{
        width:  compact ? 38 : 52,
        height: compact ? 38 : 52,
        filter: isCurrent ? `drop-shadow(0 0 10px ${accent}aa)` : 'none',
        flexShrink: 0,
      }}>
        <Image
          src={stageObj.src}
          alt={`Stage ${stageObj.stage}`}
          width={compact ? 38 : 52}
          height={compact ? 38 : 52}
          style={{ objectFit: 'contain' }}
        />
      </div>

      {/* Day threshold pill */}
      <span style={{
        fontFamily:    'var(--font-body)',
        fontSize:      compact ? '0.52rem' : '0.58rem',
        fontWeight:    800,
        color:         isCurrent ? accent : `${accent}99`,
        background:    `${accent}16`,
        border:        `1px solid ${accent}30`,
        borderRadius:  '999px',
        padding:       '0.06rem 0.4rem',
        letterSpacing: '0.03em',
        whiteSpace:    'nowrap',
      }}>
        {stageObj.minDays === 0 ? 'Day 1' : `${stageObj.minDays}+ days`}
      </span>

      {/* Description — hidden on compact to save space */}
      {!compact && (
        <p style={{
          fontFamily:          'var(--font-body)',
          fontSize:            '0.6rem',
          color:               isCurrent ? 'var(--text-primary)' : 'var(--text-muted)',
          margin:              0,
          textAlign:           'center',
          lineHeight:          1.4,
          padding:             '0 0.1rem',
          fontWeight:          isCurrent ? 600 : 400,
          overflow:            'hidden',
          display:             '-webkit-box',
          WebkitLineClamp:     2,
          WebkitBoxOrient:     'vertical',
        }}>
          {stageObj.description}
        </p>
      )}
    </div>
  );
}

// ─── Main Modal ───────────────────────────────────────────────────────────────
export default function StreakDetailsModal({
  streaks       = 0,
  streakStage,
  isActiveToday = false,
  onClose,
}) {
  const overlayRef = useRef(null);
  const [closing, setClosing] = useState(false);
  const isMobile = useIsMobile(560);
  const quote = getCurrentQuote();

  const skin = getModalSkin(getActiveTheme());

  const currentStageNum = streakStage?.stage       ?? 1;
  const heroAccent      = streakStage?.accentColor  ?? '#f97316';
  const maxDays         = streakStage?.maxDays      ?? (streakStage?.minDays ?? 0) + 30;
  const minDays         = streakStage?.minDays      ?? 0;
  const progress        = Math.min(100, Math.max(0,
    ((streaks - minDays) / Math.max(1, maxDays - minDays)) * 100,
  ));
  const daysLeft = Math.max(0, maxDays - streaks + 1);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => onClose?.(), 230);
  };

  // ── Shared hero image size ──
  const heroSize = isMobile ? 76 : 100;

  return createPortal(
    <>
      {/* Overlay */}
      <div
        ref={overlayRef}
        onClick={(e) => { if (e.target === overlayRef.current) handleClose(); }}
        style={{
          position:             'fixed',
          inset:                0,
          zIndex:               10000,
          background:           'rgba(0,0,0,0.72)',
          backdropFilter:       'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          display:              'flex',
          alignItems:           isMobile ? 'flex-end' : 'center',
          justifyContent:       'center',
          padding:              isMobile ? '0' : '1.25rem',
          animation:            closing ? 'sdFadeOut 0.22s ease forwards' : 'sdFadeIn 0.2s ease forwards',
        }}
      >
        {/* Modal shell */}
        <div style={{
          position:      'relative',
          width:         '100%',
          maxWidth:      isMobile ? '100%' : 640,
          maxHeight:     isMobile ? '92vh' : '88vh',
          background:    'var(--card-bg)',
          borderRadius:  isMobile ? '22px 22px 0 0' : '22px',
          border:        skin.shellBorder,
          boxShadow:     skin.shellShadow,
          display:       'flex',
          flexDirection: 'column',
          overflow:      'hidden',
          animation:     closing
            ? (isMobile ? 'sdSlideDownOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'sdSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards')
            : (isMobile ? 'sdSlideUpIn 0.3s cubic-bezier(0.34,1.1,0.64,1) forwards' : 'sdSlideIn 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards'),
        }}>

          {/* Top accent bar — also acts as drag handle on mobile */}
          <div style={{
            height:         isMobile ? 4 : 3,
            flexShrink:     0,
            background:     isMobile
              ? `radial-gradient(ellipse at 50% 100%, ${heroAccent}99 0%, transparent 70%)`
              : `linear-gradient(90deg, transparent, ${heroAccent}, ${heroAccent}66, transparent)`,
            position:       'relative',
          }}>
            {/* Pill handle for mobile bottom sheet */}
            {isMobile && (
              <div style={{
                position:     'absolute',
                top:          '8px',
                left:         '50%',
                transform:    'translateX(-50%)',
                width:        36,
                height:       4,
                borderRadius: '999px',
                background:   'var(--border)',
                opacity:      0.6,
              }} />
            )}
          </div>

          {/* Close button */}
          <button
            onClick={handleClose}
            aria-label="Close"
            style={{
              position:     'absolute',
              top:          isMobile ? '1rem' : '0.85rem',
              right:        '0.85rem',
              zIndex:       20,
              width:        32,
              height:       32,
              borderRadius: '50%',
              background:   'var(--surface-alt)',
              border:       skin.closeBorder,
              display:      'grid',
              placeItems:   'center',
              cursor:       'pointer',
              color:        'var(--text-muted)',
              transition:   'background 0.15s, color 0.15s',
              WebkitTapHighlightColor: 'transparent',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = skin.closeHoverBg;
              e.currentTarget.style.color      = 'var(--text-primary)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'var(--surface-alt)';
              e.currentTarget.style.color      = 'var(--text-muted)';
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6"  x2="6"  y2="18"/>
              <line x1="6"  y1="6"  x2="18" y2="18"/>
            </svg>
          </button>

          {/* ══ BODY ══ */}
          {isMobile ? (
            /* ─── MOBILE: single scrollable column ─── */
            <div style={{
              flex:           1,
              overflowY:      'auto',
              scrollbarWidth: 'none',
              WebkitOverflowScrolling: 'touch',
              display:        'flex',
              flexDirection:  'column',
              gap:            '1rem',
              padding:        '1.25rem 1rem 0.5rem',
            }}>

              {/* Hero row: image + stats side-by-side */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>

                {/* Stage image + pulse rings */}
                <div style={{ position: 'relative', width: heroSize, height: heroSize, flexShrink: 0 }}>
                  <div style={{
                    position:     'absolute',
                    inset:        0,
                    borderRadius: '50%',
                    border:       `2px solid ${heroAccent}55`,
                    animation:    'sdRingPulse 2.2s ease-out infinite',
                  }} />
                  <div style={{
                    position:     'absolute',
                    inset:        -8,
                    borderRadius: '50%',
                    border:       `1.5px solid ${heroAccent}2a`,
                    animation:    'sdRingPulse 2.2s ease-out 0.55s infinite',
                  }} />
                  <div style={{
                    width:          '100%',
                    height:         '100%',
                    display:        'flex',
                    alignItems:     'center',
                    justifyContent: 'center',
                    filter:         `drop-shadow(0 0 16px ${heroAccent}cc)`,
                    position:       'relative',
                    zIndex:         1,
                  }}>
                    <Image
                      src={streakStage?.src ?? '/assets/streaks/stage_one.png'}
                      alt="Current streak stage"
                      width={heroSize}
                      height={heroSize}
                      style={{ objectFit: 'contain' }}
                    />
                  </div>
                </div>

                {/* Day count + status pills */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontFamily:    'var(--font-display)',
                    fontWeight:    900,
                    fontSize:      '2.8rem',
                    color:         heroAccent,
                    lineHeight:    1,
                    letterSpacing: '-0.03em',
                  }}>
                    {streaks}
                  </div>
                  <div style={{
                    fontFamily:    'var(--font-body)',
                    fontWeight:    700,
                    fontSize:      '0.7rem',
                    color:         'var(--text-muted)',
                    marginTop:     '0.2rem',
                    marginBottom:  '0.5rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                  }}>
                    Day Streak
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <span style={{
                      fontFamily:    'var(--font-body)',
                      fontSize:      '0.58rem',
                      fontWeight:    700,
                      color:         heroAccent,
                      background:    `${heroAccent}1e`,
                      border:        `1px solid ${heroAccent}44`,
                      borderRadius:  '999px',
                      padding:       '0.12rem 0.55rem',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}>
                      Stage {currentStageNum}
                    </span>
                    <span style={{
                      display:      'inline-flex',
                      alignItems:   'center',
                      gap:          '0.28rem',
                      fontFamily:   'var(--font-body)',
                      fontSize:     '0.58rem',
                      fontWeight:   700,
                      color:        isActiveToday ? '#16a34a' : '#b45309',
                      background:   isActiveToday ? 'rgba(22,163,74,0.1)'  : 'rgba(180,83,9,0.1)',
                      border:       `1px solid ${isActiveToday ? 'rgba(22,163,74,0.35)' : 'rgba(180,83,9,0.35)'}`,
                      borderRadius: '999px',
                      padding:      '0.12rem 0.55rem',
                    }}>
                      <span style={{
                        width:        5,
                        height:       5,
                        borderRadius: '50%',
                        background:   isActiveToday ? '#16a34a' : '#b45309',
                        display:      'inline-block',
                        flexShrink:   0,
                      }} />
                      {isActiveToday ? 'Active today' : 'Not yet active'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stage description */}
              {streakStage?.description && (
                <p style={{
                  fontFamily: 'var(--font-body)',
                  fontSize:   '0.78rem',
                  color:      'var(--text-secondary)',
                  margin:     0,
                  lineHeight: 1.6,
                }}>
                  {streakStage.description}
                </p>
              )}

              {/* Stage progress bar */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{
                    fontFamily:    'var(--font-body)',
                    fontSize:      '0.6rem',
                    fontWeight:    700,
                    color:         heroAccent,
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                  }}>
                    Stage Progress
                  </span>
                  <span style={{
                    fontFamily: 'var(--font-body)',
                    fontSize:   '0.6rem',
                    color:      'var(--text-muted)',
                    fontWeight: 600,
                  }}>
                    {streaks}d / {maxDays}d
                  </span>
                </div>
                <div style={{
                  height:       9,
                  borderRadius: '999px',
                  background:   skin.progressTrack,
                  border:       skin.progressBorder,
                  overflow:     'hidden',
                }}>
                  <div style={{
                    height:       '100%',
                    width:        `${progress}%`,
                    borderRadius: '999px',
                    background:   skin.progressFill,
                    transition:   'width 1s cubic-bezier(.4,0,.2,1)',
                    position:     'relative',
                    overflow:     'hidden',
                  }}>
                    <div style={{
                      position:   'absolute',
                      inset:      0,
                      background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)',
                      animation:  'sdShimmer 2.2s ease-in-out infinite',
                    }} />
                  </div>
                </div>
                <div style={{
                  display:        'flex',
                  justifyContent: 'space-between',
                  fontFamily:     'var(--font-body)',
                  fontSize:       '0.6rem',
                  color:          'var(--text-muted)',
                }}>
                  <span>{streaks} day{streaks !== 1 ? 's' : ''} in</span>
                  {daysLeft > 0
                    ? <span style={{ color: heroAccent, fontWeight: 700 }}>{daysLeft}d to next stage</span>
                    : <span style={{ color: '#16a34a', fontWeight: 700 }}>Stage complete!</span>
                  }
                </div>
              </div>

              {/* Amber nudge */}
              {!isActiveToday && (
                <div style={{
                  background:   'rgba(180,83,9,0.07)',
                  border:       '1px solid rgba(180,83,9,0.22)',
                  borderRadius: '12px',
                  padding:      '0.75rem 0.85rem',
                  display:      'flex',
                  gap:          '0.55rem',
                  alignItems:   'flex-start',
                }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#b45309"
                    style={{ flexShrink: 0, marginTop: 2 }}>
                    <path d="M12 2C9 6 7 9 7 12a5 5 0 0 0 10 0c0-3-2-6-5-10z" opacity=".9"/>
                    <circle cx="12" cy="14.5" r="1.2" fill="var(--text-inverse)"/>
                  </svg>
                  <div>
                    <p style={{
                      fontFamily: 'var(--font-body)',
                      fontSize:   '0.7rem',
                      fontWeight: 700,
                      color:      '#92400e',
                      margin:     '0 0 0.18rem',
                      lineHeight: 1.3,
                    }}>
                      Share today to unlock what's next
                    </p>
                    <p style={{
                      fontFamily: 'var(--font-body)',
                      fontSize:   '0.65rem',
                      color:      '#a16207',
                      margin:     0,
                      lineHeight: 1.5,
                    }}>
                      Post, complete a task, or join a story to keep your streak alive and get closer to the stages ahead.
                    </p>
                  </div>
                </div>
              )}

              {/* Divider + All Stages label */}
              <div style={{
                display:    'flex',
                alignItems: 'center',
                gap:        '0.5rem',
                marginTop:  '0.25rem',
              }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                <span style={{
                  fontFamily:    'var(--font-body)',
                  fontSize:      '0.6rem',
                  fontWeight:    700,
                  color:         skin.sectionLabel,
                  letterSpacing: '0.09em',
                  textTransform: 'uppercase',
                  whiteSpace:    'nowrap',
                }}>
                  All Stages
                </span>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>

              {/* Stage grid — 3-col compact on mobile */}
              <div style={{
                display:             'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap:                 '0.45rem',
                paddingBottom:       '0.5rem',
              }}>
                {STREAK_STAGES.map((s) => {
                  const status =
                    s.stage < currentStageNum   ? 'completed' :
                    s.stage === currentStageNum ? 'current'   :
                                                  'upcoming';
                  return <StageTile key={s.stage} stageObj={s} status={status} skin={skin} compact />;
                })}
              </div>
            </div>

          ) : (
            /* ─── DESKTOP: two-column side-by-side ─── */
            <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>

              {/* LEFT: hero + progress */}
              <div style={{
                width:          '46%',
                flexShrink:     0,
                display:        'flex',
                flexDirection:  'column',
                alignItems:     'center',
                padding:        '1.75rem 1.3rem 1.4rem',
                borderRight:    skin.divider,
                gap:            '1.2rem',
                overflowY:      'auto',
                scrollbarWidth: 'none',
              }}>

                {/* Stage image + pulse rings */}
                <div style={{ position: 'relative', width: 120, height: 120, flexShrink: 0 }}>
                  <div style={{
                    position:     'absolute',
                    inset:        0,
                    borderRadius: '50%',
                    border:       `2px solid ${heroAccent}55`,
                    animation:    'sdRingPulse 2.2s ease-out infinite',
                  }} />
                  <div style={{
                    position:     'absolute',
                    inset:        -10,
                    borderRadius: '50%',
                    border:       `1.5px solid ${heroAccent}2a`,
                    animation:    'sdRingPulse 2.2s ease-out 0.55s infinite',
                  }} />
                  <div style={{
                    width:          '100%',
                    height:         '100%',
                    display:        'flex',
                    alignItems:     'center',
                    justifyContent: 'center',
                    filter:         `drop-shadow(0 0 22px ${heroAccent}cc)`,
                    position:       'relative',
                    zIndex:         1,
                  }}>
                    <Image
                      src={streakStage?.src ?? '/assets/streaks/stage_one.png'}
                      alt="Current streak stage"
                      width={heroSize}
                      height={heroSize}
                      style={{ objectFit: 'contain' }}
                    />
                  </div>
                </div>

                {/* Day count */}
                <div style={{ textAlign: 'center' }}>
                  <div style={{
                    fontFamily:    'var(--font-display)',
                    fontWeight:    900,
                    fontSize:      '3.8rem',
                    color:         heroAccent,
                    lineHeight:    1,
                    letterSpacing: '-0.03em',
                  }}>
                    {streaks}
                  </div>
                  <div style={{
                    fontFamily:    'var(--font-body)',
                    fontWeight:    700,
                    fontSize:      '0.75rem',
                    color:         'var(--text-muted)',
                    marginTop:     '0.3rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                  }}>
                    Day Streak
                  </div>
                </div>

                {/* Status pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', justifyContent: 'center' }}>
                  <span style={{
                    fontFamily:    'var(--font-body)',
                    fontSize:      '0.58rem',
                    fontWeight:    700,
                    color:         heroAccent,
                    background:    `${heroAccent}1e`,
                    border:        `1px solid ${heroAccent}44`,
                    borderRadius:  '999px',
                    padding:       '0.12rem 0.55rem',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}>
                    Stage {currentStageNum}
                  </span>
                  <span style={{
                    display:      'inline-flex',
                    alignItems:   'center',
                    gap:          '0.28rem',
                    fontFamily:   'var(--font-body)',
                    fontSize:     '0.58rem',
                    fontWeight:   700,
                    color:        isActiveToday ? '#16a34a' : '#b45309',
                    background:   isActiveToday ? 'rgba(22,163,74,0.1)'  : 'rgba(180,83,9,0.1)',
                    border:       `1px solid ${isActiveToday ? 'rgba(22,163,74,0.35)' : 'rgba(180,83,9,0.35)'}`,
                    borderRadius: '999px',
                    padding:      '0.12rem 0.55rem',
                  }}>
                    <span style={{
                      width:        5,
                      height:       5,
                      borderRadius: '50%',
                      background:   isActiveToday ? '#16a34a' : '#b45309',
                      display:      'inline-block',
                      flexShrink:   0,
                    }} />
                    {isActiveToday ? 'Active today' : 'Not yet active'}
                  </span>
                </div>

                {/* Current stage description */}
                {streakStage?.description && (
                  <p style={{
                    fontFamily: 'var(--font-body)',
                    fontSize:   '0.75rem',
                    color:      'var(--text-secondary)',
                    margin:     0,
                    lineHeight: 1.6,
                    textAlign:  'center',
                  }}>
                    {streakStage.description}
                  </p>
                )}

                {/* Stage progress bar */}
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{
                      fontFamily:    'var(--font-body)',
                      fontSize:      '0.6rem',
                      fontWeight:    700,
                      color:         heroAccent,
                      textTransform: 'uppercase',
                      letterSpacing: '0.07em',
                    }}>
                      Stage Progress
                    </span>
                    <span style={{
                      fontFamily: 'var(--font-body)',
                      fontSize:   '0.6rem',
                      color:      'var(--text-muted)',
                      fontWeight: 600,
                    }}>
                      {streaks}d / {maxDays}d
                    </span>
                  </div>
                  <div style={{
                    height:       9,
                    borderRadius: '999px',
                    background:   skin.progressTrack,
                    border:       skin.progressBorder,
                    overflow:     'hidden',
                  }}>
                    <div style={{
                      height:       '100%',
                      width:        `${progress}%`,
                      borderRadius: '999px',
                      background:   skin.progressFill,
                      transition:   'width 1s cubic-bezier(.4,0,.2,1)',
                      position:     'relative',
                      overflow:     'hidden',
                    }}>
                      <div style={{
                        position:   'absolute',
                        inset:      0,
                        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)',
                        animation:  'sdShimmer 2.2s ease-in-out infinite',
                      }} />
                    </div>
                  </div>
                  <div style={{
                    display:        'flex',
                    justifyContent: 'space-between',
                    fontFamily:     'var(--font-body)',
                    fontSize:       '0.6rem',
                    color:          'var(--text-muted)',
                  }}>
                    <span>{streaks} day{streaks !== 1 ? 's' : ''} in</span>
                    {daysLeft > 0
                      ? <span style={{ color: heroAccent, fontWeight: 700 }}>{daysLeft}d to next stage</span>
                      : <span style={{ color: '#16a34a', fontWeight: 700 }}>Stage complete!</span>
                    }
                  </div>
                </div>

                {/* Amber nudge */}
                {!isActiveToday && (
                  <div style={{
                    width:        '100%',
                    background:   'rgba(180,83,9,0.07)',
                    border:       '1px solid rgba(180,83,9,0.22)',
                    borderRadius: '12px',
                    padding:      '0.8rem 0.9rem',
                    display:      'flex',
                    gap:          '0.55rem',
                    alignItems:   'flex-start',
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="#b45309"
                      style={{ flexShrink: 0, marginTop: 2 }}>
                      <path d="M12 2C9 6 7 9 7 12a5 5 0 0 0 10 0c0-3-2-6-5-10z" opacity=".9"/>
                      <circle cx="12" cy="14.5" r="1.2" fill="var(--text-inverse)"/>
                    </svg>
                    <div>
                      <p style={{
                        fontFamily: 'var(--font-body)',
                        fontSize:   '0.7rem',
                        fontWeight: 700,
                        color:      '#92400e',
                        margin:     '0 0 0.18rem',
                        lineHeight: 1.3,
                      }}>
                        Share today to unlock what's next
                      </p>
                      <p style={{
                        fontFamily: 'var(--font-body)',
                        fontSize:   '0.65rem',
                        color:      '#a16207',
                        margin:     0,
                        lineHeight: 1.5,
                      }}>
                        Post, complete a task, or join a story to keep your streak alive and get closer to the stages ahead.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT: stage grid */}
              <div style={{
                flex:           1,
                display:        'flex',
                flexDirection:  'column',
                padding:        '1.4rem 1.1rem 1.2rem',
                overflowY:      'auto',
                scrollbarWidth: 'none',
                gap:            '0.7rem',
              }}>
                <span style={{
                  fontFamily:    'var(--font-body)',
                  fontSize:      '0.6rem',
                  fontWeight:    700,
                  color:         skin.sectionLabel,
                  letterSpacing: '0.09em',
                  textTransform: 'uppercase',
                }}>
                  All Stages
                </span>
                <div style={{
                  display:             'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap:                 '0.55rem',
                }}>
                  {STREAK_STAGES.map((s) => {
                    const status =
                      s.stage < currentStageNum   ? 'completed' :
                      s.stage === currentStageNum ? 'current'   :
                                                    'upcoming';
                    return <StageTile key={s.stage} stageObj={s} status={status} skin={skin} />;
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ══ FOOTER ══ */}
          <div style={{
            flexShrink: 0,
            borderTop:  skin.footerBorder,
            padding:    isMobile ? '0.75rem 1rem' : '0.85rem 1.4rem',
            display:    'flex',
            alignItems: 'flex-start',
            gap:        '0.65rem',
            background: skin.footerBg,
          }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
              stroke="var(--brand-primary)" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round"
              style={{ flexShrink: 0, marginTop: 3, opacity: 0.65 }}>
              <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/>
              <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>
            </svg>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{
                fontFamily: 'var(--font-body)',
                fontSize:   isMobile ? '0.68rem' : '0.72rem',
                fontStyle:  'italic',
                fontWeight: 600,
                color:      'var(--text-secondary)',
                margin:     '0 0 0.12rem',
                lineHeight: 1.55,
              }}>
                "{quote}"
              </p>
              <span style={{
                fontFamily: 'var(--font-body)',
                fontSize:   '0.6rem',
                fontWeight: 700,
                color:      'var(--brand-primary)',
              }}>
                — Ambag+
              </span>
            </div>
            {!isMobile && (
              <span style={{
                fontFamily: 'var(--font-body)',
                fontSize:   '0.56rem',
                color:      'var(--text-muted)',
                opacity:    0.55,
                flexShrink: 0,
                alignSelf:  'flex-end',
                whiteSpace: 'nowrap',
              }}>
                Refreshes every 12h
              </span>
            )}
          </div>

        </div>
      </div>

      <style>{`
        @keyframes sdFadeIn      { from { opacity: 0; } to { opacity: 1; } }
        @keyframes sdFadeOut     { from { opacity: 1; } to { opacity: 0; } }
        @keyframes sdSlideIn     {
          from { opacity: 0; transform: scale(0.93) translateY(18px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        @keyframes sdSlideOut    {
          from { opacity: 1; transform: scale(1)    translateY(0);   }
          to   { opacity: 0; transform: scale(0.95) translateY(8px); }
        }
        @keyframes sdSlideUpIn   {
          from { opacity: 0; transform: translateY(100%); }
          to   { opacity: 1; transform: translateY(0);    }
        }
        @keyframes sdSlideDownOut {
          from { opacity: 1; transform: translateY(0);    }
          to   { opacity: 0; transform: translateY(100%); }
        }
        @keyframes sdRingPulse   {
          0%   { opacity: 0.7; transform: scale(1);   }
          70%  { opacity: 0;   transform: scale(1.4); }
          100% { opacity: 0;   transform: scale(1.4); }
        }
        @keyframes sdDotPulse    {
          0%, 100% { opacity: 1;    transform: scale(1);   }
          50%      { opacity: 0.35; transform: scale(0.7); }
        }
        @keyframes sdShimmer     {
          0%   { transform: translateX(-120%); }
          60%  { transform: translateX(120%);  }
          100% { transform: translateX(120%);  }
        }
      `}</style>
    </>,
    document.body,
  );
}