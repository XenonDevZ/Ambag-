'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

// ── Pin positions (% of earth-wrap) ─────────────────────────────────────────
const redPin    = { top: '20%', left: '45%' };
const bluePin   = { top: '32%', left: '18%' };
const yellowPin = { top: '55%', left: '17%' };
const greenPin  = { top: '75%', left: '33%' };

// ── Icon adjustments (desktop only) ─────────────────────────────────────────
const pgIcon            = { gap: -12, top: -40,  width: 160, height: 160 };
const zeroHungerIcon    = { gap: -20, top: -120, width: 320, height: 320 };
const climateActionIcon = { gap: -20, top: -60,  width: 250, height: 250 };

// ── Mobile icon adjustments ──────────────────────────────────────────────────
const mobileClimateActionIcon = { bottom: 'calc(20% + 12px)', left: '-30%', width: 80, height: 80 };
const mobilePgIcon            = { bottom: 'calc(25% + 8px)',  left: '130%', width: 80, height: 80 };
const mobileZeroHungerIcon    = { bottom: 'calc(35% + 8px)',  left: '-35%', width: 80, height: 80 };

// ── Helpers ──────────────────────────────────────────────────────────────────
const lerp   = (a, b, t) => a + (b - a) * t;
const clamp  = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const remap  = (t, inMin, inMax) => clamp((t - inMin) / (inMax - inMin), 0, 1);

const easeOut5       = (t) => 1 - Math.pow(1 - t, 5);
const easeInOut5     = (t) => t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
const easeOut3       = (t) => 1 - Math.pow(1 - t, 3);
const easeIn3        = (t) => t * t * t;
const easeOutQuart   = (t) => 1 - Math.pow(1 - t, 4);
const easeInOutQuart = (t) => t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;

function getEarthBubbleFrame(p) {
  if (p <= 0) return { scale: 1, opacity: 1 };
  if (p < 0.42) {
    return { scale: lerp(1, 1.22, easeOut3(p / 0.42)), opacity: 1 };
  }
  if (p < 0.65) {
    return { scale: lerp(1.22, 0.85, easeOut3((p - 0.42) / 0.23)), opacity: 1 };
  }
  const t = easeIn3((p - 0.65) / 0.35);
  return {
    scale:   lerp(0.85, 5.5, t),
    opacity: clamp(lerp(1, 0, t * 2.0), 0, 1),
  };
}

function getPinBubbleFrame(p) {
  if (p <= 0.10) return { scale: 1, opacity: 1 };
  if (p < 0.52) {
    return { scale: lerp(1, 1.4, easeOut3((p - 0.10) / 0.42)), opacity: 1 };
  }
  if (p < 0.62) return { scale: 1.4, opacity: 1 };
  const t = easeIn3((p - 0.62) / 0.38);
  return {
    scale:   lerp(1.4, 4.0, t),
    opacity: clamp(lerp(1, 0, t * 2.0), 0, 1),
  };
}

function getPinReturnFrame(p) {
  const t = easeOutQuart(p);
  return { scale: lerp(2.5, 1, t), opacity: lerp(0, 1, easeOut3(p)) };
}

// ── MOBILE: tightened scroll ranges so animation triggers much sooner ────────
function getMobileEarthTransform(sp) {
  // Was: inflate 0.00–0.18, snap 0.18–0.30, rise/spin 0.30–0.90, zoom 0.88–0.98
  // Now: inflate 0.00–0.10, snap 0.10–0.18, rise/spin 0.18–0.60, zoom 0.55–0.75
  const inflateT = remap(sp, 0.00, 0.10);
  const snapT    = remap(sp, 0.10, 0.18);
  const riseT    = easeInOut5(remap(sp, 0.18, 0.60));
  const spinT    = easeInOut5(remap(sp, 0.18, 0.60));
  const zoomT    = easeInOutQuart(remap(sp, 0.55, 0.75));

  let baseScale;
  if (sp < 0.10) {
    baseScale = lerp(1, 1.18, easeOut3(inflateT));
  } else if (sp < 0.18) {
    baseScale = lerp(1.18, 1.0, easeOut5(snapT));
  } else {
    baseScale = 1.0;
  }

  const scale   = lerp(baseScale, 7, zoomT);
  const ty      = lerp(65, -50, riseT);
  const tx      = lerp(50, -50, riseT);
  const spinDeg = lerp(0, -180, spinT);
  // Was: fade 0.93–0.99 — now: fade 0.65–0.75
  const opacity = clamp(lerp(1, 0, easeIn3(remap(sp, 0.65, 0.75))), 0, 1);

  return { scale, tx, ty, spinDeg, opacity };
}

// ── Smoothed scroll progress ─────────────────────────────────────────────────
const LERP_SPEED = 0.020;
const MAX_STEP   = 0.009;

function useSmoothedScrollProgress(rawProgress) {
  const smoothedRef = useRef(rawProgress);
  const rafRef      = useRef(null);
  const targetRef   = useRef(rawProgress);
  const [smoothed, setSmoothed] = useState(rawProgress);

  useEffect(() => {
    targetRef.current = rawProgress;
  }, [rawProgress]);

  useEffect(() => {
    const tick = () => {
      const target  = targetRef.current;
      const current = smoothedRef.current;
      const diff    = target - current;

      if (Math.abs(diff) > 0.0001) {
        const step = clamp(diff * LERP_SPEED, -MAX_STEP, MAX_STEP);
        smoothedRef.current = current + step;
        setSmoothed(smoothedRef.current);
      } else if (current !== target) {
        smoothedRef.current = target;
        setSmoothed(target);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return smoothed;
}

// ── OVERLAY_THRESHOLD ────────────────────────────────────────────────────────
const OVERLAY_THRESHOLD        = 0.995;
const OVERLAY_RESET_HYSTERESIS = 0.02;

export default function BackgroundComponent({ scrollProgress = 0, onOverlayComplete }) {
  const sp = useSmoothedScrollProgress(scrollProgress);

  // ── Overlay complete gate ──────────────────────────────────────────────────
  const overlayCompleteFiredRef = useRef(false);

  useEffect(() => {
    if (!overlayCompleteFiredRef.current && sp >= OVERLAY_THRESHOLD) {
      overlayCompleteFiredRef.current = true;
      onOverlayComplete?.();
    }
    if (sp < OVERLAY_THRESHOLD - OVERLAY_RESET_HYSTERESIS) {
      overlayCompleteFiredRef.current = false;
    }
  }, [sp, onOverlayComplete]);

  // ── Star-field canvas ──────────────────────────────────────────────────────
  const canvasRef    = useRef(null);
  const mouseRef     = useRef({ x: -9999, y: -9999 });
  const particlesRef = useRef([]);
  const animFrameRef = useRef(null);
  const sizeRef      = useRef({ w: 0, h: 0 });

  const [activeMobilePin, setActiveMobilePin] = useState(null);
  const [isMobile, setIsMobile]               = useState(false);

  // ── Earth bubble animation ────────────────────────────────────────────────
  const EARTH_BUBBLE_MS     = 1400;
  const hasTriggeredBubble  = useRef(false);
  const earthBubbleStartRef = useRef(null);
  const earthBubbleRafRef   = useRef(null);
  const [earthBubbleFrame, setEarthBubbleFrame] = useState({ scale: 1, opacity: 1 });
  const [earthBubbleDone, setEarthBubbleDone]   = useState(false);

  // ── Pin bubble animation ───────────────────────────────────────────────────
  const PIN_BUBBLE_MS   = 1100;
  const pinBubbleRafRef = useRef(null);
  const pinBubbleStart  = useRef(null);
  const [pinBubbleFrame, setPinBubbleFrame] = useState({ scale: 1, opacity: 1 });
  const [pinBubbleDone, setPinBubbleDone]   = useState(false);

  // ── Pin return animation ───────────────────────────────────────────────────
  const PIN_RETURN_MS   = 950;
  const pinReturnRafRef = useRef(null);
  const pinReturnStart  = useRef(null);
  const [pinReturnFrame, setPinReturnFrame] = useState(null);
  const pinsRestored    = useRef(false);

  const toggleMobilePin = (n) => setActiveMobilePin((p) => (p === n ? null : n));

  // ── Trigger bubble on first scroll-away from phase 0 ─────────────────────
  useEffect(() => {
    if (scrollProgress > 0 && !hasTriggeredBubble.current) {
      hasTriggeredBubble.current = true;
      pinsRestored.current       = false;

      if (pinReturnRafRef.current) cancelAnimationFrame(pinReturnRafRef.current);
      setPinReturnFrame(null);

      earthBubbleStartRef.current = null;
      const runEarth = (now) => {
        if (!earthBubbleStartRef.current) earthBubbleStartRef.current = now;
        const p = clamp((now - earthBubbleStartRef.current) / EARTH_BUBBLE_MS, 0, 1);
        setEarthBubbleFrame(getEarthBubbleFrame(p));
        if (p < 1) earthBubbleRafRef.current = requestAnimationFrame(runEarth);
        else        setEarthBubbleDone(true);
      };
      earthBubbleRafRef.current = requestAnimationFrame(runEarth);

      pinBubbleStart.current = null;
      const runPin = (now) => {
        if (!pinBubbleStart.current) pinBubbleStart.current = now;
        const p = clamp((now - pinBubbleStart.current) / PIN_BUBBLE_MS, 0, 1);
        setPinBubbleFrame(getPinBubbleFrame(p));
        if (p < 1) pinBubbleRafRef.current = requestAnimationFrame(runPin);
        else        setPinBubbleDone(true);
      };
      pinBubbleRafRef.current = requestAnimationFrame(runPin);
    }
  }, [scrollProgress]);

  // ── Rewind: restore pins when back at phase 0 ─────────────────────────────
  useEffect(() => {
    if (
      scrollProgress === 0 &&
      hasTriggeredBubble.current &&
      !pinsRestored.current
    ) {
      hasTriggeredBubble.current = false;
      setEarthBubbleDone(false);
      setEarthBubbleFrame({ scale: 1, opacity: 1 });
      setPinBubbleDone(false);
      setPinBubbleFrame({ scale: 1, opacity: 1 });

      pinReturnStart.current = null;
      setPinReturnFrame(getPinReturnFrame(0));

      const runReturn = (now) => {
        if (!pinReturnStart.current) pinReturnStart.current = now;
        const p = clamp((now - pinReturnStart.current) / PIN_RETURN_MS, 0, 1);
        setPinReturnFrame(getPinReturnFrame(p));
        if (p < 1) {
          pinReturnRafRef.current = requestAnimationFrame(runReturn);
        } else {
          pinsRestored.current = true;
          setPinReturnFrame(null);
        }
      };
      pinReturnRafRef.current = requestAnimationFrame(runReturn);
    }
  }, [scrollProgress, pinBubbleDone]);

  // ── Cleanup ────────────────────────────────────────────────────────────────
  useEffect(() => () => {
    cancelAnimationFrame(earthBubbleRafRef.current);
    cancelAnimationFrame(pinBubbleRafRef.current);
    cancelAnimationFrame(pinReturnRafRef.current);
    cancelAnimationFrame(animFrameRef.current);
  }, []);

  // ── Star-field canvas setup ────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext('2d');
    const PUSH_RADIUS = 120, PUSH_STRENGTH = 7, SPRING = 0.04, DAMPING = 0.80;
    const rand = (min, max) => Math.random() * (max - min) + min;

    const initParticles = () => {
      const { w, h } = sizeRef.current;
      particlesRef.current = Array.from({ length: w <= 768 ? 800 : 3000 }, () => {
        const homeX = rand(0, w), homeY = rand(0, h);
        return {
          homeX, homeY, x: homeX, y: homeY, vx: 0, vy: 0,
          radius: rand(0.5, 2.2), alpha: rand(0.3, 1),
          twinkleSpeed: rand(0.003, 0.011), twinkleDir: Math.random() > 0.5 ? 1 : -1,
          color: Math.random() > 0.85 ? `hsl(${rand(200,260)},80%,85%)`
               : Math.random() > 0.7  ? `hsl(${rand(20,50)},70%,88%)` : '#ffffff',
        };
      });
    };

    const resize = () => {
      const prevW = sizeRef.current.w || window.innerWidth;
      const prevH = sizeRef.current.h || window.innerHeight;
      const w = window.innerWidth, h = window.innerHeight;
      const crossed = (prevW > 768 && w <= 768) || (prevW <= 768 && w > 768);
      sizeRef.current = { w, h };
      canvas.width = w; canvas.height = h;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      setIsMobile(w <= 768);
      if (crossed) initParticles();
      else if (particlesRef.current.length > 0) {
        const sx = w / prevW, sy = h / prevH;
        for (const p of particlesRef.current) {
          p.x *= sx; p.y *= sy; p.homeX *= sx; p.homeY *= sy;
        }
      }
    };

    resize(); initParticles();
    window.addEventListener('resize', resize);

    const onMove  = (e) => { mouseRef.current = { x: e.clientX, y: e.clientY }; };
    const onTouch = (e) => { const t = e.touches[0]; mouseRef.current = { x: t.clientX, y: t.clientY }; };
    const onLeave = () => { mouseRef.current = { x: -9999, y: -9999 }; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onTouch, { passive: true });
    window.addEventListener('touchend', onLeave);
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
          p.vx += (dx / dist) * f; p.vy += (dy / dist) * f;
        }
        p.vx += (p.homeX - p.x) * SPRING; p.vy += (p.homeY - p.y) * SPRING;
        p.vx *= DAMPING; p.vy *= DAMPING;
        p.x += p.vx; p.y += p.vy;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color; ctx.globalAlpha = p.alpha; ctx.fill();
        if (p.radius > 1.5) {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = p.color; ctx.globalAlpha = p.alpha * 0.12; ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      animFrameRef.current = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onTouch);
      window.removeEventListener('touchend', onLeave);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  // ── CSS variable sync ──────────────────────────────────────────────────────
  const contentT       = easeInOut5(remap(sp, 0, 0.68));
  const contentSlideY  = lerp(0, -55, contentT);
  const contentOpacity = lerp(1, 0, contentT);

  useEffect(() => {
    document.documentElement.style.setProperty('--scroll-slide-y',      `${contentSlideY}vh`);
    document.documentElement.style.setProperty('--scroll-slide-opacity', `${contentOpacity}`);
  }, [contentSlideY, contentOpacity]);

  // ── Derived visual values from smoothed sp ────────────────────────────────
  // Desktop: unchanged
  // Mobile: these values are only used for desktop path (isMobile === false)
  const p1 = easeInOut5(remap(sp, 0.00, 0.82));
  const p2 = easeInOut5(remap(sp, 0.65, 0.96));
  const p3 = easeInOutQuart(remap(sp, 0.91, 0.98));

  // Mobile: star fades out earlier (was 0.82–0.97, now 0.50–0.68)
  // Desktop: unchanged
  const starOpacity    = isMobile
    ? clamp(lerp(1, 0, easeInOut5(remap(sp, 0.50, 0.68))), 0, 1)
    : clamp(lerp(1, 0, easeInOut5(remap(sp, 0.82, 0.97))), 0, 1);

  // Mobile: overlay appears earlier (was 0.96–1.00, now 0.70–0.80)
  // Desktop: unchanged
  const overlayOpacity = isMobile
    ? easeOutQuart(remap(sp, 0.70, 0.80))
    : easeOutQuart(remap(sp, 0.96, 1.00));

  let pinOpacity, pinScale;
  if (pinReturnFrame !== null) {
    pinOpacity = pinReturnFrame.opacity;
    pinScale   = pinReturnFrame.scale;
  } else if (pinBubbleDone) {
    pinOpacity = 0;
    pinScale   = 1;
  } else {
    pinOpacity = pinBubbleFrame.opacity;
    pinScale   = pinBubbleFrame.scale;
  }

  const earthLeft          = lerp(100, 50, p1);
  const tx                 = lerp(50, -50, p1);
  const sinkY              = lerp(-50, 25, p1);
  const ty                 = lerp(sinkY, -50, p2);
  const spinDeg            = lerp(0, -180, p1);
  const baseScale          = lerp(1, 1.3, p1);
  const scale              = lerp(baseScale, 7, p3);
  const scrollEarthOpacity = clamp(lerp(1, 0, easeIn3(remap(sp, 0.93, 0.99))), 0, 1);

  const mobileTransform = getMobileEarthTransform(sp);

  // ── Earth style (bubble → scroll) ─────────────────────────────────────────
  let earthStyle;
  if (!earthBubbleDone) {
    earthStyle = {
      position:        'fixed',
      top:             isMobile ? 'auto' : '50%',
      bottom:          isMobile ? '0'    : 'auto',
      right:           isMobile ? '50%'  : '0',
      left:            'auto',
      width:           `${isMobile ? 600 : 1050}px`,
      height:          `${isMobile ? 600 : 1050}px`,
      transform:       isMobile
                         ? `translate(50%, 60%) scale(${earthBubbleFrame.scale})`
                         : `translate(50%, -50%) scale(${earthBubbleFrame.scale})`,
      transformOrigin: 'center center',
      opacity:         earthBubbleFrame.opacity,
      zIndex:          10,
      pointerEvents:   'none',
      willChange:      'transform, opacity',
      transition:      'none',
    };
  } else if (isMobile) {
    earthStyle = {
      position:        'fixed',
      left:            '50%',
      top:             '100%',
      right:           'auto',
      bottom:          'auto',
      width:           '600px',
      height:          '600px',
      transform:       `translate(${mobileTransform.tx}%, ${mobileTransform.ty}%) rotate(${mobileTransform.spinDeg}deg) scale(${mobileTransform.scale})`,
      transformOrigin: 'center center',
      opacity:         mobileTransform.opacity,
      zIndex:          10,
      pointerEvents:   'none',
      willChange:      'transform, opacity',
      transition:      'none',
    };
  } else {
    earthStyle = {
      position:        'fixed',
      left:            `${earthLeft}%`,
      top:             '50%',
      right:           'auto',
      bottom:          'auto',
      width:           '1050px',
      height:          '1050px',
      transform:       `translate(${tx}%, ${ty}%) rotate(${spinDeg}deg) scale(${scale})`,
      transformOrigin: 'center center',
      opacity:         scrollEarthOpacity,
      zIndex:          10,
      pointerEvents:   'none',
      willChange:      'transform, left, opacity',
      transition:      'none',
    };
  }

  return (
    <>
      {/* ── Star-field canvas ──────────────────────────────────────────────── */}
      <canvas
        ref={canvasRef}
        style={{
          position:        'fixed',
          top:             0,
          left:            0,
          backgroundColor: '#000000',
          zIndex:          0,
          pointerEvents:   'none',
          opacity:         starOpacity,
          transition:      'opacity 0.12s linear',
        }}
      />

      {/* ── Colored overlay ─────────────────────────────────────────────────── */}
      <div style={{
        position:        'fixed',
        inset:           0,
        backgroundColor: '#AAECFF',
        zIndex:          50,
        pointerEvents:   'none',
        opacity:         overlayOpacity,
        transition:      'opacity 0.08s linear',
      }} />

      {/* ── Earth ─────────────────────────────────────────────────────────── */}
      <div className="earth-wrap earth-scroll" style={earthStyle}>
        <Image
          src="/assets/images/earth_img.png"
          alt="Earth"
          fill
          priority
          style={{ objectFit: 'contain' }}
        />

        {/* ── Desktop pins ────────────────────────────────────────────────── */}
        <div style={{ opacity: pinOpacity, transition: 'none' }}>

          <div
            className="pin desktop-pin pin-bounce"
            style={{
              top: redPin.top, left: redPin.left, animationDelay: '0s',
              transform: `translate(-50%, -100%) scale(${pinScale})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Image src="/assets/icons/red_pin_icon.png" alt="Red pin" fill style={{ objectFit: 'contain' }} />
          </div>

          <div
            className="pin desktop-pin pin-bounce"
            style={{
              top: bluePin.top, left: bluePin.left, animationDelay: '0.3s',
              transform: `translate(-50%, -100%) scale(${pinScale})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Image src="/assets/icons/blue_pin_icon.png" alt="Blue pin" fill style={{ objectFit: 'contain' }} />
            <div className="icon-right" style={{ left: `calc(100% + ${pgIcon.gap}px)`, top: `calc(50% + ${pgIcon.top}px)` }}>
              <div style={{ position: 'relative', width: `${pgIcon.width}px`, height: `${pgIcon.height}px` }}>
                <Image src="/assets/icons/pg_icon.png" alt="PG icon" fill style={{ objectFit: 'contain' }} />
              </div>
            </div>
          </div>

          <div
            className="pin desktop-pin pin-bounce"
            style={{
              top: yellowPin.top, left: yellowPin.left, animationDelay: '0.6s',
              transform: `translate(-50%, -100%) scale(${pinScale})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Image src="/assets/icons/yellow_pin_icon.png" alt="Yellow pin" fill style={{ objectFit: 'contain' }} />
            <div className="icon-left" style={{ right: `calc(100% + ${zeroHungerIcon.gap}px)`, top: `calc(50% + ${zeroHungerIcon.top}px)` }}>
              <div style={{ position: 'relative', width: `${zeroHungerIcon.width}px`, height: `${zeroHungerIcon.height}px` }}>
                <Image src="/assets/icons/zero_hunger_icon.png" alt="Zero Hunger icon" fill style={{ objectFit: 'contain' }} />
              </div>
            </div>
          </div>

          <div
            className="pin desktop-pin pin-bounce"
            style={{
              top: greenPin.top, left: greenPin.left, animationDelay: '0.9s',
              transform: `translate(-50%, -100%) scale(${pinScale})`,
              transformOrigin: 'center bottom',
            }}
          >
            <Image src="/assets/icons/green_pin_icon.png" alt="Green pin" fill style={{ objectFit: 'contain' }} />
            <div className="icon-left" style={{ right: `calc(100% + ${climateActionIcon.gap}px)`, top: `calc(50% + ${climateActionIcon.top}px)` }}>
              <div style={{ position: 'relative', width: `${climateActionIcon.width}px`, height: `${climateActionIcon.height}px` }}>
                <Image src="/assets/icons/climate_action_icon.png" alt="Climate Action icon" fill style={{ objectFit: 'contain' }} />
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ── Mobile pins (fixed, not inside earth-wrap) ────────────────────── */}
      <div style={{
        position:      'fixed',
        inset:         0,
        pointerEvents: 'none',
        zIndex:        20,
        opacity:       pinOpacity,
        transition:    'none',
      }}>

        <div
          className="pin mobile-pin mobile-pin-center"
          onClick={() => toggleMobilePin('center')}
          style={{ pointerEvents: 'auto', cursor: 'pointer' }}
        >
          <div className="mobile-bounce-inner" style={{ animationDelay: '0s', transform: `scale(${pinScale})`, transformOrigin: 'center bottom' }}>
            <Image src="/assets/icons/green_pin_icon.png" alt="Green pin" fill style={{ objectFit: 'contain' }} />
            {activeMobilePin === 'center' && (
              <div className="mobile-icon" style={{ bottom: mobileClimateActionIcon.bottom, left: mobileClimateActionIcon.left }}>
                <div style={{ position: 'relative', width: `${mobileClimateActionIcon.width}px`, height: `${mobileClimateActionIcon.height}px` }}>
                  <Image src="/assets/icons/climate_action_icon.png" alt="Climate Action icon" fill style={{ objectFit: 'contain' }} />
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className="pin mobile-pin mobile-pin-left"
          onClick={() => toggleMobilePin('left')}
          style={{ pointerEvents: 'auto', cursor: 'pointer' }}
        >
          <div className="mobile-bounce-inner" style={{ animationDelay: '0.3s', transform: `scale(${pinScale})`, transformOrigin: 'center bottom' }}>
            <Image src="/assets/icons/blue_pin_icon.png" alt="Blue pin" fill style={{ objectFit: 'contain' }} />
            {activeMobilePin === 'left' && (
              <div className="mobile-icon" style={{ bottom: mobilePgIcon.bottom, left: mobilePgIcon.left }}>
                <div style={{ position: 'relative', width: `${mobilePgIcon.width}px`, height: `${mobilePgIcon.height}px` }}>
                  <Image src="/assets/icons/pg_icon.png" alt="PG icon" fill style={{ objectFit: 'contain' }} />
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className="pin mobile-pin mobile-pin-right"
          onClick={() => toggleMobilePin('right')}
          style={{ pointerEvents: 'auto', cursor: 'pointer' }}
        >
          <div className="mobile-bounce-inner" style={{ animationDelay: '0.6s', transform: `scale(${pinScale})`, transformOrigin: 'center bottom' }}>
            <Image src="/assets/icons/yellow_pin_icon.png" alt="Yellow pin" fill style={{ objectFit: 'contain' }} />
            {activeMobilePin === 'right' && (
              <div className="mobile-icon" style={{ bottom: mobileZeroHungerIcon.bottom, left: mobileZeroHungerIcon.left }}>
                <div style={{ position: 'relative', width: `${mobileZeroHungerIcon.width}px`, height: `${mobileZeroHungerIcon.height}px` }}>
                  <Image src="/assets/icons/zero_hunger_icon.png" alt="Zero Hunger icon" fill style={{ objectFit: 'contain' }} />
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

      <style>{`
        :root {
          --scroll-slide-y:       0vh;
          --scroll-slide-opacity: 1;
        }

        .earth-wrap {
          position:       fixed;
          top:            50%;
          right:          0;
          transform:      translate(50%, -50%);
          width:          1050px;
          height:         1050px;
          z-index:        10;
          pointer-events: none;
          will-change:    transform, left, top, opacity;
        }
        .earth-scroll { transition: none; }

        @media (max-width: 1024px) { .earth-wrap { width: 800px; height: 800px; } }
        @media (max-width: 768px) {
          .earth-wrap {
            top: 100%; left: 50%; right: auto; bottom: auto;
            transform: translate(-50%, 65%);
            width: 600px; height: 600px;
          }
        }
        @media (max-width: 480px) { .earth-wrap { width: 520px; height: 520px; } }

        @keyframes pinBounceDesktop {
          0%, 100% { transform: translate(-50%, -100%) translateY(0px); }
          50%       { transform: translate(-50%, -100%) translateY(-14px); }
        }
        @keyframes pinBounceMobile {
          0%, 100% { transform: translateY(0px); }
          50%       { transform: translateY(-14px); }
        }

        .pin-bounce { animation: pinBounceDesktop 3.4s ease-in-out infinite; }

        .pin {
          position:       absolute;
          width:          90px;
          height:         90px;
          transform:      translate(-50%, -100%);
          pointer-events: none;
          z-index:        20;
          filter:         drop-shadow(0 3px 8px rgba(0,0,0,0.5));
        }
        .desktop-pin { display: block; overflow: visible; }

        @media (max-width: 1024px) { .desktop-pin { width: 75px; height: 75px; } }
        @media (max-width: 768px)  { .desktop-pin { display: none; } }

        .icon-left, .icon-right {
          position:       absolute;
          transform:      translateY(-50%);
          display:        flex;
          align-items:    center;
          pointer-events: none;
          z-index:        25;
        }

        .mobile-pin {
          display:        none;
          position:       fixed;
          width:          95px;
          height:         95px;
          pointer-events: none;
          z-index:        20;
          filter:         drop-shadow(0 3px 8px rgba(0,0,0,0.5));
          overflow:       visible;
        }
        .mobile-bounce-inner {
          position:  absolute;
          inset:     0;
          overflow:  visible;
          animation: pinBounceMobile 3.4s ease-in-out infinite;
        }

        @media (max-width: 768px) {
          .mobile-pin        { display: block; }
          .mobile-pin-center { top: 52%; left: 50%;  transform: translate(-50%, 170%); }
          .mobile-pin-left   { top: 62%; left: 12%;  transform: translate(-50%, 190%); }
          .mobile-pin-right  { top: 62%; right: 12%; transform: translate(50%, 210%);  }
        }
        @media (max-width: 480px) {
          .mobile-pin        { width: 80px; height: 80px; }
          .mobile-pin-center { top: 50%; }
          .mobile-pin-left   { top: 60%; left: 10%; }
          .mobile-pin-right  { top: 60%; right: 10%; }
        }

        .mobile-icon {
          position:        absolute;
          transform:       translateX(-50%);
          display:         flex;
          align-items:     center;
          justify-content: center;
          pointer-events:  none;
          z-index:         30;
          animation:       iconPop 0.35s cubic-bezier(0.22, 1.6, 0.50, 1) both;
        }
        @keyframes iconPop {
          from { opacity: 0; transform: translateX(-50%) scale(0.5); }
          to   { opacity: 1; transform: translateX(-50%) scale(1);   }
        }
      `}</style>
    </>
  );
}