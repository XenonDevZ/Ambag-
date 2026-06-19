'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useCallback } from 'react';

// ── Constants ────────────────────────────────────────────────────────────────
const ENTER_MS      = 700;
const EXIT_MS       = 600;
const FADE_MS       = 500;

const SCROLL_PER_STEP = 180;
const TOUCH_MULT      = 1.8;

// Mobile pill dimensions — must match ScrollPill's actual rendered sizes
const M_COLLAPSED_H = 56;
const M_EXPANDED_H  = 120;
const M_GAP         = 10;
const M_PILL_W      = 300;

// ── Team Data ────────────────────────────────────────────────────────────────
const team = [
  {
    name: 'John Clement Escobanez',
    role: 'Team Advisor',
    image: '/assets/team/sir_jc_pic.png',
    color: '#01234A',
    accentColor: '#4a7fd4',
    linkedin: 'https://www.linkedin.com/in/john-clement-escobanez-623123112/',
  },
  {
    name: 'Yhvhan Suba',
    role: 'Developer',
    image: '/assets/team/yhvhan_pic.png',
    color: '#c0392b',
    accentColor: '#e74c3c',
    linkedin: 'https://www.linkedin.com/mynetwork/grow/',
  },
  {
    name: 'Mark Dwayne Dela Cruz',
    role: 'Assets Designer',
    image: '/assets/team/mark_pic.png',
    color: '#d4ac0d',
    accentColor: '#f1c40f',
    linkedin: 'https://www.linkedin.com/in/markdwaynedelacruz/',
  },
  {
    name: 'Wilhem Bruce Cuevas',
    role: 'Quality Assurance',
    image: '/assets/team/bruce_pic.png',
    color: '#c0520a',
    accentColor: '#e67e22',
    linkedin: 'https://www.linkedin.com/in/wilhem-bruce-cuevas-452554379/',
  },
  {
    name: 'Carlos David Jamandre',
    role: 'Pitch',
    image: '/assets/team/carlos_pic.png',
    color: '#8e1a6b',
    accentColor: '#c0397f',
    linkedin: 'https://www.linkedin.com/in/carlos-david-jamandre-57ab2a278/',
  },
];

/*
  Scroll story steps (0-indexed):
    step 0  → "Meet our Team" heading appears
    step 1  → "Impact Collective" subheading appears
    step 2 + i*2     → member[i] slides in (pill visible, collapsed)
    step 2 + i*2 + 1 → member[i] expands
*/
const TOTAL_STEPS = 2 + team.length * 2; // 12

// ── VerticalText ─────────────────────────────────────────────────────────────
function VerticalText({ text }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1px',
        userSelect: 'none',
      }}
    >
      {text.split('').map((char, i) => (
        <span
          key={i}
          style={{
            fontFamily: 'BatangasBold, sans-serif',
            fontWeight: 700,
            fontSize: '0.85rem',
            color: 'rgba(255,255,255,0.85)',
            lineHeight: 1.2,
            letterSpacing: '0.05em',
            display: 'block',
          }}
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      ))}
    </div>
  );
}

// ── ScrollPill ────────────────────────────────────────────────────────────────
function ScrollPill({ member, slideIn, expanded, isMobile }) {
  const desktopCardW = 260;
  const desktopCardH = 420;

  // ── Mobile pill ────────────────────────────────────────────────────────────
  if (isMobile) {
    return (
      <div
        style={{
          opacity:    slideIn ? 1 : 0,
          transform:  slideIn ? 'translateY(0)' : 'translateY(20px)',
          transition: 'opacity 0.4s ease, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
          width:      `${M_PILL_W}px`,
          flexShrink: 0,
          // Animate height so the column grows/shrinks naturally
          height:     slideIn ? (expanded ? `${M_EXPANDED_H}px` : `${M_COLLAPSED_H}px`) : '0px',
          overflow:   'hidden',
          transition: [
            'opacity 0.4s ease',
            'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
            'height 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
          ].join(', '),
        }}
      >
        <div
          className="ts-pill-card"
          data-expanded={expanded ? 'true' : 'false'}
          onClick={() => expanded && window.open(member.linkedin, '_blank', 'noopener,noreferrer')}
          style={{
            width:           '100%',
            height:          expanded ? `${M_EXPANDED_H}px` : `${M_COLLAPSED_H}px`,
            borderRadius:    expanded ? '20px' : '999px',
            backgroundColor: member.color,
            border:          `3px solid ${member.accentColor}`,
            overflow:        'hidden',
            transition:      [
              'height 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
              'border-radius 0.4s ease',
              'box-shadow 0.3s ease',
            ].join(', '),
            cursor:          expanded ? 'pointer' : 'default',
            position:        'relative',
            boxShadow:       expanded
              ? `0 20px 60px rgba(0,0,0,0.5), 0 0 30px ${member.accentColor}55`
              : '0 4px 20px rgba(0,0,0,0.35)',
            display:         'flex',
            alignItems:      'center',
            justifyContent:  'center',
          }}
        >
          {/* Collapsed: horizontal role label */}
          <div
            style={{
              position:       'absolute',
              inset:          0,
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
              opacity:        expanded ? 0 : 1,
              transition:     'opacity 0.2s ease',
              padding:        '0 1.5rem',
              pointerEvents:  'none',
            }}
          >
            <span
              style={{
                fontFamily:    'BatangasBold, sans-serif',
                fontWeight:    700,
                fontSize:      '0.8rem',
                color:         'rgba(255,255,255,0.85)',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                whiteSpace:    'nowrap',
                userSelect:    'none',
              }}
            >
              {member.role}
            </span>
          </div>

          {/* Expanded: photo left, info right */}
          <div
            style={{
              position:      'absolute',
              inset:         0,
              display:       'flex',
              flexDirection: 'row',
              opacity:       expanded ? 1 : 0,
              transition:    'opacity 0.35s ease 0.1s',
              pointerEvents: expanded ? 'auto' : 'none',
            }}
          >
            {/* Photo — left half */}
            <div
              style={{
                position:     'relative',
                width:        '40%',
                height:       '100%',
                overflow:     'hidden',
                borderRadius: '18px 0 0 18px',
                flexShrink:   0,
              }}
            >
              {member.image && (
                <Image
                  src={member.image}
                  alt={member.name}
                  fill
                  style={{ objectFit: 'cover', objectPosition: 'top center' }}
                />
              )}
              <div
                style={{
                  position:   'absolute',
                  top: 0, right: 0, bottom: 0,
                  width:      '40px',
                  background: `linear-gradient(to right, transparent, ${member.color})`,
                }}
              />
            </div>

            {/* Name / role — right side */}
            <div
              style={{
                flex:           1,
                display:        'flex',
                flexDirection:  'column',
                justifyContent: 'center',
                alignItems:     'flex-start',
                padding:        '0 1rem 0 0.75rem',
              }}
            >
              <p
                style={{
                  fontFamily: 'BatangasBold, sans-serif',
                  fontWeight: 700,
                  fontSize:   '0.85rem',
                  color:      '#ffffff',
                  margin:     '0 0 0.3rem 0',
                  textShadow: '0 2px 8px rgba(0,0,0,0.6)',
                  lineHeight: 1.3,
                }}
              >
                {member.name}
              </p>
              <p
                style={{
                  fontFamily:    'BatangasBold, sans-serif',
                  fontWeight:    700,
                  fontSize:      '0.7rem',
                  color:         '#ffffff',
                  margin:        0,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  textShadow:    '0 1px 4px rgba(0,0,0,0.5)',
                  opacity:       0.9,
                }}
              >
                {member.role}
              </p>
            </div>
          </div>

          {/* Inner glow ring */}
          <div
            style={{
              position:      'absolute',
              inset:         '3px',
              borderRadius:  expanded ? '18px' : '999px',
              transition:    'opacity 0.3s',
              opacity:       expanded ? 1 : 0,
              border:        `1px solid ${member.accentColor}33`,
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    );
  }

  // ── Desktop pill (unchanged from original) ─────────────────────────────────
  return (
    <div
      style={{
        opacity:    slideIn ? 1 : 0,
        transform:  slideIn ? 'translateX(0)' : 'translateX(-60px)',
        transition: 'opacity 0.5s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}
    >
      <div
        className="ts-pill-card"
        data-expanded={expanded ? 'true' : 'false'}
        onClick={() => window.open(member.linkedin, '_blank', 'noopener,noreferrer')}
        style={{
          width:           expanded ? `${desktopCardW}px` : '90px',
          height:          `${desktopCardH}px`,
          borderRadius:    expanded ? '28px' : '999px',
          backgroundColor: member.color,
          border:          `3px solid ${member.accentColor}`,
          overflow:        'hidden',
          transition:      'width 0.55s cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 0.4s ease, box-shadow 0.3s ease',
          cursor:          expanded ? 'pointer' : 'default',
          flexShrink:      0,
          position:        'relative',
          boxShadow:       expanded
            ? `0 20px 60px rgba(0,0,0,0.5), 0 0 30px ${member.accentColor}55`
            : '0 4px 20px rgba(0,0,0,0.35)',
          display:         'flex',
          alignItems:      'center',
          justifyContent:  'center',
        }}
      >
        <div
          style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            opacity: expanded ? 0 : 1, transition: 'opacity 0.25s ease',
            padding: '1rem 0',
          }}
        >
          <VerticalText text={member.role} />
        </div>

        <div
          style={{
            position: 'absolute', inset: 0,
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'flex-end',
            opacity: expanded ? 1 : 0, transition: 'opacity 0.35s ease 0.15s',
            padding: '0 0 2rem 0', width: '100%',
          }}
        >
          <div
            style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: '110px',
              overflow: 'hidden', borderRadius: '25px 25px 0 0',
            }}
          >
            {member.image && (
              <Image
                src={member.image} alt={member.name} fill
                style={{ objectFit: 'cover', objectPosition: 'top center' }}
              />
            )}
            <div
              style={{
                position: 'absolute', bottom: 0, left: 0, right: 0, height: '180px',
                background: `linear-gradient(to bottom, transparent, ${member.color})`,
              }}
            />
          </div>

          <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1rem' }}>
            <p style={{ fontFamily: 'BatangasBold, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: '#ffffff', margin: '0 0 0.3rem 0', textShadow: '0 2px 8px rgba(0,0,0,0.6)', lineHeight: 1.2 }}>
              {member.name}
            </p>
            <p style={{ fontFamily: 'BatangasBold, sans-serif', fontWeight: 700, fontSize: '0.75rem', color: '#ffffff', margin: 0, letterSpacing: '0.1em', textTransform: 'uppercase', textShadow: '0 1px 4px rgba(0,0,0,0.5)', opacity: 0.9 }}>
              {member.role}
            </p>
          </div>
        </div>

        <div
          style={{
            position: 'absolute', inset: '3px',
            borderRadius: expanded ? '26px' : '999px',
            transition: 'opacity 0.3s', opacity: expanded ? 1 : 0,
            border: `1px solid ${member.accentColor}33`, pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
}

// ── Main TeamSpaceComponent ───────────────────────────────────────────────────
export default function TeamSpaceComponent({ isVisible = false, onRewind }) {
  const [phase, setPhase]           = useState('hidden');
  const [starsReady, setStarsReady] = useState(false);
  const [scrollStep, setScrollStep] = useState(0);
  const [isMobile, setIsMobile]     = useState(false);

  const phaseRef      = useRef('hidden');
  const canvasRef     = useRef(null);
  const mouseRef      = useRef({ x: -9999, y: -9999 });
  const particlesRef  = useRef([]);
  const animFrameRef  = useRef(null);
  const sizeRef       = useRef({ w: 0, h: 0 });
  const enterTimerRef = useRef(null);
  const fadeTimerRef  = useRef(null);
  const scrollStepRef = useRef(0);
  const accRef        = useRef(0);
  const touchYRef     = useRef(0);
  const rewindingRef  = useRef(false);
  const axisRef       = useRef(null);

  const setPhaseSync = (p) => { phaseRef.current = p; setPhase(p); };

  const setScrollStepSync = useCallback((s) => {
    const clamped = Math.max(0, Math.min(TOTAL_STEPS, s));
    scrollStepRef.current = clamped;
    setScrollStep(clamped);
  }, []);

  // ── Detect mobile ──────────────────────────────────────────────────────────
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 700);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // ── Derived display state ──────────────────────────────────────────────────
  const headingVisible    = scrollStep >= 1;
  const subheadingVisible = scrollStep >= 2;
  const memberSlideIn     = (i) => scrollStep >= 2 + i * 2;
  const memberExpanded    = (i) => scrollStep >= 2 + i * 2 + 1;

  // ── Star-field canvas ──────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const PUSH_RADIUS = 120, PUSH_STRENGTH = 7, SPRING = 0.04, DAMPING = 0.80;
    const rand = (min, max) => Math.random() * (max - min) + min;

    const initParticles = () => {
      const { w, h } = sizeRef.current;
      if (!w || !h) return;
      particlesRef.current = Array.from({ length: w <= 768 ? 800 : 3000 }, () => {
        const homeX = rand(0, w), homeY = rand(0, h);
        return {
          homeX, homeY, x: homeX, y: homeY, vx: 0, vy: 0,
          radius:       rand(0.5, 2.2),
          alpha:        rand(0.3, 1),
          twinkleSpeed: rand(0.003, 0.011),
          twinkleDir:   Math.random() > 0.5 ? 1 : -1,
          color: Math.random() > 0.85 ? `hsl(${rand(200, 260)},80%,85%)`
               : Math.random() > 0.7  ? `hsl(${rand(20,  50)},70%,88%)` : '#ffffff',
        };
      });
    };

    const resize = () => {
      const prevW = sizeRef.current.w || window.innerWidth;
      const prevH = sizeRef.current.h || window.innerHeight;
      const w = window.innerWidth, h = window.innerHeight;
      const crossed = (prevW > 768 && w <= 768) || (prevW <= 768 && w > 768);
      sizeRef.current = { w, h };
      canvas.width  = w; canvas.height = h;
      canvas.style.width  = w + 'px'; canvas.style.height = h + 'px';
      if (crossed || particlesRef.current.length === 0) initParticles();
      else {
        const sx = w / prevW, sy = h / prevH;
        for (const p of particlesRef.current) {
          p.x *= sx; p.y *= sy; p.homeX *= sx; p.homeY *= sy;
        }
      }
    };

    resize();
    window.addEventListener('resize', resize);
    const onMove  = (e) => { mouseRef.current = { x: e.clientX, y: e.clientY }; };
    const onTouch = (e) => { const t = e.touches[0]; mouseRef.current = { x: t.clientX, y: t.clientY }; };
    const onLeave = ()  => { mouseRef.current = { x: -9999, y: -9999 }; };
    window.addEventListener('mousemove',  onMove);
    window.addEventListener('touchmove',  onTouch, { passive: true });
    window.addEventListener('touchend',   onLeave);
    window.addEventListener('mouseleave', onLeave);

    const draw = () => {
      const { w, h } = sizeRef.current;
      const mouse = mouseRef.current;
      ctx.clearRect(0, 0, w, h);
      for (const p of particlesRef.current) {
        p.alpha += p.twinkleSpeed * p.twinkleDir;
        if (p.alpha >= 1)    { p.alpha = 1;    p.twinkleDir = -1; }
        if (p.alpha <= 0.15) { p.alpha = 0.15; p.twinkleDir =  1; }
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < PUSH_RADIUS && dist > 0) {
          const f = (1 - dist / PUSH_RADIUS) * PUSH_STRENGTH;
          p.vx += (dx / dist) * f;
          p.vy += (dy / dist) * f;
        }
        p.vx += (p.homeX - p.x) * SPRING;
        p.vy += (p.homeY - p.y) * SPRING;
        p.vx *= DAMPING; p.vy *= DAMPING;
        p.x  += p.vx;    p.y  += p.vy;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle   = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
        if (p.radius > 1.5) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
          ctx.fillStyle   = p.color;
          ctx.globalAlpha = p.alpha * 0.12;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      animFrameRef.current = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize',     resize);
      window.removeEventListener('mousemove',  onMove);
      window.removeEventListener('touchmove',  onTouch);
      window.removeEventListener('touchend',   onLeave);
      window.removeEventListener('mouseleave', onLeave);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isVisible) {
      rewindingRef.current = false;
      accRef.current       = 0;
      setScrollStepSync(0);
      setStarsReady(false);
      setPhaseSync('entering');
      enterTimerRef.current = setTimeout(() => {
        setPhaseSync('idle');
        fadeTimerRef.current = setTimeout(() => setStarsReady(true), 80);
      }, ENTER_MS);
    } else {
      clearTimeout(enterTimerRef.current);
      clearTimeout(fadeTimerRef.current);
      setPhaseSync('hidden');
      setStarsReady(false);
      rewindingRef.current = false;
      accRef.current       = 0;
      setScrollStepSync(0);
    }
    return () => {
      clearTimeout(enterTimerRef.current);
      clearTimeout(fadeTimerRef.current);
    };
  }, [isVisible, setScrollStepSync]);

  // ── Rewind trigger ─────────────────────────────────────────────────────────
  const triggerRewind = useCallback(() => {
    if (rewindingRef.current) return;
    rewindingRef.current = true;
    setPhaseSync('exiting');
    setTimeout(() => onRewind?.(), EXIT_MS);
  }, [onRewind]);

  // ── Core scroll delta handler ──────────────────────────────────────────────
  const handleDelta = useCallback((deltaY) => {
    if (phaseRef.current !== 'idle') return;
    accRef.current += deltaY;
    if (accRef.current >= SCROLL_PER_STEP) {
      const steps = Math.floor(accRef.current / SCROLL_PER_STEP);
      accRef.current = accRef.current % SCROLL_PER_STEP;
      const next = Math.min(scrollStepRef.current + steps, TOTAL_STEPS);
      setScrollStepSync(next);
    } else if (accRef.current <= -SCROLL_PER_STEP) {
      const steps = Math.floor(Math.abs(accRef.current) / SCROLL_PER_STEP);
      accRef.current = -(Math.abs(accRef.current) % SCROLL_PER_STEP);
      const next = scrollStepRef.current - steps;
      if (next < 0) triggerRewind();
      else setScrollStepSync(next);
    }
  }, [setScrollStepSync, triggerRewind]);

  // ── Wheel ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isVisible) return;
    const onWheel = (e) => { e.preventDefault(); handleDelta(e.deltaY); };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [isVisible, handleDelta]);

  // ── Touch ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isVisible) return;
    let startX = 0, startY = 0;
    const onStart = (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      touchYRef.current = startY;
      axisRef.current   = null;
    };
    const onMove = (e) => {
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const dx   = Math.abs(curX - startX);
      const dy   = Math.abs(curY - startY);
      if (axisRef.current === null && (dx > 5 || dy > 5)) {
        axisRef.current = dx > dy ? 'h' : 'v';
      }
      if (axisRef.current === 'h') { touchYRef.current = curY; return; }
      const deltaY = (touchYRef.current - curY) * TOUCH_MULT;
      touchYRef.current = curY;
      handleDelta(deltaY);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove',  onMove,  { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove',  onMove);
    };
  }, [isVisible, handleDelta]);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <canvas
        ref={canvasRef}
        style={{
          position:      'fixed',
          inset:         0,
          zIndex:        89,
          background:    '#000',
          opacity:       phase !== 'hidden' && starsReady ? 1 : 0,
          transition:    `opacity ${FADE_MS}ms ease`,
          pointerEvents: 'none',
        }}
      />

      {phase !== 'hidden' && (
        <div className={`ts-root ts-${phase}`}>
          <div className="ts-content">

            {/* ── Heading ── */}
            <div
              className="ts-heading-wrap"
              style={{
                opacity:    headingVisible ? 1 : 0,
                transform:  headingVisible ? 'translateY(0)' : 'translateY(30px)',
                transition: 'opacity 0.6s ease, transform 0.6s ease',
              }}
            >
              <h2 className="ts-heading">Meet our Team</h2>
            </div>

            {/* ── Subheading ── */}
            <div
              style={{
                opacity:      subheadingVisible ? 1 : 0,
                transform:    subheadingVisible ? 'translateY(0)' : 'translateY(20px)',
                transition:   'opacity 0.5s ease, transform 0.5s ease',
                marginBottom: isMobile ? '0.75rem' : '2rem',
                position:     'relative',
                zIndex:       1,
              }}
            >
              <p className="ts-subheading">Impact Collective</p>
            </div>

            {/* ── Pills ── */}
            {isMobile ? (
              /*
                Simple stacking column. Pills animate their own height between
                0 → collapsed → expanded. No manual offset math needed.
                overflow: hidden on the viewport clips anything that overflows.
              */
              <div className="ts-pills-viewport">
                <div className="ts-pills-col">
                  {team.map((member, i) => (
                    <ScrollPill
                      key={i}
                      member={member}
                      slideIn={memberSlideIn(i)}
                      expanded={memberExpanded(i)}
                      isMobile={true}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="ts-pills-row">
                {team.map((member, i) => (
                  <ScrollPill
                    key={i}
                    member={member}
                    slideIn={memberSlideIn(i)}
                    expanded={memberExpanded(i)}
                    isMobile={false}
                  />
                ))}
              </div>
            )}

            {/* ── Hint (desktop only) ── */}
            {!isMobile && (
              <p
                className="ts-hint"
                style={{
                  opacity:    subheadingVisible ? 1 : 0,
                  transition: 'opacity 0.6s ease 0.3s',
                }}
              >
                Scroll down to reveal the team • Scroll up to rewind
              </p>
            )}

          </div>
        </div>
      )}

      <style>{`
        .ts-root {
          position:       fixed;
          inset:          0;
          z-index:        90;
          background:     transparent;
          overflow:       hidden;
          pointer-events: auto;
        }
        @keyframes tsWipeIn {
          from { transform: translateY(100%); }
          to   { transform: translateY(0); }
        }
        .ts-entering {
          animation: tsWipeIn ${ENTER_MS}ms cubic-bezier(0.77, 0, 0.175, 1) forwards;
        }
        .ts-idle { transform: translateY(0); }
        @keyframes tsWipeOut {
          from { transform: translateY(0); }
          to   { transform: translateY(100%); }
        }
        .ts-exiting {
          animation:      tsWipeOut ${EXIT_MS}ms cubic-bezier(0.77, 0, 0.175, 1) forwards;
          pointer-events: none;
        }

        .ts-content {
          position:        relative;
          z-index:         1;
          width:           100%;
          height:          100%;
          display:         flex;
          flex-direction:  column;
          align-items:     center;
          justify-content: center;
          padding:         5rem 2rem 6rem;
          box-sizing:      border-box;
          overflow:        hidden;
        }
        .ts-content::before {
          content:          '';
          position:         absolute;
          inset:            0;
          background-image: radial-gradient(circle, rgba(255,255,255,0.03) 1px, transparent 1px);
          background-size:  28px 28px;
          pointer-events:   none;
          z-index:          0;
        }

        .ts-heading-wrap { position: relative; z-index: 1; }
        .ts-heading {
          font-family: BatangasBold, sans-serif;
          font-weight: 700;
          font-size:   clamp(2.2rem, 4vw, 3.2rem);
          color:       #ffffff;
          text-align:  center;
          margin:      0 0 0.5rem 0;
        }
        .ts-subheading {
          font-family:    BatangasBold, sans-serif;
          font-weight:    700;
          font-size:      1rem;
          color:          #4cde4c;
          text-align:     center;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          margin:         0;
        }
        .ts-hint {
          font-family:    BatangasBold, sans-serif;
          font-weight:    700;
          font-size:      0.8rem;
          color:          rgba(255,255,255,0.3);
          text-align:     center;
          margin-top:     1.5rem;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          position:       relative;
          z-index:        1;
          flex-shrink:    0;
        }

        /* ── Desktop: horizontal row ── */
        .ts-pills-row {
          display:         flex;
          flex-direction:  row;
          align-items:     center;
          justify-content: center;
          gap:             1.25rem;
          position:        relative;
          z-index:         1;
          overflow:        visible;
          flex-wrap:       nowrap;
          width:           100%;
        }

        /* ── Mobile: simple flex column, clips overflow ── */
        .ts-pills-viewport {
          position:        relative;
          z-index:         1;
          width:           100%;
          flex:            1 1 0;
          min-height:      0;
          overflow:        hidden;
          display:         flex;
          align-items:     flex-start;
          justify-content: center;
        }

        .ts-pills-col {
          display:        flex;
          flex-direction: column;
          align-items:    center;
          gap:            ${M_GAP}px;
          padding-top:    4px;
          width:          100%;
        }

        @media (max-width: 700px) {
          .ts-content {
            padding:         2rem 1rem 1.5rem;
            justify-content: flex-start;
            overflow:        hidden;
          }

          .ts-heading {
            font-size:   clamp(1.6rem, 5.5vw, 2.2rem);
            margin-bottom: 0.25rem;
          }

          .ts-hint {
            margin-top: 0.75rem;
          }
        }
      `}</style>
    </>
  );
}