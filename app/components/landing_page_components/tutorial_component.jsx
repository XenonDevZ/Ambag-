'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useCallback } from 'react';

const STEP_DATA = [
  { img: '/assets/steps/step_one_img.png',   alt: 'Step 1', num: 'Step 1', body: 'Sign in and select the SDGs you care about to personalize your feed.' },
  { img: '/assets/steps/step_two_img.png',   alt: 'Step 2', num: 'Step 2', body: 'Complete simple daily tasks and challenges that support real-world causes.' },
  { img: '/assets/steps/step_three_img.png', alt: 'Step 3', num: 'Step 3', body: 'Post photos, videos, or stories and engage with your community.' },
  { img: '/assets/steps/step_four_img.png',  alt: 'Step 4', num: 'Step 4', body: 'Every action earns points that level you up and unlock rewards.' },
  { img: '/assets/steps/step_five_img.png',  alt: 'Step 5', num: 'Step 5', body: 'Your contributions combine with others to drive real, measurable change.' },
];

const CARD_DELAY_MS         = 1100;
const STEP_LOCK_FORWARD_MS  = 3100;
const STEP_LOCK_BACKWARD_MS = 2100;
const EXIT_DURATION_MS      = 900;
const LOCK_SAFETY_MS        = STEP_LOCK_FORWARD_MS + 500;
const EXIT_OVERLAP_MS       = EXIT_DURATION_MS / 2;

function deriveState(phase) {
  if (phase === 'exit' || phase === null) return null;
  if (phase < 0)   return null;
  if (phase === 0) return { showBg: true, showHowTxt: false, stepIndex: -1 };
  return { showBg: true, showHowTxt: true, stepIndex: Math.min(phase - 1, STEP_DATA.length - 1) };
}

export default function TutorialComponent({
  isVisible = false,
  phase     = -1,
  onStepLockChange,
  onExitComplete,
}) {
  const prevPhaseRef = useRef(null);

  const [bgVisible,     setBgVisible]     = useState(false);
  const [howTxtVisible, setHowTxtVisible] = useState(false);
  const [inStepIndex,   setInStepIndex]   = useState(-1);
  const [inKey,         setInKey]         = useState(0);
  const [showCard,      setShowCard]      = useState(false);
  const [outStepIndex,  setOutStepIndex]  = useState(-1);
  const [outKey,        setOutKey]        = useState(0);

  const [slideState, setSlideState] = useState('idle');

  const stepLockedRef   = useRef(false);
  const stepLockTimer   = useRef(null);
  const safetyLockTimer = useRef(null);
  const cardTimerRef    = useRef(null);
  const pendingBackRef  = useRef(null);
  const exitTimerRef    = useRef(null);
  const overlapTimerRef = useRef(null);

  const clearAllLockTimers = useCallback(() => {
    clearTimeout(stepLockTimer.current);
    clearTimeout(safetyLockTimer.current);
  }, []);

  const setStepLock = useCallback((locked) => {
    stepLockedRef.current = locked;
    onStepLockChange?.(locked);
    clearTimeout(safetyLockTimer.current);
    if (locked) {
      safetyLockTimer.current = setTimeout(() => {
        if (stepLockedRef.current) {
          stepLockedRef.current = false;
          onStepLockChange?.(false);
        }
      }, LOCK_SAFETY_MS);
    }
  }, [onStepLockChange]);

  const doReset = useCallback(() => {
    clearTimeout(cardTimerRef.current);
    clearAllLockTimers();
    clearTimeout(exitTimerRef.current);
    clearTimeout(overlapTimerRef.current);
    pendingBackRef.current = null;
    setBgVisible(false);
    setHowTxtVisible(false);
    setInStepIndex(-1);
    setOutStepIndex(-1);
    setShowCard(false);
    setSlideState('idle');
    setStepLock(false);
  }, [setStepLock, clearAllLockTimers]);

  const triggerExit = useCallback(() => {
    clearTimeout(cardTimerRef.current);
    clearAllLockTimers();
    setStepLock(true);
    setSlideState('exiting');

    overlapTimerRef.current = setTimeout(() => {
      onExitComplete?.();
    }, EXIT_OVERLAP_MS);

    exitTimerRef.current = setTimeout(() => {
      setSlideState('done');
      setStepLock(false);
    }, EXIT_DURATION_MS);
  }, [setStepLock, clearAllLockTimers, onExitComplete]);

  const triggerEnter = useCallback(() => {
    setSlideState('entering');
    exitTimerRef.current = setTimeout(() => {
      setSlideState('idle');
    }, EXIT_DURATION_MS);
  }, []);

  const commitPhase = useCallback((nextPhase, prevPhase) => {
    if (nextPhase === 'exit') { triggerExit(); return; }
    if (nextPhase === 'enter') { triggerEnter(); return; }

    const state  = deriveState(nextPhase);
    const prevSt = deriveState(prevPhase === 'exit' || prevPhase === 'enter' || prevPhase === null ? -1 : prevPhase);
    if (!state) return;

    setBgVisible(state.showBg);
    setHowTxtVisible(state.showHowTxt);
    clearTimeout(cardTimerRef.current);
    clearAllLockTimers();
    pendingBackRef.current = null;
    setShowCard(false);

    if (state.stepIndex === -1) {
      setOutStepIndex(-1);
      setInStepIndex(-1);
      setStepLock(false);
      return;
    }

    const prevStep = prevSt?.stepIndex ?? -1;
    const forward  = typeof nextPhase === 'number' && typeof prevPhase === 'number'
      ? nextPhase > prevPhase : true;

    if (forward) {
      setStepLock(true);
      if (prevStep >= 0 && prevStep !== state.stepIndex) {
        setOutStepIndex(prevStep);
        setOutKey(k => k + 1);
      } else {
        setOutStepIndex(-1);
      }
      setInStepIndex(state.stepIndex);
      setInKey(k => k + 1);
      cardTimerRef.current  = setTimeout(() => setShowCard(true), CARD_DELAY_MS);
      stepLockTimer.current = setTimeout(() => setStepLock(false), STEP_LOCK_FORWARD_MS);
    } else {
      setStepLock(true);
      setOutStepIndex(prevStep);
      setOutKey(k => k + 1);
      setInStepIndex(-1);
      pendingBackRef.current = state.stepIndex;
      stepLockTimer.current = setTimeout(() => {
        const target = pendingBackRef.current;
        if (target === null) return;
        setOutStepIndex(-1);
        setInStepIndex(target);
        setInKey(k => k + 1);
        cardTimerRef.current = setTimeout(() => setShowCard(true), CARD_DELAY_MS);
        setStepLock(false);
        pendingBackRef.current = null;
      }, STEP_LOCK_BACKWARD_MS);
    }
  }, [setStepLock, clearAllLockTimers, triggerExit, triggerEnter]);

  useEffect(() => {
    if (!isVisible) { doReset(); return; }
    if (phase === -1) return;
    const prev = prevPhaseRef.current;
    if (phase === prev && phase !== 'exit' && phase !== 'enter') return;
    prevPhaseRef.current = phase;
    commitPhase(phase, prev);
  }, [phase, isVisible, commitPhase, doReset]);

  useEffect(() => () => {
    clearTimeout(cardTimerRef.current);
    clearAllLockTimers();
    clearTimeout(exitTimerRef.current);
    clearTimeout(overlapTimerRef.current);
    prevPhaseRef.current = null;
  }, [clearAllLockTimers]);

  if (!isVisible || phase === -1) return null;
  if (slideState === 'done') return null;

  const inStep  = inStepIndex  >= 0 ? STEP_DATA[inStepIndex]  : null;
  const outStep = outStepIndex >= 0 ? STEP_DATA[outStepIndex] : null;

  return (
    <>
      <div className={`t-page ${slideState === 'exiting' ? 't-page-exit' : ''} ${slideState === 'entering' ? 't-page-enter' : ''}`}>

        <div className={`t-clouds ${bgVisible ? 't-pop-in' : ''}`}>
          <Image src="/assets/steps/cloud_img.png" alt="Clouds" fill priority
            style={{ objectFit: 'contain', objectPosition: 'top center' }} />
        </div>

        <div className={`t-land ${bgVisible ? 't-land-in' : ''}`}>
          <Image src="/assets/steps/land_img.png" alt="Landscape" fill priority
            style={{ objectFit: 'cover', objectPosition: 'bottom center' }} />
        </div>

        <div className="t-vignette" />

        <div className={`t-logo ${bgVisible ? 't-pop-in' : ''}`}>
          <Image src="/assets/steps/nu_campus_img.png" alt="NU Campus" fill priority
            style={{ objectFit: 'contain', objectPosition: 'bottom left' }} />
        </div>

        <div className={`t-how-txt ${howTxtVisible ? 't-howtxt-in' : ''}`}>
          <Image src="/assets/steps/how_txt_icon.png" alt="How Ambag+ Works" fill priority
            style={{ objectFit: 'contain', objectPosition: 'center' }} />
        </div>

        <div className="t-scene">
          {outStep && (
            <div key={`out-${outKey}`} className="t-phone t-phone-out">
              <Image src={outStep.img} alt={outStep.alt} fill priority
                style={{ objectFit: 'contain', objectPosition: 'bottom center' }} />
            </div>
          )}
          {inStep && (
            <div key={`in-${inKey}`} className="t-phone t-phone-in">
              <Image src={inStep.img} alt={inStep.alt} fill priority
                style={{ objectFit: 'contain', objectPosition: 'bottom center' }} />
            </div>
          )}
          {inStep && (
            <div className={`t-card ${showCard ? 't-card-in' : ''}`}>
              <div className={`t-card-content ${showCard ? 't-text-in' : ''}`}>
                <h2 className="t-step-title">{inStep.num}</h2>
                <p  className="t-step-body">{inStep.body}</p>
              </div>
            </div>
          )}
        </div>

        {inStepIndex >= 0 && (
          <div className="t-dots">
            {STEP_DATA.map((_, i) => (
              <div key={i} className={`t-dot${i === inStepIndex ? ' t-dot-active' : ''}`} />
            ))}
          </div>
        )}

      </div>{/* /t-page */}

      <style>{`

        /* ── Page base ── */
        .t-page {
          position: fixed;
          inset: 0;
          z-index: 50;
          opacity: 1;
          transform: translateY(0);
          background: #AAECFF;
          overflow: hidden;
        }

        @keyframes tPageExit {
          0%   { transform: translateY(0);     opacity: 1; }
          100% { transform: translateY(-18vh); opacity: 0; }
        }
        .t-page-exit {
          animation: tPageExit ${EXIT_DURATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
          pointer-events: none;
        }

        @keyframes tPageEnter {
          0%   { transform: translateY(12vh); opacity: 0; }
          100% { transform: translateY(0);    opacity: 1; }
        }
        .t-page-enter {
          animation: tPageEnter ${EXIT_DURATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }

        @keyframes tPopIn {
          0%   { opacity: 0; transform: scale(0.75); }
          50%  { opacity: 1; transform: scale(1.04); }
          75%  {             transform: scale(0.99); }
          100% { opacity: 1; transform: scale(1);    }
        }
        @keyframes tLandIn {
          0%   { transform: translateY(110%) scaleY(0.35); }
          55%  { transform: translateY(-3%)  scaleY(1.06); }
          78%  { transform: translateY(1%)   scaleY(0.99); }
          100% { transform: translateY(0%)   scaleY(1);    }
        }
        @keyframes tHowTxtIn {
          0%   { opacity: 0; transform: translateX(-50%) scale(0.75); }
          50%  { opacity: 1; transform: translateX(-50%) scale(1.04); }
          75%  {             transform: translateX(-50%) scale(0.99); }
          100% { opacity: 1; transform: translateX(-50%) scale(1);    }
        }
        @keyframes tPhoneIn {
          0%   { transform: translateY(115vh); opacity: 0;  }
          12%  { opacity: 1;                                 }
          62%  { transform: translateY(-1.5%);               }
          80%  { transform: translateY(0.8%);                }
          92%  { transform: translateY(-0.2%);               }
          100% { transform: translateY(0%);    opacity: 1;  }
        }
        @keyframes tPhoneOut {
          0%   { transform: translateY(0%);    opacity: 1; }
          16%  { transform: translateY(-0.8%); opacity: 1; }
          100% { transform: translateY(115vh); opacity: 0; }
        }
        @keyframes tCardIn {
          0%   { transform: scaleX(0);     }
          58%  { transform: scaleX(1.015); }
          80%  { transform: scaleX(0.997); }
          100% { transform: scaleX(1);     }
        }
        @keyframes tTextIn {
          0%   { opacity: 0; transform: translateX(18px); }
          100% { opacity: 1; transform: translateX(0);    }
        }

        .t-clouds {
          position: absolute; top: -25vh; left: -65%;
          width: 230%; height: 230vh; z-index: 54;
          pointer-events: none;
          opacity: 0; transform: scale(0.75); transform-origin: top center;
          will-change: transform, opacity;
        }
        @media (max-width: 768px) { .t-clouds { top: -2vh; left: -10%; width: 120%; height: 50vh; } }
        @media (max-width: 480px) { .t-clouds { top: 50px; left: 0; width: 150%; height: 150vh; } }

        .t-land {
          position: absolute; bottom: -12vh; left: 0;
          width: 100%; height: 32vh; z-index: 55;
          pointer-events: none;
          transform: translateY(110%) scaleY(0.35); transform-origin: bottom center;
          will-change: transform;
        }
        @media (max-width: 768px) { .t-land { bottom: -2vh; height: 24vh; } }
        @media (max-width: 480px) { .t-land { bottom: -1vh; height: 20vh; } }

        .t-vignette {
          position: absolute; top: 0; left: 0; width: 100%; height: 15vh;
          background: linear-gradient(to bottom, rgba(0,0,0,0.28) 0%, transparent 100%);
          z-index: 56; pointer-events: none;
        }

        /*
         * NU Campus logo — large, bottom-anchored, nudged left so the building
         * bleeds off the left edge (~15%) just like the reference screenshot.
         * overflow: hidden on .t-page clips it cleanly.
         */
        .t-logo {
          position: absolute;
          bottom: -5%;
          left: -10%;
          width: clamp(720px, 75vw, 1220px);
          height: clamp(720px, 75vw, 1220px);
          z-index: 57;
          pointer-events: none;
          opacity: 0;
          transform: scale(0.75);
          transform-origin: bottom left;
          will-change: transform, opacity;
        }
        @media (max-width: 1024px) {
          .t-logo {
            left: -12%;
            width: clamp(500px, 70vw, 880px);
            height: clamp(500px, 70vw, 880px);
          }
        }
        @media (max-width: 768px) {
          .t-logo {
            left: -10%;
            width: clamp(340px, 74vw, 580px);
            height: clamp(340px, 74vw, 580px);
          }
        }
        @media (max-width: 480px) {
          .t-logo {
            left: -8%;
            width: clamp(260px, 82vw, 400px);
            height: clamp(260px, 82vw, 400px);
          }
        }

        .t-how-txt {
          position: absolute; top: 3vh; left: 50%;
          transform: translateX(-50%) scale(0.75);
          width: 520px; height: 90px; z-index: 62;
          pointer-events: none; opacity: 0; transform-origin: top center;
          will-change: transform, opacity;
        }
        @media (max-width: 768px) { .t-how-txt { width: 360px; height: 64px; top: 2vh; } }
        @media (max-width: 480px) { .t-how-txt { width: 280px; height: 50px; top: 1.5vh; } }

        .t-scene {
          position: absolute; bottom: 0; left: 50%;
          transform: translateX(-50%);
          display: flex; align-items: flex-end;
          z-index: 60; pointer-events: none; width: 960px;
        }
        @media (max-width: 1024px) { .t-scene { width: 780px; } }
        @media (max-width: 768px)  { .t-scene { width: 100vw; justify-content: center; } }
        @media (max-width: 480px) {
          .t-scene { top: 0; bottom: 0; left: 0; right: 0; transform: none; width: 100%; }
        }

        .t-phone {
          position: absolute; left: 0; bottom: 0;
          width: 440px; height: 800px;
          flex-shrink: 0; z-index: 61;
          will-change: transform, opacity;
          opacity: 0; transform: translateY(115vh);
        }
        @media (max-width: 768px)  { .t-phone { width: 340px; height: 620px; } }
        @media (max-width: 480px)  {
          .t-phone { width: 100%; height: 68vh; left: 0; right: 0; bottom: 0; position: absolute; }
        }

        .t-phone-in  { animation: tPhoneIn  2.4s cubic-bezier(0.08, 0.82, 0.22, 1) forwards; }
        .t-phone-out { animation: tPhoneOut 1.6s cubic-bezier(0.4, 0, 0.75, 0.3)   forwards; }

        .t-card {
          position: relative;
          width: 520px; height: 560px;
          margin-bottom: 48px; margin-left: 404px;
          background: rgba(240, 245, 225, 0.92);
          border-radius: 0 56px 56px 0;
          box-shadow: 0 8px 40px rgba(0,0,0,0.2);
          display: flex; align-items: center; justify-content: center;
          overflow: hidden;
          transform: scaleX(0); transform-origin: left center;
          will-change: transform; z-index: 59;
        }
        @media (max-width: 1024px) { .t-card { width: 340px; height: 460px; margin-left: 304px; } }
        @media (max-width: 768px)  { .t-card { width: 300px; height: 400px; margin-left: 250px; margin-bottom: 36px; } }
        @media (max-width: 480px) {
          .t-card {
            position: absolute; left: 50%; bottom: 68vh;
            transform: translateX(-50%) scaleY(0); transform-origin: center bottom;
            width: 80vw; height: auto; margin: 0; border-radius: 20px; z-index: 65;
          }
        }

        .t-card-in { animation: tCardIn 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        @media (max-width: 480px) {
          .t-card-in { animation: tCardInMobile 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        }
        @keyframes tCardInMobile {
          0%   { transform: translateX(-50%) scaleY(0);     }
          58%  { transform: translateX(-50%) scaleY(1.015); }
          80%  { transform: translateX(-50%) scaleY(0.997); }
          100% { transform: translateX(-50%) scaleY(1);     }
        }

        .t-card-content {
          padding: 44px 36px 44px 56px;
          opacity: 0; transform: translateX(18px);
          will-change: opacity, transform;
        }
        @media (max-width: 768px) { .t-card-content { padding: 32px 24px 32px 36px; } }
        @media (max-width: 480px) { .t-card-content { padding: 18px 20px 20px; transform: translateY(8px); } }

        .t-text-in { animation: tTextIn 1.1s 0.38s ease-out forwards; }
        @media (max-width: 480px) {
          .t-text-in { animation: tTextInMobile 1.1s 0.38s ease-out forwards; }
        }
        @keyframes tTextInMobile {
          0%   { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0);   }
        }

        .t-step-title {
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(2.6rem, 6vw, 3.8rem);
          font-weight: 900; color: #1a7a3c;
          margin: 0 0 18px; text-align: center;
          -webkit-text-stroke: 2px #fff; paint-order: stroke fill;
        }
        @media (max-width: 480px) {
          .t-step-title { font-size: 1.4rem; margin: 0 0 8px; -webkit-text-stroke: 1px #fff; }
        }

        .t-step-body {
          font-family: 'Arial Rounded MT Bold', 'Arial Black', sans-serif;
          font-size: clamp(1.45rem, 3.2vw, 1.9rem);
          font-weight: 700; color: #1a3a1a;
          text-align: center; line-height: 1.5; margin: 0;
        }
        @media (max-width: 480px) { .t-step-body { font-size: 0.88rem; line-height: 1.45; } }

        .t-dots {
          position: absolute; bottom: 18px; left: 50%;
          transform: translateX(-50%);
          display: flex; gap: 10px;
          z-index: 63; pointer-events: none;
        }
        .t-dot {
          width: 10px; height: 10px; border-radius: 50%;
          background: rgba(255,255,255,0.4);
          transition: background 0.45s ease, transform 0.45s ease;
        }
        .t-dot-active { background: #fff; transform: scale(1.5); }

        .t-pop-in    { animation: tPopIn    0.9s cubic-bezier(0.22, 1.3, 0.36, 1) forwards; }
        .t-land-in   { animation: tLandIn   1.0s cubic-bezier(0.22, 1.3, 0.36, 1) forwards; }
        .t-howtxt-in { animation: tHowTxtIn 0.9s cubic-bezier(0.22, 1.3, 0.36, 1) forwards; }
      `}</style>
    </>
  );
}