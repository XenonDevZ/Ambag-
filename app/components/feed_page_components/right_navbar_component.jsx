'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/app/lib/firebase';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import DailyTasksCard, { SnapshotCard, EmptyState } from './daily_task_component';
import StoryComponentModal from './story_component_modal';

const TOP_NAV_HEIGHT = 72;
const SIDEBAR_WIDTH  = 290;

// ─────────────────────────────────────────────────────────────────────────────
// LEADERBOARD DATA — mirrors CAMPUS_DATA_RAW from leaderboard_component.jsx
// NU Manila = sum of all 50 NU_MANILA_STUDENTS (99,844 CP)
// All other values verbatim from CAMPUS_DATA_RAW
// Only the top 4 are shown in this snapshot; "See all" opens the full view.
// ─────────────────────────────────────────────────────────────────────────────
const NU_MANILA_STUDENTS_PTS = [
  9800, 8540, 7920, 6350, 5870, 5410, 4990, 4620, 4210, 3870,
  3540, 3210, 2980, 2750, 2510, 2290, 2070, 1860, 1640, 1420,
  1300, 1190, 1080,  980,  890,  810,  740,  680,  620,  570,
   520,  480,  440,  400,  370,  340,  310,  285,  260,  238,
   218,  200,  184,  169,  155,  140,  126,  113,   99,   87,
];
const NU_MANILA_TOTAL = NU_MANILA_STUDENTS_PTS.reduce((s, p) => s + p, 0); // 99,844

const ALL_CAMPUS_DATA = [
  { campus: 'NU Manila',          points: NU_MANILA_TOTAL },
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
].sort((a, b) => b.points - a.points);

const TOP_4_CAMPUSES = ALL_CAMPUS_DATA.slice(0, 4);

// SDG colors — same palette used in leaderboard_component
const SDG_COLORS = [
  '#E5243B', '#DDA63A', '#4C9F38', '#C5192D',
];

const RANK_BADGE = {
  1: { bg: '#fef3c7', color: '#d97706', border: '1.5px solid #fcd34d' },
  2: { bg: '#f1f5f9', color: '#64748b', border: '1.5px solid #cbd5e1' },
  3: { bg: '#fdf2f8', color: '#db2777', border: '1.5px solid #f9a8d4' },
  4: { bg: 'rgba(255,255,255,0.04)', color: 'var(--text-muted, #7a9e8a)', border: '1px solid rgba(255,255,255,0.1)' },
};

function formatPts(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString();
}

// ── Mini leaderboard row ──────────────────────────────────────────────────────
function MiniLeaderboardRow({ entry, rank, maxPoints, animate }) {
  const pct    = maxPoints > 0 ? (entry.points / maxPoints) * 100 : 0;
  const color  = SDG_COLORS[(rank - 1) % SDG_COLORS.length];
  const badge  = RANK_BADGE[rank] ?? RANK_BADGE[4];
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display:    'flex',
        alignItems: 'center',
        gap:        '0.48rem',
        padding:    '0.38rem 0.3rem',
        borderRadius: '9px',
        background: hovered ? `rgba(${color.replace('#','').match(/../g).map(h=>parseInt(h,16)).join(',')},0.07)` : 'transparent',
        transition: 'background 0.15s',
        opacity:    animate ? 1 : 0,
        transform:  animate ? 'translateX(0)' : 'translateX(-10px)',
        transitionProperty: 'opacity, transform, background',
        transitionDuration: `0.35s, 0.35s, 0.15s`,
        transitionDelay:    `${(rank - 1) * 60}ms, ${(rank - 1) * 60}ms, 0ms`,
      }}
    >
      {/* Rank badge */}
      <div style={{
        flexShrink:     0,
        width:          20, height: 20,
        borderRadius:   '6px',
        background:     badge.bg,
        border:         badge.border,
        display:        'grid', placeItems: 'center',
        fontFamily:     'var(--font-body, sans-serif)',
        fontSize:       '0.6rem', fontWeight: 800,
        color:          badge.color,
      }}>
        {rank}
      </div>

      {/* Name + bar */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
        <span style={{
          fontFamily:    'var(--font-body, sans-serif)',
          fontSize:      '0.66rem', fontWeight: 700,
          color:         'var(--text-primary, #e8f5ee)',
          overflow:      'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          display:       'block',
        }}>
          {entry.campus}
        </span>

        {/* Progress bar */}
        <div style={{
          height: 4, borderRadius: 999,
          background: 'rgba(255,255,255,0.06)',
          overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', borderRadius: 999,
            background: color,
            width: animate ? `${pct}%` : '0%',
            boxShadow: `0 0 6px ${color}88`,
            transition: animate
              ? `width 0.9s cubic-bezier(0.34,1.2,0.64,1) ${(rank - 1) * 80}ms`
              : 'none',
          }} />
        </div>
      </div>

      {/* Points */}
      <span style={{
        flexShrink:  0,
        fontFamily:  'var(--font-body, sans-serif)',
        fontSize:    '0.6rem', fontWeight: 800,
        color:       color,
        whiteSpace:  'nowrap',
        letterSpacing: '0.01em',
      }}>
        {formatPts(entry.points)} CP
      </span>
    </div>
  );
}

// ── Leaderboard snapshot content ──────────────────────────────────────────────
function LeaderboardSnapshot() {
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setAnimate(true), 80);
    return () => clearTimeout(t);
  }, []);

  const maxPoints = TOP_4_CAMPUSES[0]?.points ?? 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.08rem' }}>
      {TOP_4_CAMPUSES.map((entry, i) => (
        <MiniLeaderboardRow
          key={entry.campus}
          entry={entry}
          rank={i + 1}
          maxPoints={maxPoints}
          animate={animate}
        />
      ))}

      {/* "…and 9 more" hint */}
      <p style={{
        margin:     '0.4rem 0 0 0.3rem',
        fontFamily: 'var(--font-body, sans-serif)',
        fontSize:   '0.58rem', fontWeight: 600,
        color:      'var(--text-muted, #7a9e8a)',
        letterSpacing: '0.02em',
      }}>
        +{ALL_CAMPUS_DATA.length - 4} more campuses · See all →
      </p>
    </div>
  );
}

// ── Single trend row ──────────────────────────────────────────────────────────
export function TrendRow({ trend, rank, onJoinTrend }) {
  const [hovered, setHovered] = useState(false);

  const label = trend.hashtags?.[0]
    ? trend.hashtags[0]
    : (trend.caption ?? '').slice(0, 38) + ((trend.caption?.length ?? 0) > 38 ? '…' : '');

  const subLabel = trend.hashtags?.[0] && trend.caption
    ? trend.caption.slice(0, 34) + (trend.caption.length > 34 ? '…' : '')
    : null;

  const count = trend.participantCount ?? 0;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.42rem 0.4rem',
        borderRadius: '10px',
        background: hovered ? 'rgba(77,184,154,0.07)' : 'transparent',
        transition: 'background 0.15s',
      }}
    >
      {/* Rank badge */}
      <div style={{
        width: 22, height: 22, borderRadius: '7px', flexShrink: 0,
        background: rank <= 3 ? 'rgba(77,184,154,0.16)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${rank <= 3 ? 'rgba(77,184,154,0.35)' : 'rgba(255,255,255,0.08)'}`,
        display: 'grid', placeItems: 'center',
      }}>
        <span style={{
          fontSize: '0.54rem', fontWeight: 800, lineHeight: 1,
          color: rank <= 3 ? 'var(--brand-primary, #4db89a)' : 'var(--text-muted, #7a9e8a)',
          fontFamily: 'var(--font-body, sans-serif)',
        }}>
          {rank}
        </span>
      </div>

      {/* Text info */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.08rem' }}>
        <span style={{
          fontSize: '0.68rem', fontWeight: 700, lineHeight: 1.3,
          color: 'var(--text-primary, #e8f5ee)',
          fontFamily: 'var(--font-body, sans-serif)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          display: 'block',
        }}>
          {label || '(Unnamed trend)'}
        </span>

        {subLabel && (
          <span style={{
            fontSize: '0.58rem', lineHeight: 1.3,
            color: 'var(--text-muted, #7a9e8a)',
            fontFamily: 'var(--font-body, sans-serif)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            display: 'block',
          }}>
            {subLabel}
          </span>
        )}

        <span style={{
          fontSize: '0.58rem', fontWeight: 600, lineHeight: 1,
          color: 'var(--text-muted, #7a9e8a)',
          fontFamily: 'var(--font-body, sans-serif)',
          marginTop: '0.12rem',
        }}>
          {count === 1 ? '1 participant' : `${count} participants`}
        </span>
      </div>

      {/* Join button */}
      <button
        onClick={() => onJoinTrend(trend.id)}
        title={`Join "${trend.caption ?? 'this trend'}"`}
        style={{
          flexShrink: 0,
          width: 24, height: 24, borderRadius: '50%',
          background: hovered ? 'var(--brand-primary, #4db89a)' : 'rgba(77,184,154,0.1)',
          border: `1px solid ${hovered ? 'var(--brand-primary, #4db89a)' : 'rgba(77,184,154,0.28)'}`,
          display: 'grid', placeItems: 'center',
          cursor: 'pointer',
          transition: 'background 0.15s, border-color 0.15s',
          outline: 'none',
        }}
      >
        <svg
          width="10" height="10" viewBox="0 0 24 24" fill="none"
          stroke={hovered ? '#fff' : 'var(--brand-primary, #4db89a)'}
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M5 12h14M12 5l7 7-7 7"/>
        </svg>
      </button>
    </div>
  );
}

// ── Trending Challenges inner content ─────────────────────────────────────────
export function TrendingChallenges({ onJoinTrend }) {
  const [trends,  setTrends]  = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubFirestore = null;

    const unsubAuth = auth.onAuthStateChanged((firebaseUser) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      if (!firebaseUser) {
        setTrends([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      const q = query(
        collection(db, 'trends'),
        orderBy('participantCount', 'desc'),
      );
      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          setTrends(snap.docs.map(d => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        (err) => {
          if (err.code === 'permission-denied') return;
          console.error('[TrendingChallenges] snapshot error:', err.message);
          setLoading(false);
        },
      );
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  if (loading) {
    return (
      <>
        <style>{`@keyframes tcPulse { 0%,100%{opacity:0.3} 50%{opacity:0.7} }`}</style>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{
              height: 46, borderRadius: '10px',
              background: 'var(--surface-alt, rgba(255,255,255,0.04))',
              animation: 'tcPulse 1.4s ease-in-out infinite',
              animationDelay: `${i * 0.15}s`,
            }} />
          ))}
        </div>
      </>
    );
  }

  if (trends.length === 0) {
    return <EmptyState message="No trending Activities yet. Check back soon!" />;
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '0.05rem',
      maxHeight: '13rem',
      overflowY: 'auto',
      overflowX: 'hidden',
      scrollbarWidth: 'thin',
      scrollbarColor: 'var(--card-border, rgba(255,255,255,0.1)) transparent',
      paddingRight: '2px',
    }}>
      {trends.map((trend, i) => (
        <TrendRow
          key={trend.id}
          trend={trend}
          rank={i + 1}
          onJoinTrend={onJoinTrend}
        />
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
// onViewChange — callback(tabKey: string) injected by page.js so "See all"
// can switch the main content area to the leaderboard tab.
export default function RightNavbar({ isVisible, onDoTask, onViewChange }) {
  if (!isVisible) return null;

  const router = useRouter();

  const [modalOpen,     setModalOpen]     = useState(false);
  const [lockedTrendId, setLockedTrendId] = useState(null);

  const handleOpenExplore = () => {
    setLockedTrendId(null);
    setModalOpen(true);
  };

  const handleJoinTrend = (trendId) => {
    setLockedTrendId(trendId);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setLockedTrendId(null);
  };

  const handleViewAllTasks = () => {
    router.push('?tab=daily-tasks', { scroll: false });
  };

  const handleExploreCommunityContributions = () => {
    router.push('?tab=community-contributions', { scroll: false });
  };

  // "See all" on the leaderboard snapshot → switch main view to leaderboard tab
  const handleSeeAllLeaderboard = () => {
    if (onViewChange) {
      onViewChange('leaderboard');
    } else {
      router.push('?tab=leaderboard', { scroll: false });
    }
  };

  return (
    <>
      <style>{`
        @media (max-width: 1024px) {
          .right-navbar-fixed  { display: none !important; }
          .right-navbar-spacer { display: none !important; }
        }
        .right-navbar-fixed::-webkit-scrollbar { display: none; }
        .right-navbar-fixed { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      <aside
        className="right-navbar-fixed"
        style={{
          position: 'fixed',
          top: TOP_NAV_HEIGHT,
          right: 0,
          height: `calc(100vh - ${TOP_NAV_HEIGHT}px)`,
          width: SIDEBAR_WIDTH,
          overflowY: 'auto',
          overflowX: 'hidden',
          zIndex: 80,
          background: 'transparent',
          padding: '1rem 1rem 2rem 0.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        {/* ── Leaderboard snapshot — top 4 campuses, "See all" → leaderboard tab ── */}
        <SnapshotCard
          title="Leaderboard"
          icon="leaderboard_icon"
          actionLabel="See all"
          onAction={handleSeeAllLeaderboard}
        >
          <LeaderboardSnapshot />
        </SnapshotCard>

        <SnapshotCard
          title="Trending Activities"
          icon="trending_icon"
          actionLabel="Explore"
          onAction={handleOpenExplore}
        >
          <TrendingChallenges onJoinTrend={handleJoinTrend} />
        </SnapshotCard>

        <DailyTasksCard onDoTask={onDoTask} onViewAll={handleViewAllTasks} />

        <SnapshotCard
          title="Community Contributions"
          icon="com_contributions_icon"
          actionLabel="Explore"
          onAction={handleExploreCommunityContributions}
        >
          <EmptyState message="Recent contributions will show up here." />
        </SnapshotCard>
      </aside>

      <div
        className="right-navbar-spacer"
        style={{ width: SIDEBAR_WIDTH, flexShrink: 0 }}
      />

      {modalOpen && (
        <StoryComponentModal
          onClose={handleCloseModal}
          lockedTrendId={lockedTrendId}
        />
      )}
    </>
  );
}