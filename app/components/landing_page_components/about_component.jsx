'use client';

import Image from 'next/image';

export default function AboutComponent() {
  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        paddingTop: '5rem',
        paddingBottom: '5.5rem',
      }}
    >
      {/* Texture overlay at 10% opacity */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          opacity: 0.05,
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
      <div style={{ position: 'relative', zIndex: 1, maxWidth: '1100px', margin: '0 auto', padding: '0 1.5rem' }}>

        {/* Title */}
        <h2
          style={{
            fontFamily: 'BatangasBold, sans-serif',
            fontWeight: 700,
            fontSize: 'clamp(2.5rem, 5vw, 3.8rem)',
            color: '#1a6b3c',
            textAlign: 'center',
            marginBottom: '0.4rem',
            marginTop: 0,
          }}
        >
          About
        </h2>

        {/* Green underline */}
        <div
          style={{
            width: '100%',
            height: '4px',
            backgroundColor: '#2d7a2d',
            marginBottom: '3rem',
          }}
        />

        {/* Two-column content */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '2.5rem',
            alignItems: 'start',
          }}
          className="about-grid"
        >
          {/* Left card — dark green box */}
          <div
            style={{
              backgroundColor: '#2d7a2d',
              borderRadius: '12px',
              padding: '2.5rem 2.25rem',
            }}
          >
            <p
              style={{
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: 'clamp(1.05rem, 1.6vw, 1.25rem)',
                lineHeight: 1.7,
                color: '#FFFFFF',
                textAlign: 'center',
                margin: 0,
              }}
            >
              Ambag+ is a scalable digital platform designed to increase citizen
              participation in the United Nations Sustainable Development Goals
              (SDGs) through simple, everyday actions. The system transforms
              small individual contributions into measurable, collective impact
              by integrating social interaction, gamification, and
              community-based competition.
            </p>
          </div>

          {/* Right — plain text */}
          <div>
            <p
              style={{
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: 'clamp(1.05rem, 1.6vw, 1.25rem)',
                lineHeight: 1.7,
                color: 'black',
                textAlign: 'center',
                margin: 0,
              }}
            >
              The platform operates by allowing users to complete SDG-related
              tasks, submit proof of participation, and earn points that
              contribute to both individual rankings and institutional scores.
              Through leaderboards, rewards, and social sharing, Ambag+
              encourages sustained engagement and promotes a culture of
              contribution. The system is designed to scale from a single campus
              environment to broader national and global adoption.
            </p>
          </div>
        </div>
      </div>

      {/* Responsive styles */}
      <style>{`
        @media (max-width: 640px) {
          .about-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </section>
  );
}