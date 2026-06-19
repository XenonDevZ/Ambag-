'use client';

import { useState, useEffect } from 'react';

// ── 17 SDG colors mapped one-to-one to each NU campus ────────────────────────
const SDG_COLORS = [
  '#E5243B', '#DDA63A', '#4C9F38', '#C5192D', '#FF3A21',
  '#26BDE2', '#FCC30B', '#A21942', '#FD6925', '#DD1367',
  '#FD9D24', '#BF8B2E', '#3F7E44', '#0A97D9', '#56C02B',
  '#00689D', '#19486A',
];

const BADGE_STYLE = {
  1: { background: '#fef3c7', color: '#d97706', border: '1.5px solid #fcd34d' },
  2: { background: '#f1f5f9', color: '#64748b', border: '1.5px solid #cbd5e1' },
  3: { background: '#fdf2f8', color: '#db2777', border: '1.5px solid #f9a8d4' },
};
const DEFAULT_BADGE = { background: '#f1f5f9', color: '#64748b', border: '1.5px solid #e2e8f0' };

// ─────────────────────────────────────────────────────────────────────────────
// SOURCE OF TRUTH
// NU Manila = sum of all 50 NU_MANILA_STUDENTS from feed_page leaderboard.
// All other campuses = verbatim from CAMPUS_DATA_RAW in feed_page leaderboard.
// These values exactly match what is displayed in the feed page leaderboard UI:
//   NU Manila:          99,844 CP  (verified: sum of 50 students)
//   NU Laguna:          31,510 CP
//   NU Baliwag:         26,900 CP
//   NU Fairview:        22,150 CP
//   NU MOA:             18,040 CP
//   NU Lipa:            13,400 CP
//   NU Dasmariñas:       9,600 CP
//   NU Clark:            8,750 CP
//   NU East Ortigas:     7,320 CP
//   NU Bacolod:          6,180 CP
//   NU Cebu:             5,040 CP
//   NU Las Piñas:        3,900 CP
//   NU Nazareth School:  2,210 CP
// ─────────────────────────────────────────────────────────────────────────────
const NU_MANILA_STUDENTS_PTS = [
  9800, 8540, 7920, 6350, 5870, 5410, 4990, 4620, 4210, 3870,
  3540, 3210, 2980, 2750, 2510, 2290, 2070, 1860, 1640, 1420,
  1300, 1190, 1080,  980,  890,  810,  740,  680,  620,  570,
   520,  480,  440,  400,  370,  340,  310,  285,  260,  238,
   218,  200,  184,  169,  155,  140,  126,  113,   99,   87,
];
const NU_MANILA_TOTAL = NU_MANILA_STUDENTS_PTS.reduce((s, p) => s + p, 0); // = 99,844

const MOCK_DATA = [
  { campus: 'NU Manila',          points: NU_MANILA_TOTAL }, // 99,844
  { campus: 'NU Laguna',          points: 31510 },
  { campus: 'NU Baliwag',         points: 26900 },
  { campus: 'NU Fairview',        points: 22150 },
  { campus: 'NU MOA',             points: 18040 },
  { campus: 'NU Lipa',            points: 13400 },
  { campus: 'NU Dasmariñas',      points:  9600 },
  { campus: 'NU Clark',           points:  8750 },
  { campus: 'NU East Ortigas',    points:  7320 },
  { campus: 'NU Bacolod',         points:  6180 },
  { campus: 'NU Cebu',            points:  5040 },
  { campus: 'NU Las Piñas',       points:  3900 },
  { campus: 'NU Nazareth School', points:  2210 },
];

function formatPoints(n) { return n.toLocaleString(); }

// ── SVG Pie Chart ─────────────────────────────────────────────────────────────
function PieChart({ data }) {
  const total = data.reduce((s, d) => s + d.points, 0);
  const cx = 90, cy = 90, r = 80;
  const [hovered, setHovered] = useState(null);

  let cumAngle = -Math.PI / 2;
  const slices = data.map((entry, i) => {
    const pct        = entry.points / total;
    const angle      = pct * 2 * Math.PI;
    const startAngle = cumAngle;
    cumAngle        += angle;
    const endAngle   = cumAngle;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc  = angle > Math.PI ? 1 : 0;
    const midAngle  = startAngle + angle / 2;
    const labelR    = r * 0.65;
    const lx        = cx + labelR * Math.cos(midAngle);
    const ly        = cy + labelR * Math.sin(midAngle);
    const d = [
      `M ${cx} ${cy}`,
      `L ${x1} ${y1}`,
      `A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`,
      'Z',
    ].join(' ');
    return { d, color: SDG_COLORS[i % SDG_COLORS.length], pct, lx, ly, campus: entry.campus, points: entry.points, i };
  });

  return (
    <div style={{ position: 'relative', width: '180px', height: '180px', flexShrink: 0 }}>
      <svg width="180" height="180" viewBox="0 0 180 180" style={{ overflow: 'visible' }}>
        {slices.map((slice) => {
          const isHovered = hovered === slice.i;
          return (
            <g key={slice.i}>
              <path
                d={slice.d}
                fill={slice.color}
                stroke="#ffffff"
                strokeWidth="1.5"
                style={{
                  transformOrigin: `${cx}px ${cy}px`,
                  transform:  isHovered ? 'scale(1.06)' : 'scale(1)',
                  transition: 'transform 0.2s ease-out',
                  cursor:     'pointer',
                  filter:     isHovered ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.25))' : 'none',
                }}
                onMouseEnter={() => setHovered(slice.i)}
                onMouseLeave={() => setHovered(null)}
              />
              {slice.pct > 0.05 && (
                <text
                  x={slice.lx} y={slice.ly}
                  textAnchor="middle" dominantBaseline="middle"
                  fill="#ffffff" fontSize="7" fontWeight="700"
                  fontFamily="var(--font-body)"
                  style={{ pointerEvents: 'none' }}
                >
                  {Math.round(slice.pct * 100)}%
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Hover tooltip */}
      {hovered !== null && slices[hovered] && (
        <div style={{
          position:   'absolute', top: '-2.6rem', left: '50%',
          transform:  'translateX(-50%)',
          background: 'rgba(0,0,0,0.85)', color: '#fff',
          borderRadius: '6px', padding: '4px 10px',
          fontSize: '0.63rem', fontWeight: 600,
          fontFamily: 'var(--font-body)', whiteSpace: 'nowrap',
          pointerEvents: 'none', zIndex: 10,
        }}>
          {slices[hovered].campus}: {formatPoints(slices[hovered].points)} CP ({Math.round(slices[hovered].pct * 100)}%)
        </div>
      )}
    </div>
  );
}

// ── Legend ────────────────────────────────────────────────────────────────────
function PieLegend({ data }) {
  const total = data.reduce((s, d) => s + d.points, 0);
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.28rem', marginTop: '0.75rem' }}>
      {data.map((entry, i) => (
        <div key={entry.campus} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <div style={{
            width: 9, height: 9, borderRadius: '50%',
            background: SDG_COLORS[i % SDG_COLORS.length], flexShrink: 0,
          }} />
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.63rem', fontWeight: 500,
            color: 'var(--text-primary)', flex: 1,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {entry.campus}
          </span>
          {/* exact CP value — matches feed page */}
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
            color: 'var(--text-muted)', flexShrink: 0,
          }}>
            {formatPoints(entry.points)}
          </span>
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 500,
            color: 'var(--text-muted)', flexShrink: 0, minWidth: '2.2rem', textAlign: 'right',
          }}>
            {Math.round((entry.points / total) * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Leaderboard row ───────────────────────────────────────────────────────────
function LeaderboardRow({ entry, rank, maxPoints, animate, color }) {
  const badgeStyle = BADGE_STYLE[rank] ?? DEFAULT_BADGE;
  const pct        = maxPoints > 0 ? (entry.points / maxPoints) * 100 : 0;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.85rem',
      padding: '0.75rem 0', borderBottom: '1px solid var(--card-border)',
    }}>
      {/* Rank badge */}
      <div style={{
        flexShrink: 0, width: 28, height: 28, borderRadius: '50%',
        display: 'grid', placeItems: 'center',
        fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 700,
        ...badgeStyle,
      }}>
        {rank}
      </div>

      {/* Campus name */}
      <span style={{
        width: '160px', flexShrink: 0,
        fontFamily: 'var(--font-body)', fontSize: '0.88rem', fontWeight: 600,
        color: 'var(--text-primary)', whiteSpace: 'nowrap',
        overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {entry.campus}
      </span>

      {/* Progress bar */}
      <div style={{
        flex: 1, height: 8, borderRadius: 999,
        background: 'var(--surface-alt)', overflow: 'hidden', minWidth: 0,
      }}>
        <div style={{
          height: '100%', borderRadius: 999, background: color,
          width: animate ? `${pct}%` : '0%',
          transition: animate
            ? `width 0.9s cubic-bezier(0.34,1.2,0.64,1) ${(rank - 1) * 60}ms`
            : 'none',
        }} />
      </div>

      {/* Exact CP value — mirrors feed page */}
      <span style={{
        flexShrink: 0,
        fontFamily: 'var(--font-body)', fontSize: '0.85rem', fontWeight: 700,
        color: 'var(--lb-pts-color)', minWidth: '88px',
        textAlign: 'right', letterSpacing: '0.01em',
      }}>
        {formatPoints(entry.points)} CP
      </span>
    </div>
  );
}

// ── Card shell ────────────────────────────────────────────────────────────────
function Card({ headerLeft, headerRight, children, scrollable, isMobile }) {
  return (
    <div style={{
      borderRadius:  '14px',
      border:        '1.5px solid var(--brand-primary)',
      overflow:      'hidden',
      background:    'var(--card-bg)',
      boxShadow:     'var(--card-shadow)',
      display:       'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        background: 'var(--card-header-bg)',
        padding: '0.85rem 1.25rem',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: '0.5rem', flexShrink: 0,
      }}>
        {headerLeft}
        {headerRight && !isMobile && (
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500,
            color: 'rgba(255,255,255,0.75)', whiteSpace: 'nowrap',
          }}>
            {headerRight}
          </span>
        )}
      </div>
      <div style={{
        overflowY:      scrollable ? 'auto' : 'visible',
        maxHeight:      scrollable ? '520px' : undefined,
        padding:        '0.25rem 1.25rem 0.75rem',
        scrollbarWidth: 'thin',
        scrollbarColor: 'var(--brand-primary) transparent',
      }}>
        {children}
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function LeaderboardComponent() {
  const [data,     setData]     = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [animate,  setAnimate]  = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      // Sorted descending — same order the feed page produces
      setData([...MOCK_DATA].sort((a, b) => b.points - a.points));
      setLoading(false);
      requestAnimationFrame(() => setTimeout(() => setAnimate(true), 50));
    }, 600);
    return () => clearTimeout(t);
  }, []);

  const maxPoints = data[0]?.points ?? 1;
  const totalPts  = data.reduce((s, d) => s + d.points, 0);

  // ── skeleton rows ──
  const skeletonRows = Array.from({ length: 7 }).map((_, i) => (
    <div key={i} style={{
      display: 'flex', alignItems: 'center', gap: '0.85rem',
      padding: '0.75rem 0', borderBottom: '1px solid var(--card-border)',
    }}>
      <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--surface-alt)', animation: 'skeletonPulse 1.4s ease-in-out infinite', flexShrink: 0 }} />
      <div style={{ width: 130, height: 14, borderRadius: 6, background: 'var(--surface-alt)', animation: 'skeletonPulse 1.4s ease-in-out infinite' }} />
      <div style={{ flex: 1, height: 8, borderRadius: 999, background: 'var(--surface-alt)', animation: 'skeletonPulse 1.4s ease-in-out infinite' }} />
      <div style={{ width: 80, height: 14, borderRadius: 6, background: 'var(--surface-alt)', animation: 'skeletonPulse 1.4s ease-in-out infinite' }} />
    </div>
  ));

  // ── card headers ──
  const headerIcon = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="var(--card-header-text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        style={{ flexShrink: 0 }}>
        <path d="M6 9H4a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1h3"/>
        <path d="M18 9h2a2 2 0 0 0 2-2V5a1 1 0 0 0-1-1h-3"/>
        <path d="M6 4h12v6a6 6 0 0 1-12 0V4z"/>
        <path d="M12 16v4"/><path d="M8 20h8"/>
      </svg>
      <span style={{
        fontFamily: 'var(--font-display)', fontSize: isMobile ? '0.88rem' : '1.05rem',
        fontWeight: 700, color: 'var(--card-header-text)',
        letterSpacing: '0.02em', whiteSpace: 'nowrap',
      }}>
        Campus Points Leaderboard
      </span>
    </div>
  );

  const pieHeader = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="var(--card-header-text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        style={{ flexShrink: 0 }}>
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83"/>
        <path d="M22 12A10 10 0 0 0 12 2v10z"/>
      </svg>
      <span style={{
        fontFamily: 'var(--font-display)', fontSize: isMobile ? '0.88rem' : '1.05rem',
        fontWeight: 700, color: 'var(--card-header-text)',
        letterSpacing: '0.02em', whiteSpace: 'nowrap',
      }}>
        Share by Campus
      </span>
    </div>
  );

  return (
    <>
      <div style={{
        width:         '100%',
        display:       'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap:           '1rem',
        alignItems:    'stretch',
        boxSizing:     'border-box',
      }}>

        {/* ── LEFT: ranked list ── */}
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <Card
            headerLeft={headerIcon}
            headerRight={
              loading
                ? 'All NU Campuses'
                : `${data.length} campuses · ${formatPoints(totalPts)} total CP`
            }
            scrollable
            isMobile={isMobile}
          >
            {loading
              ? skeletonRows
              : data.map((entry, i) => (
                  <LeaderboardRow
                    key={entry.campus}
                    entry={entry}
                    rank={i + 1}
                    maxPoints={maxPoints}
                    animate={animate}
                    color={SDG_COLORS[i % SDG_COLORS.length]}
                  />
                ))}
          </Card>
        </div>

        {/* ── RIGHT: pie chart ── */}
        <div style={{ flexShrink: 0, width: isMobile ? '100%' : '272px' }}>
          <Card headerLeft={pieHeader}>
            {loading ? (
              <div style={{
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: '1rem', paddingTop: '1rem',
              }}>
                <div style={{
                  width: 160, height: 160, borderRadius: '50%',
                  background: 'var(--surface-alt)',
                  animation: 'skeletonPulse 1.4s ease-in-out infinite',
                }} />
                <div style={{
                  width: '75%', height: 10, borderRadius: 6,
                  background: 'var(--surface-alt)',
                  animation: 'skeletonPulse 1.4s ease-in-out infinite',
                }} />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '0.75rem' }}>
                <PieChart data={data} />
                <p style={{
                  margin: '0.85rem 0 0.4rem',
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.75rem', fontWeight: 700,
                  color: 'var(--brand-primary)',
                  textAlign: 'center', lineHeight: 1.4,
                }}>
                  Contribution share per campus
                </p>
                <PieLegend data={data} />
              </div>
            )}
          </Card>
        </div>
      </div>

      <style>{`
        @keyframes skeletonPulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
      `}</style>
    </>
  );
}