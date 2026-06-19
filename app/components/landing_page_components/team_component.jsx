'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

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

function AnimatedSection({ children, delay = 0 }) {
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
        transition: `opacity 0.7s ease ${delay}ms, transform 0.7s ease ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

function CapsuleCard({ member }) {
  const [hovered, setHovered] = useState(false);

  const handleClick = () => {
    if (window.matchMedia('(max-width: 700px)').matches && !hovered) {
      setHovered(true);
    } else {
      window.open(member.linkedin, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: hovered ? '260px' : '90px',
        height: '420px',
        borderRadius: hovered ? '28px' : '999px',
        backgroundColor: member.color,
        border: `3px solid ${member.accentColor}`,
        overflow: 'hidden',
        transition: 'width 0.5s cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 0.4s ease, box-shadow 0.3s ease',
        cursor: 'pointer',
        flexShrink: 0,
        position: 'relative',
        boxShadow: hovered
          ? `0 20px 60px rgba(0,0,0,0.5), 0 0 30px ${member.accentColor}55`
          : '0 4px 20px rgba(0,0,0,0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Collapsed state */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: hovered ? 0 : 1,
          transition: 'opacity 0.25s ease',
          padding: '1rem 0',
        }}
      >
        <VerticalText text={member.role} />
      </div>

      {/* Expanded state */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          opacity: hovered ? 1 : 0,
          transition: 'opacity 0.35s ease 0.15s',
          padding: '0 0 2rem 0',
          width: '260px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: '110px',
            overflow: 'hidden',
            borderRadius: '25px 25px 0 0',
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
          {/* Faded bottom gradient overlay — creating the blending effect */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '180px', // INCREASED HEIGHT FROM 60px TO 180px FOR DEEPER BLEND
              background: `linear-gradient(to bottom, transparent, ${member.color})`,
            }}
          />
        </div>

        <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1rem' }}>
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '0.95rem',
              color: '#ffffff',
              margin: '0 0 0.3rem 0',
              textShadow: '0 2px 8px rgba(0,0,0,0.6)',
              lineHeight: 1.2,
            }}
          >
            {member.name}
          </p>
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '0.75rem',
              color: '#ffffff',
              margin: 0,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              textShadow: '0 1px 4px rgba(0,0,0,0.5)',
              opacity: 0.9,
            }}
          >
            {member.role}
          </p>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          inset: '3px',
          borderRadius: hovered ? '26px' : '999px',
          border: `1px solid ${member.accentColor}33`,
          pointerEvents: 'none',
          transition: 'opacity 0.3s',
          opacity: hovered ? 1 : 0,
        }}
      />
    </div>
  );
}

export default function TeamComponent() {
  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#1a1a1a',
        overflow: 'hidden',
        paddingTop: '5rem',
        paddingBottom: '6rem',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '0 2rem',
        }}
      >
        <AnimatedSection delay={0}>
          <h2
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(2.2rem, 4vw, 3.2rem)',
              color: '#ffffff',
              textAlign: 'center',
              margin: '0 0 0.5rem 0',
            }}
          >
            Meet our Team
          </h2>
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '1rem',
              color: '#4cde4c',
              textAlign: 'center',
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              margin: '0 0 4rem 0',
            }}
          >
            Impact Collective
          </p>
        </AnimatedSection>

        <AnimatedSection delay={200}>
          <div className="team-scroll-outer">
            <div className="team-scroll-inner">
              {team.map((member, i) => (
                <div key={i} className="team-snap-item">
                  <CapsuleCard member={member} />
                </div>
              ))}
            </div>
          </div>
        </AnimatedSection>

        <AnimatedSection delay={400}>
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '0.8rem',
              color: 'rgba(255,255,255,0.3)',
              textAlign: 'center',
              marginTop: '2.5rem',
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
            }}
          >
            <span className="team-hint-desktop">Hover to meet the team</span>
            <span className="team-hint-mobile">Tap once to expand • Tap again for LinkedIn</span>
          </p>
        </AnimatedSection>

        <style>{`
          .team-scroll-outer {
            overflow-x: auto;
            overflow-y: visible;
            scrollbar-width: none;
            -ms-overflow-style: none;
            margin-left: -2rem;
            margin-right: -2rem;
            padding-left: 2rem;
            padding-right: 2rem;
          }
          .team-scroll-outer::-webkit-scrollbar { display: none; }
          .team-scroll-inner {
            display: flex;
            gap: 1.25rem;
            width: max-content;
            min-width: 100%;
            justify-content: center;
          }
          .team-snap-item { flex-shrink: 0; }
          .team-hint-mobile { display: none; }
          .team-hint-desktop { display: inline; }

          @media (max-width: 700px) {
            .team-hint-mobile { display: inline; }
            .team-hint-desktop { display: none; }
            .team-scroll-inner { justify-content: flex-start; }
          }
        `}</style>
      </div>
    </section>
  );
}