'use client';

import { useState, useEffect } from 'react';

// ── SDG tag colors ─────────────────────────────────────────────────────────────
const SDG_COLORS = {
  1:  '#E5243B', 2:  '#DDA63A', 3:  '#4C9F38', 4:  '#C5192D',
  5:  '#FF3A21', 6:  '#26BDE2', 7:  '#FCC30B', 8:  '#A21942',
  9:  '#FD6925', 10: '#DD1367', 11: '#FD9D24', 12: '#BF8B2E',
  13: '#3F7E44', 14: '#0A97D9', 15: '#56C02B', 16: '#00689D',
  17: '#19486A',
};

const DIFFICULTY_STYLES = {
  Easy:   { background: '#dcfce7', color: '#16a34a', border: '1.5px solid #86efac' },
  Medium: { background: '#fef9c3', color: '#ca8a04', border: '1.5px solid #fde047' },
  Hard:   { background: '#fee2e2', color: '#dc2626', border: '1.5px solid #fca5a5' },
};

const STATUS_STYLES = {
  Ongoing: { background: '#dcfce7', color: '#16a34a', dot: '#16a34a' },
  Paused:  { background: '#fef9c3', color: '#ca8a04', dot: '#ca8a04' },
  Expired: { background: '#fee2e2', color: '#dc2626', dot: '#dc2626' },
};

const MOCK_CHALLENGES = [
  { id: 'tumbler-selfie-2024',   title: 'Tumbler Selfie Challenge', emoji: '🌱', slug: 'tumbler-selfie-2024',   difficulty: 'Easy',   sdgs: [13, 3],  points: 50,  status: 'Ongoing', campusData: { Manila: 412, Laguna: 310, Baliwag: 289, Fairview: 201, MOA: 178 }, totalSubs: 1390 },
  { id: 'zero-waste-lunch-2024', title: 'Zero Waste Lunch',         emoji: '♻️', slug: 'zero-waste-lunch-2024', difficulty: 'Medium', sdgs: [11, 13], points: 80,  status: 'Ongoing', campusData: { Manila: 287, Laguna: 220, Baliwag: 198, Fairview: 145, MOA: 99  }, totalSubs: 949  },
  { id: 'coastal-cleanup-2024',  title: 'Coastal Clean Up Post',    emoji: '🌊', slug: 'coastal-cleanup-2024',  difficulty: 'Hard',   sdgs: [17, 3],  points: 150, status: 'Paused',  campusData: { Manila: 88,  Laguna: 71,  Baliwag: 54,  Fairview: 40,  MOA: 29  }, totalSubs: 282  },
  { id: 'study-group-2024',      title: 'Study Group Selfie',       emoji: '📚', slug: 'study-group-2024',      difficulty: 'Easy',   sdgs: [1],      points: 30,  status: 'Expired', campusData: { Manila: 601, Laguna: 488, Baliwag: 390, Fairview: 321, MOA: 244 }, totalSubs: 2044 },
  { id: 'bike-to-school-2024',   title: 'Bike to School Day',       emoji: '🚴', slug: 'bike-to-school-2024',   difficulty: 'Medium', sdgs: [11, 13], points: 70,  status: 'Ongoing', campusData: { Manila: 193, Laguna: 144, Baliwag: 122, Fairview: 89,  MOA: 67  }, totalSubs: 615  },
  { id: 'tree-planting-2024',    title: 'Tree Planting Drive',      emoji: '🌳', slug: 'tree-planting-2024',    difficulty: 'Hard',   sdgs: [15, 13], points: 120, status: 'Paused',  campusData: { Manila: 55,  Laguna: 42,  Baliwag: 38,  Fairview: 27,  MOA: 19  }, totalSubs: 181  },
  { id: 'meatless-monday-2024',  title: 'Meatless Monday',          emoji: '🥗', slug: 'meatless-monday-2024',  difficulty: 'Easy',   sdgs: [2, 3],   points: 40,  status: 'Ongoing', campusData: { Manila: 344, Laguna: 278, Baliwag: 211, Fairview: 167, MOA: 133 }, totalSubs: 1133 },
  { id: 'energy-audit-2024',     title: 'Campus Energy Audit',      emoji: '⚡', slug: 'energy-audit-2024',     difficulty: 'Hard',   sdgs: [7, 13],  points: 200, status: 'Expired', campusData: { Manila: 72,  Laguna: 58,  Baliwag: 44,  Fairview: 31,  MOA: 20  }, totalSubs: 225  },
];

const ALL_CAMPUSES       = ['Manila', 'Laguna', 'Baliwag', 'Fairview', 'MOA'];
const STATUS_FILTERS     = ['All Status', 'Ongoing', 'Paused', 'Expired'];
const DIFFICULTY_FILTERS = ['Easy', 'Medium', 'Hard'];

function SdgTag({ num }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 7px', borderRadius: '5px', background: SDG_COLORS[num] ?? '#6b7280', color: '#ffffff', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.01em' }}>
      SDG {num}
    </span>
  );
}

function FilterPill({ label, active, onClick }) {
  return (
    <button onClick={onClick} style={{ padding: '0.35rem 0.9rem', borderRadius: '999px', border: active ? '1.5px solid var(--brand-primary)' : '1.5px solid var(--border)', background: active ? 'var(--brand-primary)' : 'var(--card-bg)', color: active ? 'var(--text-inverse)' : 'var(--text-primary)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: active ? 700 : 500, cursor: 'pointer', transition: 'all 0.15s ease', whiteSpace: 'nowrap', lineHeight: 1 }}>
      {label}
    </button>
  );
}

function ChallengeRow({ challenge, animate, delay }) {
  const diffStyle   = DIFFICULTY_STYLES[challenge.difficulty] ?? DIFFICULTY_STYLES.Easy;
  const statusStyle = STATUS_STYLES[challenge.status]         ?? STATUS_STYLES.Ongoing;
  return (
    <tr style={{ borderBottom: '1px solid var(--card-border)', opacity: animate ? 1 : 0, transform: animate ? 'translateY(0)' : 'translateY(8px)', transition: `opacity 0.35s ease ${delay}ms, transform 0.35s ease ${delay}ms` }}>
      <td style={{ padding: '0.85rem 1rem 0.85rem 0', verticalAlign: 'middle', minWidth: '180px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{challenge.emoji}</span>
          <div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>{challenge.title}</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '1px' }}>{challenge.slug}</div>
          </div>
        </div>
      </td>
      <td style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
        <span style={{ padding: '3px 10px', borderRadius: '999px', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 600, ...diffStyle }}>{challenge.difficulty}</span>
      </td>
      <td style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle' }}>
        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>{challenge.sdgs.map(n => <SdgTag key={n} num={n} />)}</div>
      </td>
      <td style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--lb-pts-color)' }}>+{challenge.points}</span>
      </td>
      <td style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 10px', borderRadius: '999px', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 600, background: statusStyle.background, color: statusStyle.color }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusStyle.dot, flexShrink: 0 }} />
          {challenge.status}
        </span>
      </td>
      {ALL_CAMPUSES.map(campus => (
        <td key={campus} style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle', textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
          {(challenge.campusData[campus] ?? 0).toLocaleString()}
        </td>
      ))}
      <td style={{ padding: '0.85rem 0.75rem', verticalAlign: 'middle', textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
        {challenge.totalSubs.toLocaleString()}
      </td>
      <td style={{ padding: '0.85rem 0 0.85rem 0.75rem', verticalAlign: 'middle', textAlign: 'right' }}>
        <button
          style={{ padding: '0.3rem 0.85rem', borderRadius: '7px', border: '1.5px solid var(--brand-primary)', background: 'var(--card-bg)', color: 'var(--brand-primary)', fontFamily: 'var(--font-body)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s ease', whiteSpace: 'nowrap' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.color = 'var(--text-inverse)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--card-bg)'; e.currentTarget.style.color = 'var(--brand-primary)'; }}
        >
          View
        </button>
      </td>
    </tr>
  );
}

function SkeletonRow() {
  const pulse = { background: 'var(--surface-alt)', borderRadius: 6, animation: 'skeletonPulse 1.4s ease-in-out infinite', display: 'inline-block' };
  return (
    <tr style={{ borderBottom: '1px solid var(--card-border)' }}>
      <td style={{ padding: '0.85rem 1rem 0.85rem 0' }}><div style={{ ...pulse, width: 160, height: 14 }} /></td>
      <td style={{ padding: '0.85rem 0.75rem' }}><div style={{ ...pulse, width: 55, height: 22, borderRadius: 999 }} /></td>
      <td style={{ padding: '0.85rem 0.75rem' }}><div style={{ ...pulse, width: 80, height: 20, borderRadius: 5 }} /></td>
      <td style={{ padding: '0.85rem 0.75rem' }}><div style={{ ...pulse, width: 36, height: 14 }} /></td>
      <td style={{ padding: '0.85rem 0.75rem' }}><div style={{ ...pulse, width: 70, height: 22, borderRadius: 999 }} /></td>
      {ALL_CAMPUSES.map(c => <td key={c} style={{ padding: '0.85rem 0.75rem', textAlign: 'center' }}><div style={{ ...pulse, width: 36, height: 14, margin: '0 auto' }} /></td>)}
      <td style={{ padding: '0.85rem 0.75rem', textAlign: 'center' }}><div style={{ ...pulse, width: 44, height: 14, margin: '0 auto' }} /></td>
      <td style={{ padding: '0.85rem 0 0.85rem 0.75rem', textAlign: 'right' }}><div style={{ ...pulse, width: 48, height: 28, borderRadius: 7 }} /></td>
    </tr>
  );
}

export default function ActiveChallengesComponent() {
  const [data,             setData]            = useState([]);
  const [loading,          setLoading]         = useState(true);
  const [animate,          setAnimate]         = useState(false);
  const [activeStatus,     setActiveStatus]    = useState('All Status');
  const [activeDifficulty, setActiveDifficulty]= useState(null);
  const [searchQuery,      setSearchQuery]     = useState('');
  const [isMobile,         setIsMobile]        = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setData(MOCK_CHALLENGES);
      setLoading(false);
      requestAnimationFrame(() => setTimeout(() => setAnimate(true), 50));
    }, 600);
    return () => clearTimeout(t);
  }, []);

  const activeCampaigns = data.filter(c => c.status === 'Ongoing').length;

  const filtered = data.filter(c => {
    const matchesStatus     = activeStatus === 'All Status' || c.status === activeStatus;
    const matchesDifficulty = !activeDifficulty || c.difficulty === activeDifficulty;
    const matchesSearch     = !searchQuery.trim() || c.title.toLowerCase().includes(searchQuery.toLowerCase()) || c.slug.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesDifficulty && matchesSearch;
  });

  const headerIcon = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
      <span style={{ fontFamily: 'var(--font-display)', fontSize: isMobile ? '0.88rem' : '1.05rem', fontWeight: 700, color: 'var(--card-header-text)', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
        Active Challenges across all NU Campuses
      </span>
    </div>
  );

  return (
    <>
      <div style={{ borderRadius: '14px', border: '1.5px solid var(--brand-primary)', overflow: 'hidden', background: 'var(--card-bg)', boxShadow: 'var(--card-shadow)', display: 'flex', flexDirection: 'column', width: '100%', boxSizing: 'border-box' }}>

        {/* ── Header ── */}
        <div style={{ background: 'var(--card-header-bg)', padding: '0.85rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexShrink: 0 }}>
          {headerIcon}
          {!loading && !isMobile && (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 500, color: 'rgba(255,255,255,0.75)', whiteSpace: 'nowrap' }}>
              {activeCampaigns} Active Campaign{activeCampaigns !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* ── Filter bar ── */}
        <div style={{ padding: '0.85rem 1.25rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1.5px solid var(--card-border)', background: 'var(--card-bg)' }}>
          <div style={{ position: 'relative', marginRight: '0.25rem', flexShrink: 0 }}>
            <svg style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5" strokeLinecap="round">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              type="text"
              placeholder="Search challenge..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '2rem', paddingRight: '0.75rem', paddingTop: '0.38rem', paddingBottom: '0.38rem', borderRadius: '999px', border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-primary)', background: 'var(--card-bg)', outline: 'none', width: '160px', transition: 'border-color 0.15s' }}
              onFocus={e => e.target.style.borderColor = 'var(--brand-primary)'}
              onBlur={e  => e.target.style.borderColor = 'var(--border)'}
            />
          </div>
          {STATUS_FILTERS.map(s => <FilterPill key={s} label={s} active={activeStatus === s} onClick={() => setActiveStatus(s)} />)}
          {DIFFICULTY_FILTERS.map(d => <FilterPill key={d} label={d} active={activeDifficulty === d} onClick={() => setActiveDifficulty(prev => prev === d ? null : d)} />)}
        </div>

        {/* ── Scrollable table ── */}
        <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '520px', padding: '0 1.25rem 0.75rem', scrollbarWidth: 'thin', scrollbarColor: 'var(--brand-primary) transparent' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '860px' }}>
            <thead>
              <tr>
                {[
                  { label: 'CHALLENGE',  align: 'left'   },
                  { label: 'DIFFICULTY', align: 'left'   },
                  { label: 'SDGS',       align: 'left'   },
                  { label: 'POINTS',     align: 'left'   },
                  { label: 'STATUS',     align: 'left'   },
                  ...ALL_CAMPUSES.map(c => ({ label: c.toUpperCase(), align: 'center' })),
                  { label: 'TOTAL SUBS', align: 'center' },
                  { label: 'ACTIONS',    align: 'right'  },
                ].map(col => (
                  <th key={col.label} style={{ padding: '0.7rem 0.75rem 0.55rem', textAlign: col.align, fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', borderBottom: '2px solid var(--card-border)', whiteSpace: 'nowrap', position: 'sticky', top: 0, background: 'var(--card-bg)', zIndex: 1 }}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
                : filtered.length === 0
                  ? (
                    <tr>
                      <td colSpan={8 + ALL_CAMPUSES.length} style={{ textAlign: 'center', padding: '3rem 1rem', fontFamily: 'var(--font-body)', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                        No challenges match your filters.
                      </td>
                    </tr>
                  )
                  : filtered.map((c, i) => <ChallengeRow key={c.id} challenge={c} animate={animate} delay={i * 55} />)
              }
            </tbody>
          </table>
        </div>
      </div>

      <style>{`
        @keyframes skeletonPulse {
          0%, 100% { opacity: 1; } 50% { opacity: 0.4; }
        }
      `}</style>
    </>
  );
}