'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import SDGReportComponent from './sdg_report_component';
import { auth } from '@/app/lib/firebase';
import { saveSDGInterests } from '@/app/lib/firebase';

// ─── Data ───────────────────────────────────────────────────────────────────

const AFTERNOON_OPTIONS = [
  { label: 'Out in nature — hiking, parks, or the beach',           value: 'nature',       img: '/assets/images/nature_trip_img.png'   },
  { label: 'At a workshop, library, or learning something new',     value: 'workshop',     img: '/assets/images/books_img.png'         },
  { label: 'Exploring the city — markets, murals, local spots',     value: 'city',         img: '/assets/images/city_explore_img.png'  },
  { label: 'Volunteering or helping out in the community',          value: 'volunteering', img: '/assets/images/volunteering_Img.png'  },
];

const HEADLINE_OPTIONS = [
  { label: '"Scientists warn rising seas could submerge coastal towns by 2050"', value: 'rising_seas', img: '/assets/images/rising_seas_img.png' },
  { label: '"Millions of urban families still live without stable shelter"',     value: 'urban',       img: '/assets/images/urban_img.png'       },
  { label: '"New report shows gender gap in leadership barely changed in a decade"', value: 'gender_gap', img: '/assets/images/gender_gap_img.png' },
  { label: '"Local startup brings solar power to off-grid barangays"',           value: 'solar_power', img: '/assets/images/solar_power_img.png' },
];

const DO_THIS_OPTIONS = [
  { label: 'Planted 10 trees near campus',             value: 'plant_trees',    img: '/assets/images/plant_trees_img.png'    },
  { label: 'Donated meal packs to a shelter',          value: 'donate_meal',    img: '/assets/images/donate_meal_img.png'    },
  { label: '30-day zero single-use plastic challenge', value: 'single_plastic', img: '/assets/images/single_plastic_img.png' },
  { label: 'Joined a river cleanup near campus',       value: 'river_cleanup',  img: '/assets/images/river_cleanup_img.png'  },
  { label: 'Built a small solar lamp for a neighbor',  value: 'solar_lamp',     img: '/assets/images/solar_lamp_img.png'     },
  { label: 'Collected books for public school kids',   value: 'books',          img: '/assets/images/books_img.png'          },
];

const SHOW_UP_OPTIONS = [
  { label: 'Solo Contributor', value: 'solo',      img: '/assets/images/individual_img.png'  },
  { label: 'Team Player',      value: 'team',      img: '/assets/images/team_player_img.png' },
  { label: 'Organizer',        value: 'organizer', img: '/assets/images/organizer_img.png'   },
  { label: 'Advocate',         value: 'advocate',  img: '/assets/images/advocate_img.png'    },
];

const TOTAL_STEPS = 4;

// ─── Nav button style helper ──────────────────────────────────────────────────

function navBtnStyle(bg, color) {
  return {
    background: bg, color, border: '2px solid #2d7a1f',
    borderRadius: '999px', padding: '0.5rem 1.4rem',
    fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: '0.95rem',
    cursor: 'pointer', transition: 'all 0.18s ease',
    minHeight: '44px',
  };
}

// ─── Inline nav row ───────────────────────────────────────────────────────────

function InlineNav({ step, onBack, onNext, nextDisabled = false }) {
  return (
    <div style={{
      display: 'flex', gap: '0.6rem', justifyContent: 'flex-end',
      width: '100%', maxWidth: '680px',
      marginTop: '1.5rem', marginBottom: '2.5rem',
    }}>
      {step > 1 && (
        <button onClick={onBack} style={navBtnStyle('#fff', '#2d7a1f')}>
          ← Back
        </button>
      )}
      <button
        onClick={onNext}
        disabled={nextDisabled}
        style={{
          ...navBtnStyle('#2d7a1f', '#fff'),
          opacity: nextDisabled ? 0.5 : 1,
          cursor: nextDisabled ? 'not-allowed' : 'pointer',
        }}
      >
        Next →
      </button>
    </div>
  );
}

// ─── Screens ─────────────────────────────────────────────────────────────────

function AfternoonScreen({ answers, setAnswers, step, onBack, onNext, nextDisabled }) {
  return (
    <div style={screenContainerStyle}>
      <h2 style={questionStyle}>On a free afternoon, where would you rather be?</h2>
      <div style={verticalCardList}>
        {AFTERNOON_OPTIONS.map(o => (
          <ImageCardWide key={o.value} option={o}
            selected={answers.afternoon === o.value}
            onClick={() => setAnswers(a => ({ ...a, afternoon: o.value }))}
          />
        ))}
      </div>
      <InlineNav step={step} onBack={onBack} onNext={onNext} nextDisabled={nextDisabled} />
    </div>
  );
}

function HeadlineScreen({ answers, setAnswers, step, onBack, onNext, nextDisabled }) {
  return (
    <div style={screenContainerStyle}>
      <h2 style={questionStyle}>A news headline grabs your attention. Which one?</h2>
      <div style={verticalCardList}>
        {HEADLINE_OPTIONS.map(o => (
          <ImageCardWide key={o.value} option={o}
            selected={answers.headline === o.value}
            onClick={() => setAnswers(a => ({ ...a, headline: o.value }))}
          />
        ))}
      </div>
      <InlineNav step={step} onBack={onBack} onNext={onNext} nextDisabled={nextDisabled} />
    </div>
  );
}

function DoThisScreen({ answers, setAnswers, step, onBack, onNext, nextDisabled }) {
  return (
    <div style={screenContainerStyle}>
      <h2 style={{ ...questionStyle, fontSize: 'clamp(1rem, 2.5vw, 1.35rem)' }}>
        Someone posts a photo on Ambag+. Which one would you tap &quot;Do This Too&quot; on?
      </h2>
      <div style={verticalCardList}>
        {DO_THIS_OPTIONS.map(o => (
          <ImageCardWide key={o.value} option={o}
            selected={answers.doThis === o.value}
            onClick={() => setAnswers(a => ({ ...a, doThis: o.value }))}
          />
        ))}
      </div>
      <InlineNav step={step} onBack={onBack} onNext={onNext} nextDisabled={nextDisabled} />
    </div>
  );
}

function ShowUpScreen({ answers, setAnswers, step, onBack, onFinish, finishing }) {
  return (
    <div style={screenContainerStyle}>
      <h2 style={questionStyle}>How do you want to show up on Ambag+?</h2>
      <div style={verticalCardList}>
        {SHOW_UP_OPTIONS.map(o => (
          <ShowUpCardWide key={o.value} option={o}
            selected={answers.showUp === o.value}
            onClick={() => setAnswers(a => ({ ...a, showUp: o.value }))}
          />
        ))}
      </div>

      <div style={{
        display: 'flex', gap: '0.6rem', justifyContent: 'flex-end',
        width: '100%', maxWidth: '680px',
        marginTop: '1.5rem', marginBottom: '2.5rem',
      }}>
        {step > 1 && (
          <button onClick={onBack} style={navBtnStyle('#fff', '#2d7a1f')}>
            ← Back
          </button>
        )}
        <button
          onClick={onFinish}
          disabled={!answers.showUp || finishing}
          style={{
            ...navBtnStyle(answers.showUp && !finishing ? '#2d7a1f' : '#aaa', '#fff'),
            border: `2px solid ${answers.showUp && !finishing ? '#2d7a1f' : '#aaa'}`,
            cursor: answers.showUp && !finishing ? 'pointer' : 'not-allowed',
          }}
        >
          {finishing ? 'Saving…' : 'See my SDG Profile →'}
        </button>
      </div>
    </div>
  );
}

// ─── Card helpers ─────────────────────────────────────────────────────────────

function usePopAnimation() {
  const [popped, setPopped] = useState(false);
  const trigger = () => {
    setPopped(true);
    setTimeout(() => setPopped(false), 300);
  };
  return [popped, trigger];
}

function ImageCardWide({ option, selected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [popped, triggerPop] = usePopAnimation();

  return (
    <button
      onClick={() => { triggerPop(); onClick(); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'stretch',
        border: selected || hovered ? '3px solid #2d7a1f' : '2px solid #cde8c4',
        borderRadius: '16px', overflow: 'hidden', cursor: 'pointer',
        background: selected ? '#2d7a1f' : '#fff', padding: 0,
        width: '100%', minHeight: '110px',
        boxShadow: selected || hovered ? '0 0 0 3px #a8dba0' : '0 2px 8px rgba(0,0,0,0.06)',
        transition: 'border 0.15s, box-shadow 0.15s, transform 0.15s',
        transform: popped ? 'scale(1.04)' : (selected || hovered) ? 'scale(1.02)' : 'scale(1)',
        textAlign: 'left',
      }}
    >
      <div style={{ position: 'relative', width: '120px', flexShrink: 0 }}>
        <Image src={option.img} alt={option.label} fill style={{ objectFit: 'cover' }} />
      </div>
      <div style={{
        display: 'flex', alignItems: 'center',
        padding: '1rem 1.2rem',
        fontFamily: 'Inter, sans-serif', fontWeight: 600,
        fontSize: 'clamp(0.85rem, 2.2vw, 1rem)',
        color: selected ? '#fff' : '#2d7a1f',
        lineHeight: 1.4, transition: 'color 0.15s', flex: 1,
      }}>
        {option.label}
      </div>
    </button>
  );
}

function ShowUpCardWide({ option, selected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [popped, triggerPop] = usePopAnimation();

  return (
    <button
      onClick={() => { triggerPop(); onClick(); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '1.2rem',
        border: selected || hovered ? '3px solid #2d7a1f' : '2px solid #cde8c4',
        borderRadius: '16px', overflow: 'hidden', cursor: 'pointer',
        background: selected ? '#2d7a1f' : '#f4fbf1',
        padding: '1.1rem 1.4rem',
        width: '100%', minHeight: '90px',
        boxShadow: selected || hovered ? '0 0 0 3px #a8dba0' : '0 2px 8px rgba(0,0,0,0.06)',
        transition: 'all 0.15s',
        transform: popped ? 'scale(1.04)' : (selected || hovered) ? 'scale(1.02)' : 'scale(1)',
        textAlign: 'left',
      }}
    >
      <div style={{ position: 'relative', width: 56, height: 56, flexShrink: 0 }}>
        <Image src={option.img} alt="" fill style={{ objectFit: 'contain', filter: selected ? 'brightness(10)' : 'none' }} />
      </div>
      <span style={{
        fontFamily: 'Inter, sans-serif', fontWeight: 600,
        fontSize: 'clamp(0.95rem, 2.5vw, 1.1rem)',
        color: selected ? '#fff' : '#2d7a1f', lineHeight: 1.3,
      }}>
        {option.label}
      </span>
    </button>
  );
}

// ─── Style helpers ────────────────────────────────────────────────────────────

const screenContainerStyle = {
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  width: '100%', padding: '0 1.2rem', paddingTop: '0.5rem',
};

const questionStyle = {
  fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
  fontSize: 'clamp(1.25rem, 3vw, 1.8rem)', color: '#2d7a1f',
  textAlign: 'left', width: '100%', maxWidth: '680px',
  marginBottom: '1.2rem', marginTop: 0,
};

const verticalCardList = {
  display: 'flex', flexDirection: 'column',
  gap: '0.85rem', width: '100%', maxWidth: '680px',
};

// ─── Slide transition ─────────────────────────────────────────────────────────

function SlideTransition({ step, children }) {
  const [displayed, setDisplayed] = useState({ step, children });
  const [animClass, setAnimClass] = useState('slide-settled');
  const prevStep = useRef(step);

  useEffect(() => {
    if (step === prevStep.current) {
      setDisplayed(d => ({ ...d, children }));
      return;
    }
    const forward = step > prevStep.current;
    prevStep.current = step;
    setAnimClass(forward ? 'slide-out-left' : 'slide-out-right');
    const t = setTimeout(() => {
      setDisplayed({ step, children });
      setAnimClass(forward ? 'slide-in-right' : 'slide-in-left');
      setTimeout(() => setAnimClass('slide-settled'), 20);
    }, 220);
    return () => clearTimeout(t);
  }, [step, children]);

  return (
    <>
      <style>{`
        .slide-settled   { opacity: 1; transform: translateX(0); }
        .slide-in-right  { animation: slideFromRight 0.22s ease forwards; }
        .slide-in-left   { animation: slideFromLeft  0.22s ease forwards; }
        .slide-out-left  { animation: slideToLeft    0.22s ease forwards; }
        .slide-out-right { animation: slideToRight   0.22s ease forwards; }
        @keyframes slideFromRight { from { transform: translateX(60px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes slideFromLeft  { from { transform: translateX(-60px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes slideToLeft    { from { transform: translateX(0); opacity: 1; } to { transform: translateX(-60px); opacity: 0; } }
        @keyframes slideToRight   { from { transform: translateX(0); opacity: 1; } to { transform: translateX(60px); opacity: 0; } }
      `}</style>
      <div className={animClass} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {displayed.children}
      </div>
    </>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function AssessmentComponent() {
  const [step, setStep]       = useState(1);
  const [answers, setAnswers] = useState({});

  // topSdgIds is set after a successful saveSDGInterests call.
  // The report modal only opens once this is non-null, guaranteeing
  // isNewUser is already in sessionStorage before the report renders.
  const [topSdgIds, setTopSdgIds] = useState(null);

  // Prevents double-submission if the user taps "See my SDG Profile" twice.
  const [finishing, setFinishing] = useState(false);

  const [logoOpacity, setLogoOpacity] = useState(1);
  const scrollRef = useRef(null);

  // Fade logo out over the first 80px of scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const ratio = Math.min(el.scrollTop / 80, 1);
      setLogoOpacity(1 - ratio);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const goNext = () => {
    setStep(s => Math.min(s + 1, TOTAL_STEPS));
    if (scrollRef.current) { scrollRef.current.scrollTop = 0; setLogoOpacity(1); }
  };
  const goBack = () => {
    setStep(s => Math.max(s - 1, 1));
    if (scrollRef.current) { scrollRef.current.scrollTop = 0; setLogoOpacity(1); }
  };

  // ── Called when the user taps "See my SDG Profile" ──────────────────────
  // Saves to Firestore first (which also sets isNewUser in sessionStorage),
  // then opens the report. This ordering guarantees:
  //   1. isNewUser exists in sessionStorage before SDGReportComponent mounts
  //   2. slideAndNavigate → router.push fires only once → feed page reads the
  //      flag on its single mount → Spark badge modal appears correctly
  const handleFinish = async () => {
    if (finishing) return;
    setFinishing(true);

    const user = auth.currentUser;
    if (!user) {
      setFinishing(false);
      return;
    }

    // Compute top SDG IDs from current answers inline so we don't need to
    // thread them through ShowUpScreen. The scoring lives in SDGReportComponent
    // but we need the IDs here — duplicate the minimal scoring just for the IDs,
    // or derive them via a lightweight helper. Since SDGReportComponent exports
    // its scoring we import it; if you'd prefer to keep scoring internal,
    // move generateTopSDGIds to a shared utils file.
    //
    // For now we pass the raw answers to saveSDGInterests and let it derive
    // the IDs from the same logic — but saveSDGInterests expects pre-computed
    // IDs. So we compute them here by calling into the report's logic.
    //
    // Simplest approach: call saveSDGInterests with the answers object and
    // let firebase.js derive the IDs — but the current signature expects an
    // array of IDs. So we duplicate the minimal scoring here just to get IDs.
    // (If you want to avoid duplication, export computeTopSDGIds from
    //  sdg_report_component.jsx and import it here.)

    const scores = computeTopSDGIds(answers);
    const result = await saveSDGInterests(user.uid, scores);

    if (result.error) {
      console.warn('[AssessmentComponent] saveSDGInterests failed:', result.error);
      // Still open the report — the badge just won't show if Firestore failed.
      // isNewUser was still set synchronously inside saveSDGInterests so the
      // badge will appear even if the network write failed.
    }

    // Open the report only after save (and isNewUser flag) are both set.
    setTopSdgIds(scores);
    setFinishing(false);
  };

  const nextDisabled =
    (step === 1 && !answers.afternoon) ||
    (step === 2 && !answers.headline)  ||
    (step === 3 && !answers.doThis);

  const renderScreen = () => {
    const navProps = { step, onBack: goBack, onNext: goNext, nextDisabled };
    switch (step) {
      case 1: return <AfternoonScreen answers={answers} setAnswers={setAnswers} {...navProps} />;
      case 2: return <HeadlineScreen  answers={answers} setAnswers={setAnswers} {...navProps} />;
      case 3: return <DoThisScreen    answers={answers} setAnswers={setAnswers} {...navProps} />;
      case 4: return (
        <ShowUpScreen
          answers={answers} setAnswers={setAnswers}
          step={step} onBack={goBack}
          onFinish={handleFinish}
          finishing={finishing}
        />
      );
      default: return <AfternoonScreen answers={answers} setAnswers={setAnswers} {...navProps} />;
    }
  };

  return (
    <>
      <style>{`
        @font-face {
          font-family: 'BatangasBold';
          src: url('/assets/font/Batangas Bold 700.woff2') format('woff2');
          font-weight: 700; font-style: normal;
        }
        * { box-sizing: border-box; }
        button { outline: none; }
        button:focus-visible { outline: 2px solid #2d7a1f; outline-offset: 2px; }
      `}</style>

      <div style={{
        position: 'relative', width: '100vw', height: '100vh',
        backgroundColor: '#ffffff', overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'flex-start',
      }}>
        {/* Decorative puzzle pieces */}
        {[
          { top: '-30px',   right: '-30px',  size: 180, rot: 25,  op: 0.55 },
          { bottom: '-40px',left: '-40px',   size: 220, rot: -15, op: 0.55 },
          { bottom: '-25px',right: '-25px',  size: 140, rot: 40,  op: 0.45 },
        ].map((p, i) => (
          <div key={i} style={{ position: 'absolute', zIndex: 1, transform: `rotate(${p.rot}deg)`, opacity: p.op, ...p }} aria-hidden="true">
            <Image src="/assets/icons/puzzle_icon.png" alt="" width={p.size} height={p.size} style={{ objectFit: 'contain' }} />
          </div>
        ))}

        {/* Logo */}
        <div style={{
          position: 'absolute', top: '2.2rem', left: '1.5rem', zIndex: 10,
          pointerEvents: 'none',
          opacity: logoOpacity,
          transform: `translateY(${(1 - logoOpacity) * -20}px)`,
          transition: 'opacity 0.05s linear, transform 0.05s linear',
        }}>
          <Image
            src="/assets/logos/ambag_plus_logo.png"
            alt="Ambag+"
            width={260} height={180}
            style={{ objectFit: 'contain' }}
          />
        </div>

        {/* Scrollable content */}
        <div
          ref={scrollRef}
          style={{
            position: 'relative', zIndex: 5, width: '100%',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            overflowY: 'auto', height: '100vh',
            paddingTop: '170px', paddingBottom: '2rem',
          }}
        >
          <SlideTransition step={step}>
            {renderScreen()}
          </SlideTransition>
        </div>
      </div>

      {/* Report modal — only mounts after topSdgIds is set, which means
          isNewUser is already in sessionStorage. No onSaveSDGs callback needed. */}
      {topSdgIds !== null && (
        <SDGReportComponent
          answers={answers}
          topSdgIds={topSdgIds}
          onClose={() => setTopSdgIds(null)}
        />
      )}
    </>
  );
}

// ─── Minimal SDG scorer ───────────────────────────────────────────────────────
// Mirrors the scoring in SDGReportComponent so we can compute IDs here
// before opening the modal. If you want a single source of truth, move
// this to app/utils/sdg_scoring.js and import it in both files.

function computeTopSDGIds(answers) {
  const scores = {};
  for (let i = 1; i <= 17; i++) scores[i] = 0;

  const afternoonHits = {
    nature:       [13, 15],
    workshop:     [4, 8],
    city:         [11, 9],
    volunteering: [1, 10, 17],
  };
  (afternoonHits[answers.afternoon] || []).forEach(s => { scores[s] += 3; });

  const headlineHits = {
    rising_seas: [13, 14],
    urban:       [11, 1],
    gender_gap:  [5, 10],
    solar_power: [7, 9],
  };
  (headlineHits[answers.headline] || []).forEach(s => { scores[s] += 3; });

  const doThisHits = {
    plant_trees:    [15, 13],
    donate_meal:    [2, 1],
    single_plastic: [12, 14],
    river_cleanup:  [6, 14, 15],
    solar_lamp:     [7, 11],
    books:          [4, 17],
  };
  (doThisHits[answers.doThis] || []).forEach(s => { scores[s] += 4; });

  const showUpHits = {
    solo:      [8, 12],
    team:      [17, 16],
    organizer: [11, 16],
    advocate:  [13, 5],
  };
  (showUpHits[answers.showUp] || []).forEach(s => { scores[s] += 3; });

  return Object.entries(scores)
    .map(([id, value]) => ({ id: Number(id), value }))
    .filter(item => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
    .map(item => item.id);
}