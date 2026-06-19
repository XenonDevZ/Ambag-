'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

const steps = [
  {
    icon: '/assets/icons/discover_icon.png',
    label: 'Discover',
    step: 'Step 1',
    title: 'Discover what matters to you',
    sentence: 'Sign in and select the SDGs you care about to personalize your feed.',
  },
  {
    icon: '/assets/icons/action_icon.png',
    label: 'Take Action',
    step: 'Step 2',
    title: 'Take action in small ways',
    sentence: 'Complete simple daily tasks and challenges that support real-world causes.',
  },
  {
    icon: '/assets/icons/share_icon.png',
    label: 'Share',
    step: 'Step 3',
    title: 'Share and inspire others',
    sentence: 'Post photos, videos, or stories and engage with your community.',
  },
  {
    icon: '/assets/icons/points_icon.png',
    label: 'Earn Points',
    step: 'Step 4',
    title: 'Earn points and grow your impact',
    sentence: 'Every action earns points that level you up and unlock rewards.',
  },
  {
    icon: '/assets/icons/community_icon.png',
    label: 'Community',
    step: 'Step 5',
    title: 'Be part of something bigger',
    sentence: 'Your contributions combine with others to drive real, measurable change.',
  },
];

function AnimatedCard({ children, delay = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(40px)',
        transition: `opacity 0.6s ease ${delay}ms, transform 0.6s ease ${delay}ms`,
        height: '100%',
      }}
    >
      {children}
    </div>
  );
}

function TiltCard({ children }) {
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [hovered, setHovered] = useState(false);

  const handleMouseMove = (e) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const ry = ((x - cx) / cx) * 12;
    const rx = -((y - cy) / cy) * 12;
    setTilt({ rx, ry });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
    setHovered(false);
  };

  const handleMouseEnter = () => setHovered(true);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        height: '100%',
        perspective: '800px',
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          height: '100%',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${hovered ? 'scale(1.03)' : 'scale(1)'}`,
          transition: hovered ? 'transform 0.1s ease' : 'transform 0.5s ease',
          transformStyle: 'preserve-3d',
          boxShadow: hovered
            ? '0 20px 48px rgba(0,0,0,0.22), 0 4px 16px rgba(0,0,0,0.12)'
            : '0 4px 18px rgba(0,0,0,0.10)',
          borderRadius: '18px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function HowItWorksComponent() {
  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        paddingBottom: '5.5rem',
      }}
    >
      {/* ── V-shape triangle transition out of dark SDG section ── */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '80px',
          backgroundColor: '#303030',
          flexShrink: 0,
          marginBottom: 0,
          display: 'block',
          lineHeight: 0,
          fontSize: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            bottom: -1,
            left: 0,
            width: '50%',
            height: '81px',
            background: '#ffffff',
            clipPath: 'polygon(0 100%, 100% 100%, 0 0)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: -1,
            right: 0,
            width: '50%',
            height: '81px',
            background: '#ffffff',
            clipPath: 'polygon(100% 100%, 0 100%, 100% 0)',
          }}
        />
      </div>

      {/* Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '4rem 1.5rem 0',
        }}
      >
        {/* Title */}
        <AnimatedCard delay={0}>
          <h2
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(2.5rem, 5vw, 3.8rem)',
              color: '#1a6b3c',
              textAlign: 'left',
              marginBottom: '0.4rem',
              marginTop: 0,
            }}
          >
            How Ambag+ works
          </h2>
          <div
            style={{
              width: '100%',
              height: '4px',
              backgroundColor: '#2d7a2d',
              marginBottom: '3rem',
            }}
          />
        </AnimatedCard>

        {/* Row 1 — 3 cards */}
        <div className="hiw-row hiw-row-3">
          {steps.slice(0, 3).map((step, i) => (
            <AnimatedCard key={i} delay={i * 130}>
              <TiltCard>
                <div className="hiw-card">
                  {/* Illustration area — overflow:hidden clips only the image */}
                  <div className="hiw-illustration">
                    <Image
                      src="/assets/images/bg_image_landing.png"
                      alt=""
                      fill
                      className="object-cover object-center"
                      aria-hidden="true"
                    />
                  </div>

                  {/* 
                    Pill lives OUTSIDE the illustration so overflow:hidden doesn't clip it.
                    Negative margin-top pulls it up to straddle the boundary.
                    The card itself has overflow:hidden, so the pill's bottom border
                    is clipped by the card edge — matching the design reference.
                    z-index ensures it sits on top of both the image and the text area.
                  */}
                  <div className="hiw-pill-row">
                    <div className="hiw-icon-pill">
                      <div className="hiw-icon-wrap">
                        <Image
                          src={step.icon}
                          alt={step.label}
                          width={32}
                          height={32}
                          className="object-contain"
                        />
                      </div>
                      <span className="hiw-pill-label">{step.label}</span>
                    </div>
                  </div>

                  {/* Text area */}
                  <div className="hiw-text">
                    <p className="hiw-step-label">{step.step}</p>
                    <p className="hiw-sentence">{step.sentence}</p>
                  </div>
                </div>
              </TiltCard>
            </AnimatedCard>
          ))}
        </div>

        {/* Row 2 — 2 cards centered */}
        <div className="hiw-row hiw-row-2">
          {steps.slice(3).map((step, i) => (
            <AnimatedCard key={i + 3} delay={(i + 3) * 130}>
              <TiltCard>
                <div className="hiw-card">
                  <div className="hiw-illustration">
                    <Image
                      src="/assets/images/bg_image_landing.png"
                      alt=""
                      fill
                      className="object-cover object-center"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="hiw-pill-row">
                    <div className="hiw-icon-pill">
                      <div className="hiw-icon-wrap">
                        <Image
                          src={step.icon}
                          alt={step.label}
                          width={32}
                          height={32}
                          className="object-contain"
                        />
                      </div>
                      <span className="hiw-pill-label">{step.label}</span>
                    </div>
                  </div>

                  <div className="hiw-text">
                    <p className="hiw-step-label">{step.step}</p>
                    <p className="hiw-sentence">{step.sentence}</p>
                  </div>
                </div>
              </TiltCard>
            </AnimatedCard>
          ))}
        </div>
      </div>

      <style>{`
        /* ── Card shell ── */
        .hiw-card {
          display: flex;
          flex-direction: column;
          border: 4px solid #1a6b3c;
          border-radius: 18px;
          overflow: hidden;          /* clips pill's bottom border at card boundary */
          background: #ffffff;
          height: 100%;
          box-sizing: border-box;
        }

        /* ── Illustration top half ── */
        .hiw-illustration {
          position: relative;
          width: 100%;
          height: 250px;
          flex-shrink: 0;
          overflow: hidden;          /* clips the bg image only */
        }

        /* ── Pill row: sits between illustration and text, z-index over both ── */
        .hiw-pill-row {
          position: relative;
          z-index: 3;
          display: flex;
          justify-content: center;
          /* Pull the pill UP so its top half overlaps the illustration bottom.
             The card's overflow:hidden clips the pill's bottom border. */
          margin-top: -28px;
          margin-bottom: 0;
        }

        /* ── Icon pill ── */
        .hiw-icon-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.55rem;
          background: #ffffff;
          border: 4px solid #1a6b3c;
          border-radius: 999px;
          padding: 0.5rem 2.8rem 0.5rem 0.6rem;
          white-space: nowrap;
          box-shadow: 0 2px 10px rgba(0,0,0,0.10);
          min-width: 70%;
          justify-content: center;
        }

        .hiw-icon-wrap {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          background: #f0f7f0;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .hiw-pill-label {
          font-family: BatangasBold, sans-serif;
          font-weight: 700;
          font-size: 1.2rem;
          color: #1a6b3c;
          margin: 0;
        }

        /* ── Text bottom half ── */
        .hiw-text {
          padding: 1.5rem 2rem 2.5rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.75rem;
          flex: 1;
        }

        .hiw-step-label {
          font-family: BatangasBold, sans-serif;
          font-weight: 700;
          font-size: 0.92rem;
          color: #1a6b3c;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          margin: 0;
        }

        .hiw-sentence {
          font-family: BatangasBold, sans-serif;
          font-weight: 700;
          font-size: clamp(1.08rem, 1.3vw, 1.22rem);
          color: #1a3a22;
          text-align: center;
          line-height: 1.8;
          margin: 0;
        }

        /* ── Grid rows ── */
        .hiw-row {
          display: grid;
          gap: 2rem;
          align-items: stretch;
          margin-bottom: 2rem;
        }

        .hiw-row-3 {
          grid-template-columns: repeat(3, 1fr);
        }

        .hiw-row-2 {
          grid-template-columns: repeat(3, 1fr);
        }
        .hiw-row-2 > *:first-child { grid-column: 1 / 2; }
        .hiw-row-2 > *:last-child  { grid-column: 2 / 3; }

        /* ── Tablet ── */
        @media (min-width: 641px) and (max-width: 900px) {
          .hiw-row-3,
          .hiw-row-2 {
            grid-template-columns: repeat(2, 1fr) !important;
          }
          .hiw-row-2 > *:first-child,
          .hiw-row-2 > *:last-child {
            grid-column: auto;
          }
        }

        /* ── Mobile ── */
        @media (max-width: 640px) {
          .hiw-row-3,
          .hiw-row-2 {
            grid-template-columns: 1fr !important;
          }
          .hiw-row-2 > *:first-child,
          .hiw-row-2 > *:last-child {
            grid-column: auto;
          }
        }
      `}</style>
    </section>
  );
}