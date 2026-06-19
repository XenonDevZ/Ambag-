'use client';

export default function SDGComponent() {
  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        backgroundColor: '#303030',
        overflow: 'hidden',
        paddingBottom: '6rem',
      }}
    >
      {/* Inverted triangle transition from white About section */}
      <div style={{ width: '100%', lineHeight: 0, position: 'relative', zIndex: 1 }}>
        <svg
          viewBox="0 0 1440 80"
          xmlns="http://www.w3.org/2000/svg"
          style={{ display: 'block', width: '100%' }}
          preserveAspectRatio="none"
        >
          <polygon points="0,0 1440,0 720,80" fill="#ffffff" />
        </svg>
      </div>

      {/* Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '4rem 2rem 0',
        }}
      >
        <h2
          style={{
            fontFamily: 'BatangasBold, sans-serif',
            fontWeight: 700,
            fontSize: 'clamp(2.2rem, 4vw, 3.2rem)',
            color: '#ffffff',
            margin: '0 0 2rem 0',
          }}
        >
          Sustainable Development Goals
        </h2>

        <div className="sdg-video-grid">
          {/* YouTube embed */}
          <div
            style={{
              borderRadius: '10px',
              overflow: 'hidden',
              aspectRatio: '16/9',
              width: '100%',
              position: 'relative',
            }}
          >
            <iframe
              src="https://www.youtube.com/embed/0XTBYMfZyrM"
              title="Do you know all 17 SDGs?"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                border: 'none',
              }}
            />
          </div>

          {/* Description + Learn More */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
            <p
              style={{
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: 'clamp(1rem, 1.3vw, 1.15rem)',
                color: '#ffffff',
                lineHeight: 1.8,
                margin: 0,
              }}
            >
              The Sustainable Development Goals (SDGs), or Global Goals, are a
              universal 2030 call to action by the United Nations to end
              poverty, protect the planet, and ensure peace and prosperity for
              all. Adopted in 2015, the 17 goals address interconnected global
              challenges— including inequality, climate change, and health—by
              balancing social, economic, and environmental sustainability.
            </p>

            {/* Learn More button */}
            <div>
              <a
                href="https://sdgs.un.org/goals"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  backgroundColor: '#2d7a2d',
                  border: '2px solid #2d7a2d',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontFamily: 'BatangasBold, sans-serif',
                  fontWeight: 700,
                  fontSize: '1rem',
                  padding: '0.65rem 1.5rem',
                  textDecoration: 'none',
                  letterSpacing: '0.02em',
                  transition: 'background-color 0.2s, border-color 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#1a5c1a';
                  e.currentTarget.style.borderColor = '#1a5c1a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#2d7a2d';
                  e.currentTarget.style.borderColor = '#2d7a2d';
                }}
              >
                Learn More →
              </a>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .sdg-video-grid {
          display: grid;
          grid-template-columns: 1fr 300px;
          gap: 3rem;
          align-items: start;
        }

        @media (min-width: 641px) and (max-width: 900px) {
          .sdg-video-grid {
            grid-template-columns: 1fr;
            gap: 2rem;
          }
        }

        @media (max-width: 640px) {
          .sdg-video-grid {
            grid-template-columns: 1fr;
            gap: 1.5rem;
          }
        }
      `}</style>
    </section>
  );
}