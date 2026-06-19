'use client';

import { useState } from 'react';
import Image from 'next/image';
import AssessmentComponent from '../components/interest_page_components/assessment_component.jsx';

export default function InterestsPage() {
  const [started, setStarted] = useState(false);
  const [animating, setAnimating] = useState(false);

  const handleGetStarted = () => {
    setAnimating(true);
    setTimeout(() => setStarted(true), 400);
  };

  if (started) return <AssessmentComponent />;

  return (
    <>
      <style>{`
        @font-face {
          font-family: 'BatangasBold';
          src: url('/assets/font/Batangas Bold 700.woff2') format('woff2');
          font-weight: 700;
          font-style: normal;
        }
        @keyframes slideOutLeft {
          from { transform: translateX(0); opacity: 1; }
          to   { transform: translateX(-80px); opacity: 0; }
        }
        .slide-out {
          animation: slideOutLeft 0.4s ease forwards;
        }
        .get-started-btn:hover {
          transform: scale(1.05) !important;
          box-shadow: 0 6px 20px rgba(45,122,31,0.4) !important;
        }
      `}</style>

      <div
        className={animating ? 'slide-out' : ''}
        style={{
          position: 'relative',
          width: '100vw',
          height: '100vh',
          backgroundColor: '#ffffff',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* ── Logo — top left ── */}
        <div
          style={{
            position: 'absolute',
            top: '1.25rem',
            left: '1.5rem',
            zIndex: 10,
          }}
        >
          <Image
            src="/assets/logos/ambag_plus_logo.png"
            alt="Ambag+"
            width={260}
            height={180}
            style={{ objectFit: 'contain' }}
          />
        </div>

        {/* ── Puzzle — top right ── */}
        <div
          style={{
            position: 'absolute',
            top: '-30px',
            right: '-30px',
            zIndex: 1,
            transform: 'rotate(25deg)',
            opacity: 0.55,
          }}
        >
          <Image
            src="/assets/icons/puzzle_icon.png"
            alt=""
            width={180}
            height={180}
            style={{ objectFit: 'contain' }}
            aria-hidden="true"
          />
        </div>

        {/* ── Puzzle — bottom left ── */}
        <div
          style={{
            position: 'absolute',
            bottom: '-40px',
            left: '-40px',
            zIndex: 1,
            transform: 'rotate(-15deg)',
            opacity: 0.55,
          }}
        >
          <Image
            src="/assets/icons/puzzle_icon.png"
            alt=""
            width={220}
            height={220}
            style={{ objectFit: 'contain' }}
            aria-hidden="true"
          />
        </div>

        {/* ── Puzzle — bottom right ── */}
        <div
          style={{
            position: 'absolute',
            bottom: '-25px',
            right: '-25px',
            zIndex: 1,
            transform: 'rotate(40deg)',
            opacity: 0.45,
          }}
        >
          <Image
            src="/assets/icons/puzzle_icon.png"
            alt=""
            width={140}
            height={140}
            style={{ objectFit: 'contain' }}
            aria-hidden="true"
          />
        </div>

        {/* ── Centre content ── */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2rem',
            position: 'relative',
            zIndex: 5,
          }}
        >
          <h1
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(2rem, 5vw, 3.2rem)',
              color: '#4c9f38',
              textAlign: 'center',
              lineHeight: 1.4,
              maxWidth: '680px',
              padding: '0 2rem',
              margin: 0,
            }}
          >
            Before we begin, help us get to know you and your interests!
          </h1>

          {/* ── Get Started button ── */}
          <button
            className="get-started-btn"
            onClick={handleGetStarted}
            style={{
              background: '#2d7a1f',
              color: '#fff',
              border: 'none',
              borderRadius: '999px',
              padding: '0.75rem 2.2rem',
              fontFamily: 'Inter, sans-serif',
              fontWeight: 700,
              fontSize: '1rem',
              cursor: 'pointer',
              transition: 'transform 0.15s, box-shadow 0.15s',
              boxShadow: '0 4px 14px rgba(45,122,31,0.3)',
            }}
          >
            Get Started →
          </button>
        </div>
      </div>
    </>
  );
}