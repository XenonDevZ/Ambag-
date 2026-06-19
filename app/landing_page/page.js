'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import BackgroundComponent  from '../components/landing_page_components/background_component';
import HeroComponent        from '../components/landing_page_components/hero_components';
import TutorialComponent    from '../components/landing_page_components/tutorial_component';
import SdgCarouselComponent from '../components/landing_page_components/sdg_carousel_component';
import TeamSpaceComponent   from '../components/landing_page_components/team_space_component';
import LoginModalComponent  from '../components/landing_page_components/login_modal_component';
import SignupModalComponent from '../components/landing_page_components/signup_modal_component';

const BACKGROUND_PHASES    = 40;
const TUTORIAL_PHASES      = 6;
const TOTAL_PHASES         = BACKGROUND_PHASES + TUTORIAL_PHASES;
const TUTORIAL_START_PHASE = BACKGROUND_PHASES;
const SCROLL_THRESH        = 130;

const TUTO_THRESH         = 280;
const TUTO_TOUCH_MULT     = 1.8;
// Mobile touch multiplier is 50% higher than desktop to require fewer swipes
const TUTO_TOUCH_MULT_MOB = 2.7;
const ENV_LOCK_MS         = 1500;
const EXIT_TIMEOUT_MS     = 1400;

// Mobile touch sensitivity: lower threshold = fewer swipes needed
const MOBILE_TOUCH_STEP_THRESH = 40; // vs desktop implicit ~60px

// How many phases to step per tick when auto-scrolling back to top
const SCROLL_TOP_STEP_INTERVAL_MS = 18;

export default function LandingPage() {
  const currentPhaseRef    = useRef(0);
  const accDeltaRef        = useRef(0);
  const tutoAccRef         = useRef(0);
  const touchStartYRef     = useRef(0);
  const scrollLockedRef    = useRef(false);
  const overlayCompleteRef = useRef(false);
  const envLockRef         = useRef(false);
  const envLockTimerRef    = useRef(null);
  const exitTimeoutRef     = useRef(null);

  const showSdgCarouselRef = useRef(false);
  const showTeamSpaceRef   = useRef(false);

  const stepLoadLockedRef  = useRef(false);
  const tutorialExitingRef = useRef(false);
  const tutorialPhaseRef   = useRef(-1);

  const scrollTopIntervalRef = useRef(null);

  const [scrollProgress,  setScrollProgress]  = useState(0);
  const [tutorialPhase,   setTutorialPhase]   = useState(-1);
  const [tutorialReady,   setTutorialReady]   = useState(false);
  const [overlayComplete, setOverlayComplete] = useState(false);
  const [showSdgCarousel, setShowSdgCarousel] = useState(false);
  const [showTeamSpace,   setShowTeamSpace]   = useState(false);

  // Scroll-to-top button visibility: show when user has scrolled at least a little
  const [showScrollTopBtn, setShowScrollTopBtn] = useState(false);

  // ── Modal state ───────────────────────────────────────────────────────────
  const [showLogin,  setShowLogin]  = useState(false);
  const [showSignup, setShowSignup] = useState(false);

  const openLogin   = useCallback(() => { setShowSignup(false); setShowLogin(true);  }, []);
  const openSignup  = useCallback(() => { setShowLogin(false);  setShowSignup(true); }, []);
  const closeLogin  = useCallback(() => setShowLogin(false),  []);
  const closeSignup = useCallback(() => setShowSignup(false), []);

  const setSdgCarousel = useCallback((val) => {
    showSdgCarouselRef.current = val;
    setShowSdgCarousel(val);
  }, []);

  const setTeamSpace = useCallback((val) => {
    showTeamSpaceRef.current = val;
    setShowTeamSpace(val);
  }, []);

  const forceReleaseLocks = useCallback(() => {
    clearTimeout(exitTimeoutRef.current);
    stepLoadLockedRef.current  = false;
    tutorialExitingRef.current = false;
    tutoAccRef.current         = 0;
  }, []);

  const activateCarousel = useCallback(() => {
    clearTimeout(exitTimeoutRef.current);
    tutorialExitingRef.current = false;
    stepLoadLockedRef.current  = false;
    tutoAccRef.current         = 0;
    setTeamSpace(false);
    setSdgCarousel(true);
  }, [setSdgCarousel, setTeamSpace]);

  const handleSdgAdvance = useCallback(() => {
    setSdgCarousel(false);
    setTeamSpace(true);
  }, [setSdgCarousel, setTeamSpace]);

  const handleTeamRewind = useCallback(() => {
    setTeamSpace(false);
    setSdgCarousel(true);
  }, [setTeamSpace, setSdgCarousel]);

  const handleStepLockChange = useCallback((locked) => {
    stepLoadLockedRef.current = locked;
    if (!locked) tutoAccRef.current = 0;
  }, []);

  const handleTutorialExitComplete = useCallback(() => {
    activateCarousel();
  }, [activateCarousel]);

  const handleSdgRewind = useCallback(() => {
    setSdgCarousel(false);
    forceReleaseLocks();

    const lastStep = TUTORIAL_PHASES - 1;
    tutorialPhaseRef.current   = lastStep;
    overlayCompleteRef.current = true;
    setOverlayComplete(true);
    setTutorialReady(true);
    setTutorialPhase(lastStep);

    envLockRef.current = true;
    clearTimeout(envLockTimerRef.current);
    envLockTimerRef.current = setTimeout(() => {
      envLockRef.current = false;
      tutoAccRef.current = 0;
    }, ENV_LOCK_MS);
  }, [setSdgCarousel, forceReleaseLocks]);

  const stepTutorial = useCallback((direction) => {
    if (tutorialExitingRef.current && direction < 0) {
      clearTimeout(exitTimeoutRef.current);
      tutorialExitingRef.current = false;
      stepLoadLockedRef.current  = false;
      tutoAccRef.current         = 0;
      const prev = TUTORIAL_PHASES - 2;
      tutorialPhaseRef.current = prev;
      setTutorialPhase(prev);
      return;
    }

    if (tutorialExitingRef.current) return;
    if (envLockRef.current)         return;
    if (stepLoadLockedRef.current)  return;

    const current = tutorialPhaseRef.current;

    if (direction > 0) {
      if (current < TUTORIAL_PHASES - 1) {
        const next = current + 1;
        tutorialPhaseRef.current = next;
        setTutorialPhase(next);
      } else {
        tutorialExitingRef.current = true;
        stepLoadLockedRef.current  = true;
        tutoAccRef.current         = 0;
        setTutorialPhase('exit');

        clearTimeout(exitTimeoutRef.current);
        exitTimeoutRef.current = setTimeout(() => {
          if (tutorialExitingRef.current) activateCarousel();
        }, EXIT_TIMEOUT_MS);
      }
      return;
    }

    if (current === 0) {
      clearTimeout(envLockTimerRef.current);
      clearTimeout(exitTimeoutRef.current);
      envLockRef.current         = false;
      overlayCompleteRef.current = false;
      tutorialPhaseRef.current   = -1;
      tutoAccRef.current         = 0;
      stepLoadLockedRef.current  = false;
      currentPhaseRef.current    = TUTORIAL_START_PHASE - 1;
      accDeltaRef.current        = 0;
      setScrollProgress((TUTORIAL_START_PHASE - 1) / BACKGROUND_PHASES);
      setOverlayComplete(false);
      setTutorialReady(false);
      setTutorialPhase(-1);
      return;
    }

    const next = current - 1;
    tutorialPhaseRef.current = next;
    setTutorialPhase(next);
  }, [activateCarousel]);

  const accumulateTutorial = useCallback((rawDelta) => {
    if (tutorialExitingRef.current && rawDelta > 0) return;

    const contribution = Math.sign(rawDelta) * Math.min(Math.abs(rawDelta), TUTO_THRESH);
    tutoAccRef.current += contribution;

    if (tutoAccRef.current >= TUTO_THRESH) {
      tutoAccRef.current -= TUTO_THRESH;
      stepTutorial(+1);
    } else if (tutoAccRef.current <= -TUTO_THRESH) {
      tutoAccRef.current += TUTO_THRESH;
      stepTutorial(-1);
    }
  }, [stepTutorial]);

  const handleOverlayComplete = useCallback(() => {
    currentPhaseRef.current    = TUTORIAL_START_PHASE;
    accDeltaRef.current        = 0;
    tutoAccRef.current         = 0;
    overlayCompleteRef.current = true;
    tutorialPhaseRef.current   = 0;
    stepLoadLockedRef.current  = false;

    envLockRef.current = true;
    clearTimeout(envLockTimerRef.current);
    envLockTimerRef.current = setTimeout(() => {
      envLockRef.current = false;
      tutoAccRef.current = 0;
    }, ENV_LOCK_MS);

    setOverlayComplete(true);
    setTutorialReady(true);
    setTutorialPhase(0);
    scrollLockedRef.current = false;
  }, []);

  useEffect(() => () => {
    clearTimeout(envLockTimerRef.current);
    clearTimeout(exitTimeoutRef.current);
    clearInterval(scrollTopIntervalRef.current);
  }, []);

  const applyPhase = useCallback((phase) => {
    const clamped    = Math.min(Math.max(phase, 0), TOTAL_PHASES - 1);
    const bgProgress = Math.min(1, clamped / BACKGROUND_PHASES);
    setScrollProgress(bgProgress);
    // Show scroll-to-top button whenever we're not at phase 0
    setShowScrollTopBtn(clamped > 0);
  }, []);

  const step = useCallback((direction) => {
    if (scrollLockedRef.current) return;
    const next = Math.min(Math.max(currentPhaseRef.current + direction, 0), TOTAL_PHASES - 1);
    if (next === currentPhaseRef.current) return;

    if (direction > 0 && currentPhaseRef.current === TUTORIAL_START_PHASE - 1) {
      scrollLockedRef.current = true;
      currentPhaseRef.current = next;
      applyPhase(next);
      return;
    }
    currentPhaseRef.current = next;
    applyPhase(next);
  }, [applyPhase]);

  // ── Scroll to top handler ─────────────────────────────────────────────────
  const handleScrollToTop = useCallback(() => {
    // Clear any existing interval
    clearInterval(scrollTopIntervalRef.current);

    // Reset all state back to phase 0
    clearTimeout(exitTimeoutRef.current);
    clearTimeout(envLockTimerRef.current);

    envLockRef.current         = false;
    overlayCompleteRef.current = false;
    tutorialPhaseRef.current   = -1;
    tutoAccRef.current         = 0;
    stepLoadLockedRef.current  = false;
    tutorialExitingRef.current = false;
    scrollLockedRef.current    = false;
    accDeltaRef.current        = 0;

    setSdgCarousel(false);
    setTeamSpace(false);
    setOverlayComplete(false);
    setTutorialReady(false);
    setTutorialPhase(-1);

    // Animate phases back to 0
    scrollTopIntervalRef.current = setInterval(() => {
      const current = currentPhaseRef.current;
      if (current <= 0) {
        currentPhaseRef.current = 0;
        applyPhase(0);
        setShowScrollTopBtn(false);
        clearInterval(scrollTopIntervalRef.current);
        return;
      }
      const next = Math.max(0, current - 2);
      currentPhaseRef.current = next;
      applyPhase(next);
    }, SCROLL_TOP_STEP_INTERVAL_MS);
  }, [applyPhase, setSdgCarousel, setTeamSpace]);

  useEffect(() => {
    const onWheel = (e) => {
      e.preventDefault();
      if (showSdgCarouselRef.current) return;
      if (showTeamSpaceRef.current)   return;

      if (overlayCompleteRef.current) {
        accumulateTutorial(e.deltaY);
        return;
      }

      if (scrollLockedRef.current) return;
      const contribution = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), SCROLL_THRESH);
      accDeltaRef.current += contribution;
      if (accDeltaRef.current >= SCROLL_THRESH) {
        accDeltaRef.current -= SCROLL_THRESH;
        step(+1);
      } else if (accDeltaRef.current <= -SCROLL_THRESH) {
        accDeltaRef.current += SCROLL_THRESH;
        step(-1);
      }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const isMobile = () => window.innerWidth <= 768;

    const onTouchStart = (e) => { touchStartYRef.current = e.touches[0].clientY; };
    const onTouchEnd   = (e) => {
      if (showSdgCarouselRef.current) return;
      if (showTeamSpaceRef.current)   return;
      const diff = touchStartYRef.current - e.changedTouches[0].clientY;

      // Mobile requires a smaller swipe distance to register (50% more sensitive)
      const threshold = isMobile() ? MOBILE_TOUCH_STEP_THRESH : 60;
      if (Math.abs(diff) < threshold) return;

      if (overlayCompleteRef.current) {
        // Mobile uses a higher multiplier so fewer swipes move through tutorial steps
        const mult = isMobile() ? TUTO_TOUCH_MULT_MOB : TUTO_TOUCH_MULT;
        accumulateTutorial(diff * mult);
        return;
      }

      if (scrollLockedRef.current) return;
      step(diff > 0 ? +1 : -1);
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend',   onTouchEnd,   { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend',   onTouchEnd);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <BackgroundComponent
        scrollProgress={scrollProgress}
        onOverlayComplete={handleOverlayComplete}
      />
      <HeroComponent
        scrollProgress={scrollProgress}
        onOpenLogin={openLogin}
      />

      {overlayComplete && !showSdgCarousel && !showTeamSpace && (
        <TutorialComponent
          isVisible={tutorialReady}
          phase={tutorialPhase}
          onStepLockChange={handleStepLockChange}
          onExitComplete={handleTutorialExitComplete}
        />
      )}

      <SdgCarouselComponent
        isVisible={showSdgCarousel}
        onRewind={handleSdgRewind}
        onAdvance={handleSdgAdvance}
      />

      <TeamSpaceComponent
        isVisible={showTeamSpace}
        onRewind={handleTeamRewind}
      />

      {/* ── Modals ── */}
      <LoginModalComponent
        isOpen={showLogin}
        onClose={closeLogin}
        onSwitchToSignup={openSignup}
      />
      <SignupModalComponent
        isOpen={showSignup}
        onClose={closeSignup}
        onSwitchToLogin={openLogin}
      />

      {/* ── Scroll to top button ── */}
      <button
        onClick={handleScrollToTop}
        aria-label="Scroll to top"
        style={{
          position:      'fixed',
          bottom:        '32px',
          right:         '32px',
          zIndex:        200,
          width:         '48px',
          height:        '48px',
          borderRadius:  '50%',
          border:        '1.5px solid rgba(46,204,113,0.45)',
          background:    'rgba(10,12,20,0.78)',
          backdropFilter:'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          cursor:        'pointer',
          display:       'flex',
          alignItems:    'center',
          justifyContent:'center',
          boxShadow:     '0 0 16px rgba(46,204,113,0.25), 0 4px 18px rgba(0,0,0,0.55)',
          opacity:       showScrollTopBtn ? 1 : 0,
          pointerEvents: showScrollTopBtn ? 'auto' : 'none',
          transform:     showScrollTopBtn ? 'translateY(0)' : 'translateY(12px)',
          transition:    'opacity 0.3s ease, transform 0.3s ease',
        }}
      >
        {/* Upward chevron icon — light green */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ flexShrink: 0 }}
        >
          <polyline
            points="3,12 9,6 15,12"
            stroke="#2ecc71"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <style>{`
        button[aria-label="Scroll to top"]:hover {
          background: rgba(30,34,50,0.90) !important;
          border-color: rgba(46,204,113,0.70) !important;
          box-shadow: 0 0 22px rgba(46,204,113,0.40), 0 6px 22px rgba(0,0,0,0.65) !important;
        }
      `}</style>
    </div>
  );
}