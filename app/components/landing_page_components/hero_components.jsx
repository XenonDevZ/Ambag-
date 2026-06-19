'use client';

import Image from 'next/image';
import { Inter } from 'next/font/google';
import { useRef, useState } from 'react';

const inter = Inter({ subsets: ['latin'] });

const cards = [
  {
    key: 'connect',
    label: 'Connect',
    icon: '/assets/icons/com_contributions_icon.png',
    color: '#f5c542',
    border: 'rgba(245,197,66,0.55)',
    glow: 'rgba(245,197,66,0.25)',
    iconFilter: 'brightness(0) saturate(100%) invert(82%) sepia(61%) saturate(600%) hue-rotate(6deg) brightness(103%) contrast(97%)',
  },
  {
    key: 'act',
    label: 'Act',
    icon: '/assets/icons/action_icon.png',
    color: '#5b9bd5',
    border: 'rgba(91,155,213,0.55)',
    glow: 'rgba(91,155,213,0.22)',
    iconFilter: 'brightness(0) saturate(100%) invert(57%) sepia(37%) saturate(600%) hue-rotate(182deg) brightness(97%) contrast(92%)',
  },
  {
    key: 'share',
    label: 'Share',
    icon: '/assets/icons/share_icon.png',
    color: '#e53935',
    border: 'rgba(229,57,53,0.55)',
    glow: 'rgba(229,57,53,0.22)',
    iconFilter: 'brightness(0) saturate(100%) invert(24%) sepia(90%) saturate(1200%) hue-rotate(344deg) brightness(102%) contrast(96%)',
  },
  {
    key: 'earn',
    label: 'Earn',
    icon: null,
    color: '#2ecc71',
    border: 'rgba(46,204,113,0.55)',
    glow: 'rgba(46,204,113,0.22)',
    iconFilter: null,
  },
];

const EarnIcon = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <text x="2" y="19" fontSize="20" fontWeight="700" fill="#2ecc71" fontFamily="Arial">$</text>
  </svg>
);

function TiltCard({ children, glowColor }) {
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
    const ry = ((x - cx) / cx) * 14;
    const rx = -((y - cy) / cy) * 14;
    setTilt({ rx, ry });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
    setHovered(false);
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '900px', height: '100%' }}
    >
      <div
        style={{
          height: '100%',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${hovered ? 'scale(1.04)' : 'scale(1)'}`,
          transition: hovered ? 'transform 0.1s ease' : 'transform 0.5s ease',
          transformStyle: 'preserve-3d',
          boxShadow: hovered
            ? `0 0 22px ${glowColor}, 0 18px 44px rgba(0,0,0,0.55), 0 4px 16px rgba(0,0,0,0.35)`
            : `0 0 8px ${glowColor}, 0 4px 18px rgba(0,0,0,0.4)`,
          borderRadius: '16px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function HeroComponent({ scrollProgress = 0, onOpenLogin }) {
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
  const fadeThreshold = isMobile ? 0.08 : 0.18;
  const fadeOut = Math.max(0, 1 - scrollProgress / fadeThreshold);
  const scrollHintOpacity = Math.max(0, 1 - scrollProgress / 0.04);

  return (
    <>
      <style>{`
        @font-face {
          font-family: 'BatangasBold';
          src: url('/assets/font/Batangas Bold 700.woff2') format('woff2');
          font-weight: 700;
          font-style: normal;
        }
        .hero-wrapper {
          position: fixed;
          inset: 0;
          z-index: 5;
          pointer-events: none;
          display: flex;
          flex-direction: column;
          will-change: opacity, transform;
        }
        .hero-navbar {
          padding: 22px 32px;
          pointer-events: auto;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          gap: 20px;
        }
        .hero-logo {
          position: relative;
          width: 170px;
          height: 54px;
          filter: drop-shadow(0 2px 10px rgba(0,0,0,0.45));
        }
        .get-started-btn {
          background: #2d7a1f;
          color: #fff;
          border: none;
          border-radius: 999px;
          padding: 0.72rem 2rem;
          font-family: Inter, sans-serif;
          font-weight: 700;
          font-size: 1rem;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
          box-shadow:
            0 0 18px rgba(46,204,113,0.55),
            0 0 40px rgba(46,204,113,0.28),
            0 4px 18px rgba(45,122,31,0.45);
          pointer-events: auto;
          white-space: nowrap;
          flex-shrink: 0;
          position: relative;
        }
        .get-started-btn::before {
          content: '';
          position: absolute;
          inset: -3px;
          border-radius: 999px;
          background: radial-gradient(ellipse at center, rgba(46,204,113,0.22) 0%, transparent 70%);
          pointer-events: none;
          z-index: -1;
        }
        .get-started-btn:hover {
          transform: scale(1.06);
          box-shadow:
            0 0 26px rgba(46,204,113,0.70),
            0 0 55px rgba(46,204,113,0.38),
            0 6px 24px rgba(45,122,31,0.55);
        }

        /* ── Hero content layout ── */
        .hero-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          padding: 0 40px 80px;
        }
        .hero-title-img {
          position: relative;
          width: clamp(300px, 44vw, 620px);
          aspect-ratio: 570 / 320;
          flex-shrink: 0;
          margin-bottom: 0;
        }
        .hero-subtitle {
          font-size: clamp(13px, 1.3vw, 15px);
          font-weight: 400;
          color: rgba(255,255,255,0.85);
          line-height: 1.65;
          margin: 0;
          letter-spacing: 0.01em;
          width: clamp(300px, 44vw, 620px);
          padding-left: 37px;
          text-align: left;
          margin-top: -2px;
        }

        /* ── Action cards grid ── */
        .hero-actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-top: 22px;
          padding-left: 37px;
          width: clamp(280px, 40vw, 540px);
          pointer-events: auto;
        }

        /* ── Individual card ── */
        .action-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 8px 6px 6px;
          background: rgba(10, 12, 20, 0.84);
          border-radius: 12px;
          border: 1.5px solid var(--card-border);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          cursor: default;
          min-height: 58px;
          height: 100%;
          box-sizing: border-box;
        }

        .action-card-icon {
          position: relative;
          width: 28px;
          height: 28px;
          flex-shrink: 0;
        }

        .action-card-label {
          font-size: clamp(12px, 1.2vw, 14px);
          font-weight: 700;
          color: var(--card-color);
          letter-spacing: 0.02em;
          line-height: 1;
          font-family: BatangasBold, sans-serif;
        }

        /* ── Scroll down hint ── */
        .scroll-hint {
          position: fixed;
          bottom: 32px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 6;
          pointer-events: none;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          transition: none;
        }
        .scroll-hint-label {
          font-family: Inter, sans-serif;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          color: #ffffff;
          white-space: nowrap;
          text-shadow: 0 1px 8px rgba(0,0,0,0.8);
        }
        .scroll-hint-arrow {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
        }
        .scroll-hint-arrow span {
          display: block;
          width: 2px;
          background: #ffffff;
          border-radius: 1px;
          animation: scrollArrowFade 1.6s ease-in-out infinite;
        }
        .scroll-hint-arrow span:nth-child(1) { height: 8px; animation-delay: 0s; }
        .scroll-hint-arrow span:nth-child(2) { height: 8px; animation-delay: 0.18s; }
        .scroll-hint-arrow span:nth-child(3) { height: 8px; animation-delay: 0.36s; }
        .scroll-hint-chevron {
          width: 12px;
          height: 12px;
          border-right: 2px solid #ffffff;
          border-bottom: 2px solid #ffffff;
          transform: rotate(45deg);
          margin-top: 1px;
          animation: scrollArrowFade 1.6s ease-in-out infinite;
          animation-delay: 0.5s;
        }
        @keyframes scrollArrowFade {
          0%, 100% { opacity: 0.25; }
          50%       { opacity: 0.85; }
        }

        /* ── Tablet ── */
        @media (max-width: 768px) {
          .hero-navbar { padding: 16px 18px; gap: 14px; }
          .hero-logo { width: 130px; height: 42px; }
          .get-started-btn { padding: 0.6rem 1.4rem; font-size: 0.88rem; }
          .hero-content {
            flex: 1;
            align-items: center;
            justify-content: flex-start;
            padding: 16px 20px 0;
            max-width: 100%;
          }
          .hero-title-img { width: clamp(260px, 88vw, 420px); aspect-ratio: 570 / 320; margin-bottom: 0; }
          .hero-subtitle {
            width: clamp(220px, 78vw, 380px);
            padding-left: 0;
            margin-top: 6px;
            font-size: 13px;
            line-height: 1.6;
            text-align: center;
            align-self: center;
          }
          .hero-actions {
            padding-left: 0;
            width: clamp(240px, 65vw, 380px);
            gap: 8px;
            margin-top: 16px;
            align-self: center;
          }
          .action-card { padding: 6px 5px 4px; min-height: 50px; gap: 3px; border-radius: 10px; }
          .action-card-icon { width: 24px; height: 24px; }
          .action-card-label { font-size: 11px; }
          .scroll-hint { bottom: 24px; }
        }

        /* ── Mobile ── */
        @media (max-width: 480px) {
          .hero-navbar { padding: 12px 14px; }
          .hero-logo { width: 112px; height: 36px; }
          .get-started-btn { padding: 0.5rem 1.2rem; font-size: 0.82rem; }
          .hero-content { padding: 12px 16px 0; }
          .hero-title-img { width: clamp(230px, 92vw, 340px); }
          .hero-subtitle { width: clamp(190px, 80vw, 300px); font-size: 12.5px; margin-top: 4px; }
          .hero-actions { width: clamp(200px, 75vw, 300px); gap: 6px; margin-top: 14px; }
          .action-card { padding: 5px 4px 3px; min-height: 45px; gap: 2px; border-radius: 8px; }
          .action-card-icon { width: 22px; height: 22px; }
          .action-card-label { font-size: 10px; }
        }
      `}</style>

      {/* ── Main hero content ─────────────────────────────────────────────── */}
      <div
        className="hero-wrapper"
        style={{
          opacity: fadeOut,
          transform: `translateY(${(1 - fadeOut) * -40}px)`,
          transition: 'none',
        }}
      >
        <nav className="hero-navbar">
          <div className="hero-logo">
            <Image
              src="/assets/logos/ambag_plus_logo.png"
              alt="Ambag+ Logo"
              fill
              priority
              style={{ objectFit: 'contain', objectPosition: 'left center' }}
            />
          </div>
          <button
            className={`get-started-btn ${inter.className}`}
            onClick={onOpenLogin}
          >
            Get Started →
          </button>
        </nav>

        <div className="hero-content">
          <div className="hero-title-img">
            <Image
              src="/assets/images/hero_txt_img.png"
              alt="One Platform. One Mission. Real Impact"
              fill
              priority
              style={{ objectFit: 'contain', objectPosition: 'left top' }}
            />
          </div>

          <p className={`hero-subtitle ${inter.className}`}>
            A community-driven platform empowering users to share content, gain
            recognition, and support the Sustainable Development Goals together.
          </p>

          <div className="hero-actions">
            {cards.map(({ key, label, icon, color, border, glow, iconFilter }) => (
              <TiltCard key={key} glowColor={glow}>
                <div
                  className="action-card"
                  style={{ '--card-color': color, '--card-border': border }}
                >
                  {icon ? (
                    <div className="action-card-icon">
                      <Image
                        src={icon}
                        alt={label}
                        fill
                        style={{ objectFit: 'contain', filter: iconFilter ?? 'none' }}
                      />
                    </div>
                  ) : (
                    <EarnIcon size={28} />
                  )}
                  <span className={`action-card-label ${inter.className}`}>{label}</span>
                </div>
              </TiltCard>
            ))}
          </div>
        </div>
      </div>

      {/* ── Scroll down hint ─────────────────────────────────────────────────── */}
      <div
        className="scroll-hint"
        style={{ opacity: scrollHintOpacity }}
      >
        <span className={`scroll-hint-label ${inter.className}`}>Scroll down for more</span>
        <div className="scroll-hint-arrow">
          <span />
          <span />
          <span />
        </div>
        <div className="scroll-hint-chevron" />
      </div>
    </>
  );
}