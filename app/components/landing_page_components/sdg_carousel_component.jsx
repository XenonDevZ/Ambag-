'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useCallback } from 'react';

const REWIND_TOUCH_MULT    = 1.8;
const SLIDE_MS             = 480;
const FADE_MS              = 900;
const TOTAL_SDGS           = 17;
const SCROLL_PER_CARD      = 80;
const REWIND_SCROLL_THRESH = 220;
const ADVANCE_SCROLL_THRESH = 260;  // scroll-down past all 17 cards to advance
const SDG_LINK             = 'https://sdgs.un.org/goals';
const MAX_SCROLL           = (TOTAL_SDGS - 1) * SCROLL_PER_CARD + 1;
const ADVANCE_MS           = 550;   // upward wipe duration

const isMobile = () => typeof window !== 'undefined' && window.innerWidth <= 640;

const getCardW = () => {
  if (isMobile()) {
    return Math.min(120, Math.max(80, window.innerWidth * 0.28));
  }
  return Math.min(235, Math.max(140, window.innerWidth * 0.195));
};

const getSlotPx = () => {
  const cardW = getCardW();
  if (isMobile()) {
    const avail = window.innerWidth - cardW;
    return Math.max(10, Math.floor(avail / (TOTAL_SDGS - 1)));
  }
  const margin = window.innerWidth * 0.04;
  const avail  = window.innerWidth - margin * 2 - cardW;
  return Math.min(155, Math.floor(avail / (TOTAL_SDGS - 1)));
};

const SDG_IMAGES = Array.from({ length: TOTAL_SDGS }, (_, i) => ({
  id:  i + 1,
  src: `/assets/sdgs/sdg_${i + 1}.png`,
  alt: `SDG ${i + 1}`,
}));

export default function SdgCarouselComponent({ isVisible = false, onRewind, onAdvance }) {
  // slideState: 'entering' | 'idle' | 'exiting' | 'advancing'
  const [slideState,   setSlideState]   = useState('entering');
  const [visibleCount, setVisibleCount] = useState(0);
  const [slotPx,       setSlotPx]       = useState(155);
  const [cardW,        setCardW]        = useState(235);
  const [flyCard,      setFlyCard]      = useState(null);
  const [flyPhase,     setFlyPhase]     = useState('idle'); // 'idle' | 'flying' | 'landed' | 'returning'

  const cardRefs       = useRef({});
  const scrollPosRef   = useRef(0);
  const accUpRef       = useRef(0);
  const accDownRef     = useRef(0);   // accumulates scroll-down past all 17 cards
  const rewindingRef   = useRef(false);
  const advancingRef   = useRef(false);
  const timerRef       = useRef(null);
  const touchYRef      = useRef(0);
  const flyTimerRef    = useRef(null);

  useEffect(() => {
    const update = () => { setSlotPx(getSlotPx()); setCardW(getCardW()); };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (isVisible) {
      setSlideState('entering');
      rewindingRef.current  = false;
      advancingRef.current  = false;
      scrollPosRef.current  = 0;
      accUpRef.current      = 0;
      accDownRef.current    = 0;
      setVisibleCount(0);
      setFlyCard(null);
      setFlyPhase('idle');
      timerRef.current = setTimeout(() => setSlideState('idle'), FADE_MS);
    } else {
      clearTimeout(timerRef.current);
      clearTimeout(flyTimerRef.current);
      setSlideState('entering');
      setVisibleCount(0);
      setFlyCard(null);
      setFlyPhase('idle');
    }
    return () => { clearTimeout(timerRef.current); clearTimeout(flyTimerRef.current); };
  }, [isVisible]);

  // ── Rewind (scroll back to tutorial) ─────────────────────────────────────
  const triggerRewind = useCallback(() => {
    if (rewindingRef.current || advancingRef.current) return;
    rewindingRef.current = true;
    setFlyCard(null);
    setFlyPhase('idle');
    setSlideState('exiting');
    setVisibleCount(0);
    timerRef.current = setTimeout(() => onRewind?.(), SLIDE_MS);
  }, [onRewind]);

  // ── Advance (scroll forward to team space) ────────────────────────────────
  const triggerAdvance = useCallback(() => {
    if (advancingRef.current || rewindingRef.current) return;
    advancingRef.current = true;
    setFlyCard(null);
    setFlyPhase('idle');
    setSlideState('advancing');
    timerRef.current = setTimeout(() => onAdvance?.(), ADVANCE_MS);
  }, [onAdvance]);

  const computeCount = (pos) => {
    if (pos >= MAX_SCROLL) return TOTAL_SDGS;
    if (pos <= 0) return 0;
    return Math.min(TOTAL_SDGS - 1, Math.floor(pos / SCROLL_PER_CARD) + 1);
  };

  const handleScroll = useCallback((deltaY) => {
    if (flyPhase !== 'idle') return;
    if (rewindingRef.current || advancingRef.current || slideState !== 'idle') return;

    if (deltaY > 0) {
      accUpRef.current     = 0;
      scrollPosRef.current = Math.min(MAX_SCROLL, scrollPosRef.current + deltaY);
      setVisibleCount(computeCount(scrollPosRef.current));

      // All 17 shown — accumulate further downward scroll to advance
      if (scrollPosRef.current >= MAX_SCROLL) {
        accDownRef.current += deltaY;
        if (accDownRef.current >= ADVANCE_SCROLL_THRESH) triggerAdvance();
      } else {
        accDownRef.current = 0;
      }
    } else {
      accDownRef.current   = 0;
      const up = Math.abs(deltaY);
      if (visibleCount === 0) {
        accUpRef.current += up;
        if (accUpRef.current >= REWIND_SCROLL_THRESH) triggerRewind();
      } else {
        accUpRef.current     = 0;
        scrollPosRef.current = Math.max(0, scrollPosRef.current - up);
        setVisibleCount(computeCount(scrollPosRef.current));
      }
    }
  }, [slideState, visibleCount, triggerRewind, triggerAdvance, flyPhase]);

  useEffect(() => {
    if (!isVisible) return;
    const onWheel = (e) => { e.preventDefault(); handleScroll(e.deltaY); };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [isVisible, handleScroll]);

  useEffect(() => {
    if (!isVisible) return;
    const onStart = (e) => { touchYRef.current = e.touches[0].clientY; };
    const onMove  = (e) => {
      const dy = (touchYRef.current - e.touches[0].clientY) * REWIND_TOUCH_MULT;
      touchYRef.current = e.touches[0].clientY;
      handleScroll(dy);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove',  onMove,  { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove',  onMove);
    };
  }, [isVisible, handleScroll]);

  const handleCardClick = useCallback((e, i, sdg) => {
    e.preventDefault();
    e.stopPropagation();
    if (flyPhase !== 'idle') return;
    if (rewindingRef.current || advancingRef.current || slideState !== 'idle') return;
    const el = cardRefs.current[i];
    if (!el) return;
    const fromRect = el.getBoundingClientRect();
    setFlyCard({ index: i, src: sdg.src, alt: sdg.alt, fromRect });
    setFlyPhase('flying');
    clearTimeout(flyTimerRef.current);
    flyTimerRef.current = setTimeout(() => setFlyPhase('landed'), 420);
  }, [flyPhase, slideState]);

  const handleDismiss = useCallback(() => {
    if (flyPhase === 'idle' || flyPhase === 'returning') return;
    setFlyPhase('returning');
    clearTimeout(flyTimerRef.current);
    flyTimerRef.current = setTimeout(() => {
      setFlyCard(null);
      setFlyPhase('idle');
    }, 380);
  }, [flyPhase]);

  const handleFlyCardClick = useCallback((e) => {
    e.stopPropagation();
    if (flyPhase === 'landed') {
      window.open(SDG_LINK, '_blank', 'noopener,noreferrer');
    }
  }, [flyPhase]);

  if (!isVisible) return null;

  const n = visibleCount;
  const allShown = n === TOTAL_SDGS;

  const mobile    = typeof window !== 'undefined' && window.innerWidth <= 640;
  const focusW    = mobile ? Math.min(window.innerWidth * 0.82, 320) : Math.min(window.innerWidth * 0.42, 400);
  const focusH    = mobile ? Math.min(window.innerHeight * 0.55, 460) : Math.min(window.innerHeight * 0.65, 540);
  const focusLeft = (window.innerWidth  - focusW) / 2;
  const focusTop  = (window.innerHeight - focusH) / 2;

  const getFlyStyle = () => {
    if (!flyCard) return {};
    const { fromRect } = flyCard;
    const isOut = flyPhase === 'returning';
    return {
      position:     'fixed',
      left:          isOut ? fromRect.left   : focusLeft,
      top:           isOut ? fromRect.top    : focusTop,
      width:         isOut ? fromRect.width  : focusW,
      height:        isOut ? fromRect.height : focusH,
      borderRadius:  isOut ? '10px' : '20px',
      boxShadow:     isOut ? '0 10px 40px rgba(0,0,0,0.45)' : '0 32px 100px rgba(0,0,0,0.75)',
      zIndex:        300,
      overflow:      'hidden',
      cursor:        flyPhase === 'landed' ? 'pointer' : 'default',
      transition:    'left 0.38s cubic-bezier(0.22,1,0.36,1), top 0.38s cubic-bezier(0.22,1,0.36,1), width 0.38s cubic-bezier(0.22,1,0.36,1), height 0.38s cubic-bezier(0.22,1,0.36,1), border-radius 0.38s ease, box-shadow 0.38s ease',
    };
  };

  const getInitialFlyStyle = () => {
    if (!flyCard) return {};
    const { fromRect } = flyCard;
    return {
      position: 'fixed', left: fromRect.left, top: fromRect.top,
      width: fromRect.width, height: fromRect.height,
      borderRadius: '10px', boxShadow: '0 10px 40px rgba(0,0,0,0.45)',
      zIndex: 300, overflow: 'hidden', cursor: 'default',
    };
  };

  return (
    <div className={`sdg-root sdg-${slideState}`}>
      <div className="sdg-grid-layer" />
      <div className="sdg-side-fade"  />

      {flyCard && flyPhase !== 'idle' && (
        <div
          className={`sdg-backdrop ${flyPhase === 'returning' ? 'sdg-backdrop-out' : ''}`}
          onClick={handleDismiss}
        />
      )}

      {flyCard && flyPhase !== 'idle' && (
        <FlyingCard
          src={flyCard.src}
          alt={flyCard.alt}
          toStyle={getFlyStyle()}
          initialStyle={getInitialFlyStyle()}
          onClick={handleFlyCardClick}
          isLanded={flyPhase === 'landed'}
        />
      )}

      <div className="sdg-stage">
        {SDG_IMAGES.map((sdg, i) => {
          const shown       = i < n;
          const behindCount = Math.max(0, n - 1 - i);
          const isGhost     = flyCard?.index === i && flyPhase !== 'idle';

          const rowWidth       = n > 0 ? (n - 1) * slotPx + cardW : cardW;
          const leftFromCenter = -rowWidth / 2 + i * slotPx;

          return (
            <div
              key={sdg.id}
              ref={el => { cardRefs.current[i] = el; }}
              className={[
                'sdg-card',
                shown   ? 'sdg-card-in'   : 'sdg-card-out',
                isGhost ? 'sdg-card-ghost' : '',
                flyCard && !isGhost && flyPhase !== 'idle' ? 'sdg-card-dimmed' : '',
              ].join(' ')}
              style={{
                '--nudge': `${behindCount * 4}px`,
                left:   `calc(50% + ${leftFromCenter}px)`,
                zIndex:  shown ? 10 + i : 0,
                pointerEvents: shown && flyPhase === 'idle' ? 'auto' : 'none',
                cursor: 'pointer',
              }}
              onClick={(e) => shown && flyPhase === 'idle' && handleCardClick(e, i, sdg)}
            >
              <Image
                src={sdg.src}
                alt={sdg.alt}
                fill
                priority={i < 5}
                style={{ objectFit: 'cover', borderRadius: 'inherit' }}
              />
            </div>
          );
        })}
      </div>

      {n > 0 && (
        <div className="sdg-counter">
          {n} <span>/ {TOTAL_SDGS} SDGs</span>
        </div>
      )}

      {/* Advance hint — shown only when all 17 cards are visible */}
      <div className={`sdg-advance-hint ${allShown ? 'sdg-advance-hint-in' : ''}`}>
        <div className="sdg-advance-arrow">↓</div>
        <div className="sdg-advance-label">Keep scrolling</div>
      </div>

      <div className={`sdg-hint ${n > 0 ? 'sdg-hint-gone' : ''}`}>
        <div className="sdg-hint-arrow">↓</div>
        <div className="sdg-hint-label">Scroll to explore the SDGs</div>
      </div>

      <div className="sdg-dirt">
        <Image
          src="/assets/steps/dirt_img.png"
          alt=""
          fill
          priority
          style={{ objectFit: 'cover', objectPosition: 'top center' }}
        />
      </div>

      <style>{`
        .sdg-root {
          position: fixed; inset: 0; z-index: 80;
          overflow: hidden; opacity: 0;
          background: linear-gradient(
            to bottom,
            #e8f54e 0%, #a8d628 12%, #72bc1e 30%,
            #55a118 52%, #3d8a10 72%, #2e7009 88%, #235507 100%
          );
        }
        @keyframes sdgFadeIn { from { opacity:0; } to { opacity:1; } }
        .sdg-entering { animation: sdgFadeIn ${FADE_MS}ms ease-out forwards; }
        .sdg-idle     { opacity: 1; }

        /* ── Rewind: slide down ── */
        @keyframes sdgExit {
          from { transform: translateY(0);     opacity: 1; }
          to   { transform: translateY(100vh); opacity: 0; }
        }
        .sdg-exiting {
          animation: sdgExit ${SLIDE_MS}ms cubic-bezier(0.77,0,0.175,1) forwards;
          pointer-events: none;
        }

        /* ── Advance: wipe upward ── */
        @keyframes sdgAdvance {
          from { transform: translateY(0);      opacity: 1; }
          to   { transform: translateY(-100vh); opacity: 0; }
        }
        .sdg-advancing {
          animation: sdgAdvance ${ADVANCE_MS}ms cubic-bezier(0.77,0,0.175,1) forwards;
          pointer-events: none;
        }

        .sdg-backdrop {
          position: fixed; inset: 0; z-index: 290;
          background: rgba(0,0,0,0.55);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          cursor: pointer;
          animation: backdropIn 0.3s ease forwards;
        }
        .sdg-backdrop-out { animation: backdropOut 0.35s ease forwards; }
        @keyframes backdropIn  { from { opacity:0; } to { opacity:1; } }
        @keyframes backdropOut { from { opacity:1; } to { opacity:0; } }

        .sdg-grid-layer {
          position: absolute; inset: 0; z-index: 1; pointer-events: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect x='0' y='0' width='40' height='40' fill='none' stroke='rgba(255,255,255,0.20)' stroke-width='1'/%3E%3C/svg%3E");
          background-size: 40px 40px;
          -webkit-mask-image: linear-gradient(to right, transparent 0%, black 20%, black 80%, transparent 100%);
          mask-image: linear-gradient(to right, transparent 0%, black 20%, black 80%, transparent 100%);
        }
        .sdg-side-fade {
          position: absolute; inset: 0; z-index: 2; pointer-events: none;
          background: linear-gradient(to right,
            rgba(46,112,9,0.5) 0%, transparent 25%,
            transparent 75%, rgba(46,112,9,0.5) 100%);
        }

        /* ── Stage ── */
        .sdg-stage {
          position: absolute;
          top: 50%; left: 0;
          width: 100%;
          height: clamp(185px, 26vw, 312px);
          transform: translateY(-58%);
          z-index: 10;
        }
        @media (max-width: 640px) {
          .sdg-stage {
            height: clamp(120px, 38vw, 175px);
            overflow: hidden;
            transform: translateY(-52%);
          }
        }

        /* ── Card ── */
        .sdg-card {
          display: block;
          position: absolute;
          top: 0;
          width:  clamp(140px, 19.5vw, 235px);
          height: clamp(185px, 26vw, 312px);
          border-radius: 14px;
          overflow: hidden;
          box-shadow: 0 10px 40px rgba(0,0,0,0.45);
          transform: translateX(120vw) rotate(10deg);
          opacity: 0;
          will-change: transform, opacity;
          text-decoration: none;
          transition: left 0.4s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease, filter 0.25s ease;
        }
        .sdg-card-in:not(.sdg-card-ghost):not(.sdg-card-dimmed):hover {
          filter: brightness(1.1);
          box-shadow: 0 16px 48px rgba(0,0,0,0.6);
        }
        @media (max-width: 640px) {
          .sdg-card {
            width:  clamp(80px, 28vw, 120px);
            height: clamp(120px, 38vw, 175px);
            border-radius: 10px;
          }
        }

        @keyframes cardIn {
          0%   { transform: translateX(120vw) rotate(10deg); opacity: 0; }
          55%  { transform: translateX(calc(var(--nudge) * -1)) rotate(-1.5deg); opacity: 1; }
          78%  { transform: translateX(1px) rotate(0.3deg); opacity: 1; }
          100% { transform: translateX(0) rotate(0deg); opacity: 1; }
        }
        .sdg-card-in  { animation: cardIn  0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

        @keyframes cardOut {
          0%   { transform: translateX(0) rotate(0deg); opacity: 1; }
          100% { transform: translateX(120vw) rotate(10deg); opacity: 0; }
        }
        .sdg-card-out { animation: cardOut 0.28s cubic-bezier(0.4, 0, 1, 1) forwards; }

        .sdg-card-ghost  { opacity: 0 !important; pointer-events: none !important; }
        .sdg-card-dimmed { opacity: 0.3 !important; filter: blur(1.5px); }

        .sdg-fly-pulse {
          position: absolute; inset: -6px;
          border-radius: 24px;
          border: 2px solid rgba(255,255,255,0.6);
          animation: pulseRing 1.4s ease-out infinite;
          pointer-events: none;
        }
        @keyframes pulseRing {
          0%   { opacity: 0.8; transform: scale(1);    }
          100% { opacity: 0;   transform: scale(1.06); }
        }

        .sdg-fly-label {
          position: absolute;
          bottom: 14px; left: 50%;
          transform: translateX(-50%);
          background: rgba(0,0,0,0.55);
          color: #fff;
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(0.7rem, 1.4vw, 0.9rem);
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          padding: 6px 16px;
          border-radius: 99px;
          white-space: nowrap;
          pointer-events: none;
          animation: labelIn 0.3s ease forwards;
        }
        @keyframes labelIn {
          from { opacity:0; transform: translateX(-50%) translateY(6px); }
          to   { opacity:1; transform: translateX(-50%) translateY(0);   }
        }

        .sdg-counter {
          position: absolute;
          top: clamp(16px, 3vh, 32px); left: 50%;
          transform: translateX(-50%);
          z-index: 20;
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(1.4rem, 3vw, 2rem);
          font-weight: 900;
          color: #fff;
          -webkit-text-stroke: 1px rgba(0,0,0,0.25);
          paint-order: stroke fill;
          white-space: nowrap;
          pointer-events: none;
        }
        .sdg-counter span { font-size: 0.6em; opacity: 0.75; }

        /* ── Advance hint (appears when all 17 are shown) ── */
        .sdg-advance-hint {
          position: absolute;
          bottom: clamp(20px, 4vh, 50px); left: 50%;
          transform: translateX(-50%);
          display: flex; flex-direction: column; align-items: center; gap: 5px;
          z-index: 20; pointer-events: none;
          opacity: 0; transition: opacity 0.5s ease;
        }
        .sdg-advance-hint-in { opacity: 1; }
        .sdg-advance-arrow {
          font-size: clamp(1.4rem, 2.5vw, 2rem);
          color: rgba(255,255,255,0.75);
          animation: advanceBounce 1.5s ease-in-out infinite;
        }
        .sdg-advance-label {
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(0.65rem, 1.3vw, 0.85rem);
          font-weight: 700;
          color: rgba(255,255,255,0.65);
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        @keyframes advanceBounce {
          0%, 100% { transform: translateY(0);   }
          50%       { transform: translateY(6px); }
        }

        /* ── Initial scroll hint ── */
        .sdg-hint {
          position: absolute;
          bottom: clamp(100px, 16vh, 180px); left: 50%;
          transform: translateX(-50%);
          display: flex; flex-direction: column; align-items: center; gap: 6px;
          z-index: 20; pointer-events: none;
          opacity: 1; transition: opacity 0.35s ease;
        }
        .sdg-hint-gone { opacity: 0; }
        .sdg-hint-arrow {
          font-size: clamp(1.8rem, 3.5vw, 2.6rem);
          color: rgba(255,255,255,0.9);
          animation: hintBounce 1.5s ease-in-out infinite;
        }
        .sdg-hint-label {
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(0.75rem, 1.6vw, 1rem);
          font-weight: 700;
          color: rgba(255,255,255,0.8);
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }
        @keyframes hintBounce {
          0%, 100% { transform: translateY(0);   }
          50%       { transform: translateY(7px); }
        }

        .sdg-dirt {
          position: absolute;
          bottom: 0; left: 0; width: 100%;
          height: clamp(55px, 9vh, 110px);
          z-index: 15; pointer-events: none;
        }
      `}</style>
    </div>
  );
}

// ── Flying card clone ────────────────────────────────────────────────────────
function FlyingCard({ src, alt, toStyle, initialStyle, onClick, isLanded }) {
  const [style, setStyle] = useState(initialStyle);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setStyle(toStyle));
    });
    return () => cancelAnimationFrame(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setStyle(toStyle);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toStyle.left, toStyle.top, toStyle.width, toStyle.height]);

  return (
    <div style={{ ...style, position: 'fixed' }} onClick={onClick}>
      <Image
        src={src}
        alt={alt}
        fill
        priority
        style={{ objectFit: 'cover', borderRadius: 'inherit' }}
      />
      {isLanded && <div className="sdg-fly-pulse" />}
      {isLanded && <div className="sdg-fly-label">Click to visit →</div>}
    </div>
  );
}