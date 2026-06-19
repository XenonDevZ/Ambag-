'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

const featureGroups = [
  {
    cards: [
      {
        title: 'User Profile System',
        items: [
          { text: 'SDG interest display' },
          { text: 'Contribution points tracker' },
          { text: 'Status tier & badges' },
          { text: 'Activity and participation breakdown' },
          { text: 'Verified user badge' },
        ],
      },
      {
        title: 'Feed & Discovery',
        items: [
          { text: 'Personalized content feed' },
          { text: 'Daily tasks & missions (auto-refresh every 24 hrs)' },
          { text: 'Community posts (students & organizations)' },
          { text: 'Trending SDG activities (hashtags)' },
          { text: 'Community challenges' },
        ],
      },
      {
        title: 'Content Creation',
        items: [
          { text: 'Text posts' },
          { text: 'Photo posts' },
          { text: 'Video posts (short-form)' },
          { text: 'Story updates' },
          { text: 'SDG tagging for every post' },
        ],
      },
    ],
  },
  {
    cards: [
      {
        title: 'Task & Action System',
        items: [
          { text: 'Easy, medium, and verified tasks' },
          { text: 'Proof submission for completed actions' },
          { text: 'Task expiration system' },
          { text: 'AI-recommended tasks' },
        ],
      },
      {
        title: 'Engagement System',
        items: [
          { text: 'Like, comment, share features' },
          { text: '"Do This Too" (action replication feature)' },
          { text: 'External social media sharing' },
          { text: 'Visibility-driven engagement rewards' },
        ],
      },
      {
        title: 'Gamification & Rewards',
        items: [
          { text: 'Contribution Points (CP) system' },
          {
            text: 'Multiple point categories:',
            sub: ['Content creation', 'Task completion', 'Social engagement', 'Streak bonuses', 'Daily, weekly, monthly rewards'],
          },
          { text: 'Unlockable perks and customizations' },
        ],
      },
      {
        title: 'Status Tier System',
        items: [
          { text: 'Rising Star → Contributor → Advocate → Ambassador → Catalyst' },
          {
            text: 'Unlockable:',
            sub: ['Badges', 'Profile customizations', 'Certifications', 'Partnership perks'],
          },
        ],
      },
    ],
  },
  {
    cards: [
      {
        title: 'Leaderboard System',
        items: [
          { text: 'Individual rankings (Top contributors)' },
          { text: 'Campus-based leaderboard' },
          { text: 'Weekly and monthly rankings' },
          { text: 'SDG-specific rankings' },
        ],
      },
      {
        title: 'Social & Sharing Features',
        items: [
          { text: 'Web share API integration' },
          { text: 'Deep linking' },
          { text: 'Cross-platform content sharing' },
        ],
      },
      {
        title: 'Gamification & Rewards',
        items: [
          { text: 'Contribution Points (CP) system' },
          {
            text: 'Multiple point categories:',
            sub: ['Content creation', 'Task completion', 'Social engagement', 'Streak bonuses', 'Daily, weekly, monthly rewards'],
          },
          { text: 'Unlockable perks and customizations' },
        ],
      },
    ],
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
      { threshold: 0.1 }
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

// ── Identical TiltCard from HowItWorksComponent ──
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
          borderRadius: '12px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function FeaturesComponent() {
  const [current, setCurrent] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [direction, setDirection] = useState('right');

  const total = featureGroups.length;

  const navigate = (dir, targetIndex = null) => {
    if (animating) return;
    setDirection(dir);
    setAnimating(true);
    setTimeout(() => {
      if (targetIndex !== null) {
        setCurrent(targetIndex);
      } else {
        setCurrent((c) =>
          dir === 'right' ? (c + 1) % total : (c - 1 + total) % total
        );
      }
      setAnimating(false);
    }, 300);
  };

  const prev = () => navigate('left');
  const next = () => navigate('right');

  const group = featureGroups[current];

  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        paddingTop: '5rem',
        paddingBottom: 0,
      }}
    >
      {/* Texture overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          opacity: 0.05,
          pointerEvents: 'none',
        }}
      >
        <Image
          src="/assets/images/bg_image_texture.png"
          alt=""
          fill
          className="object-cover object-center"
          aria-hidden="true"
        />
      </div>

      {/* Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '0 2rem',
          paddingBottom: '6rem',
        }}
      >
        {/* Header banner */}
        <AnimatedCard delay={0}>
          <div
            style={{
              backgroundColor: '#1a6b3c',
              borderRadius: '10px',
              padding: '1.25rem 2rem',
              marginBottom: '2.5rem',
            }}
          >
            <h2
              style={{
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: 'clamp(2.2rem, 4vw, 3rem)',
                color: '#ffffff',
                margin: 0,
              }}
            >
              Features
            </h2>
          </div>
        </AnimatedCard>

        {/* Carousel wrapper */}
        <AnimatedCard delay={150}>
          <div style={{ position: 'relative', padding: '0 2.5rem' }}>
            {/* Left arrow */}
            <button
              onClick={prev}
              aria-label="Previous features"
              style={{
                position: 'absolute',
                left: 0,
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 2,
                background: 'none',
                border: 'none',
                cursor: animating ? 'default' : 'pointer',
                color: '#1a6b3c',
                fontSize: '3rem',
                fontWeight: 700,
                lineHeight: 1,
                padding: '0.25rem',
                userSelect: 'none',
                opacity: animating ? 0.3 : 1,
                transition: 'opacity 0.2s',
              }}
            >
              ‹
            </button>

            {/* Clip container */}
            <div style={{ padding: '1rem 0' }}>
              <div
                className="features-slide"
                style={{
                  opacity: animating ? 0 : 1,
                  transform: animating
                    ? `translateX(${direction === 'right' ? '-40px' : '40px'})`
                    : 'translateX(0)',
                  transition: 'opacity 0.3s ease, transform 0.3s ease',
                  gridTemplateColumns: `repeat(${group.cards.length}, 1fr)`,
                }}
              >
                {group.cards.map((card, i) => (
                  // ── Wrap each card in TiltCard ──
                  <TiltCard key={i}>
                    <div
                      style={{
                        border: '2px solid #1a6b3c',
                        borderRadius: '12px',
                        padding: '1.75rem 1.5rem',
                        backgroundColor: '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        height: '100%',
                        boxSizing: 'border-box',
                      }}
                    >
                      <h3
                        style={{
                          fontFamily: 'BatangasBold, sans-serif',
                          fontWeight: 700,
                          fontSize: 'clamp(1.1rem, 1.5vw, 1.25rem)',
                          color: '#1a6b3c',
                          textAlign: 'center',
                          margin: '0 0 1.1rem 0',
                          lineHeight: 1.35,
                        }}
                      >
                        {card.title}
                      </h3>
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: '1.25rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.4rem',
                          flex: 1,
                        }}
                      >
                        {card.items.map((item, j) => (
                          <li
                            key={j}
                            style={{
                              fontFamily: 'BatangasBold, sans-serif',
                              fontWeight: 700,
                              fontSize: 'clamp(0.85rem, 1.1vw, 0.98rem)',
                              color: '#222222',
                              lineHeight: 1.55,
                            }}
                          >
                            {item.text}
                            {item.sub && item.sub.length > 0 && (
                              <ul
                                style={{
                                  marginTop: '0.25rem',
                                  paddingLeft: '1.1rem',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.2rem',
                                }}
                              >
                                {item.sub.map((s, k) => (
                                  <li
                                    key={k}
                                    style={{
                                      fontFamily: 'BatangasBold, sans-serif',
                                      fontWeight: 700,
                                      fontSize: 'clamp(0.8rem, 1vw, 0.92rem)',
                                      color: '#444444',
                                      lineHeight: 1.5,
                                      listStyleType: 'circle',
                                    }}
                                  >
                                    {s}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </TiltCard>
                ))}
              </div>
            </div>

            {/* Right arrow */}
            <button
              onClick={next}
              aria-label="Next features"
              style={{
                position: 'absolute',
                right: 0,
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 2,
                background: 'none',
                border: 'none',
                cursor: animating ? 'default' : 'pointer',
                color: '#1a6b3c',
                fontSize: '3rem',
                fontWeight: 700,
                lineHeight: 1,
                padding: '0.25rem',
                userSelect: 'none',
                opacity: animating ? 0.3 : 1,
                transition: 'opacity 0.2s',
              }}
            >
              ›
            </button>
          </div>
        </AnimatedCard>

        {/* Dot indicators */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '0.6rem',
            marginTop: '2rem',
          }}
        >
          {featureGroups.map((_, i) => (
            <button
              key={i}
              onClick={() => {
                if (animating || i === current) return;
                navigate(i > current ? 'right' : 'left', i);
              }}
              aria-label={`Go to feature group ${i + 1}`}
              style={{
                width: i === current ? '28px' : '12px',
                height: '12px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: i === current ? '#1a6b3c' : '#b0c8b0',
                transition: 'all 0.2s',
                padding: 0,
              }}
            />
          ))}
        </div>
      </div>

      {/* ── V-shape triangle transition INTO dark team section ── */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '90px',
          backgroundColor: '#ffffff',
          flexShrink: 0,
          lineHeight: 0,
          fontSize: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            width: '50%',
            height: '90px',
            background: '#1a1a1a',
            clipPath: 'polygon(0 100%, 100% 100%, 0 0)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: '50%',
            height: '90px',
            background: '#1a1a1a',
            clipPath: 'polygon(100% 100%, 0 100%, 100% 0)',
          }}
        />
      </div>

      <style>{`
        .features-slide {
          display: grid;
          gap: 1.5rem;
          align-items: stretch;
        }
        @media (min-width: 641px) and (max-width: 960px) {
          .features-slide {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
        @media (max-width: 640px) {
          .features-slide {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </section>
  );
}