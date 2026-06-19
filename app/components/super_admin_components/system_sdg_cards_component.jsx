'use client';

import { useState, useEffect } from 'react';

// ── SDG color map (index 0–16 maps to SDG 1–17) ──────────────────────────────
const SDG_COLORS = [
  '#E5243B', '#DDA63A', '#4C9F38', '#C5192D', '#FF3A21',
  '#26BDE2', '#FCC30B', '#A21942', '#FD6925', '#DD1367',
  '#FD9D24', '#BF8B2E', '#3F7E44', '#0A97D9', '#56C02B',
  '#00689D', '#19486A',
];

const SDG_META = {
  13: { label: 'Climate Action',     color: SDG_COLORS[12] },
   3: { label: 'Good Health',        color: SDG_COLORS[2]  },
  11: { label: 'Sustainable Cities', color: SDG_COLORS[10] },
  17: { label: 'Partnerships',       color: SDG_COLORS[16] },
};

// ── Mock data ─────────────────────────────────────────────────────────────────
const MOCK_ALERTS = [
  {
    id: 1,
    type: 'warning',
    title: '3 Flagged Submissions Need Review',
    detail: 'Zero Waste Lunch — NU Laguna campus. Engine flagged for possible duplicate media.',
    action: 'Review now',
  },
  {
    id: 2,
    type: 'timer',
    title: 'Coastal Clean Up expires in 3 days',
    detail: 'Current status: Paused. Action needed before auto-archive triggers.',
    action: 'Resume event',
  },
  {
    id: 3,
    type: 'info',
    title: 'NU Manila crossed 38,000 points',
    detail: 'Leaderboard gap growing vs 2nd place (NU Laguna: 31,510 pts).',
    action: 'View leaderboard',
  },
];

const MOCK_SDG = [
  { sdg: 13, subs: 2341 },
  { sdg:  3, subs: 1672 },
  { sdg: 11, subs:  949 },
  { sdg: 17, subs:  282 },
];

// ── Alert type config ─────────────────────────────────────────────────────────
// Colors pulled directly from SDG_COLORS palette for cross-component consistency
const ALERT_CONFIG = {
  warning: {
    accent: '#E5243B',           // SDG 1 — red
    bg: 'rgba(229, 36, 59, 0.10)',
    border: 'rgba(229, 36, 59, 0.28)',
    dot: '#E5243B',
    label: 'Action required',
    labelBg: 'rgba(229, 36, 59, 0.18)',
    labelColor: '#FF8A97',       // lightened for dark bg readability
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    ),
  },
  timer: {
    accent: '#FD9D24',           // SDG 11 — orange
    bg: 'rgba(253, 157, 36, 0.10)',
    border: 'rgba(253, 157, 36, 0.28)',
    dot: '#FD9D24',
    label: 'Expiring soon',
    labelBg: 'rgba(253, 157, 36, 0.18)',
    labelColor: '#FFC97A',       // lightened for dark bg readability
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/>
        <polyline points="12 6 12 12 15.5 14.5"/>
      </svg>
    ),
  },
  info: {
    accent: '#26BDE2',           // SDG 6 — cyan/blue
    bg: 'rgba(38, 189, 226, 0.10)',
    border: 'rgba(38, 189, 226, 0.28)',
    dot: '#26BDE2',
    label: 'Milestone',
    labelBg: 'rgba(38, 189, 226, 0.18)',
    labelColor: '#7DE4F5',       // lightened for dark bg readability
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="8"/>
        <line x1="12" y1="12" x2="12" y2="16"/>
      </svg>
    ),
  },
};

// ── SVG Icons ─────────────────────────────────────────────────────────────────
function IconBell({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

function IconSDG({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <path d="M12 2a10 10 0 0 1 7.07 17.07"/>
      <path d="M2 12h10"/>
      <path d="M12 2v10"/>
    </svg>
  );
}

function IconArrow({ size = 11 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12"/>
      <polyline points="12 5 19 12 12 19"/>
    </svg>
  );
}

// ── Card shell ────────────────────────────────────────────────────────────────
function Card({ headerLeft, children }) {
  return (
    <div style={{
      height:        '100%',
      borderRadius:  '16px',
      border:        '1.5px solid var(--brand-primary)',
      overflow:      'hidden',
      background:    'var(--card-bg)',
      boxShadow:     'var(--card-shadow)',
      display:       'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        background:  'var(--card-header-bg)',
        padding:     '0.85rem 1.25rem',
        display:     'flex',
        alignItems:  'center',
        gap:         '0.6rem',
        flexShrink:  0,
      }}>
        {headerLeft}
      </div>
      <div style={{ padding: '1rem 1.25rem 1.1rem', flex: 1 }}>
        {children}
      </div>
    </div>
  );
}

function CardHeaderLabel({ icon, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
      {icon}
      <span style={{
        fontFamily:    'var(--font-display)',
        fontSize:      '1.05rem',
        fontWeight:    700,
        color:         'var(--card-header-text)',
        letterSpacing: '0.02em',
        whiteSpace:    'nowrap',
      }}>
        {label}
      </span>
    </div>
  );
}

// ── Alert count badge in header ───────────────────────────────────────────────
function AlertCountBadge({ count }) {
  return (
    <span style={{
      marginLeft:    'auto',
      display:       'inline-flex',
      alignItems:    'center',
      justifyContent:'center',
      minWidth:      '22px',
      height:        '22px',
      borderRadius:  '999px',
      background:    'rgba(63, 126, 68, 0.35)',
      border:        '1px solid rgba(63, 126, 68, 0.6)',
      color:         '#7CCC82',
      fontSize:      '0.72rem',
      fontWeight:    700,
      padding:       '0 7px',
      letterSpacing: '0.01em',
    }}>
      {count}
    </span>
  );
}

// ── Redesigned Alert row ──────────────────────────────────────────────────────
function AlertRow({ alert, animate, delay, index, total }) {
  const cfg = ALERT_CONFIG[alert.type] ?? ALERT_CONFIG.info;
  const isLast = index === total - 1;

  return (
    <div style={{
      position:   'relative',
      display:    'flex',
      flexDirection: 'column',
      gap:        '0',
      paddingBottom: isLast ? 0 : '0.85rem',
      borderBottom: isLast ? 'none' : '1px solid rgba(128,128,128,0.1)',
      opacity:    animate ? 1 : 0,
      transform:  animate ? 'translateY(0)' : 'translateY(10px)',
      transition: `opacity 0.5s ease ${delay}ms, transform 0.5s ease ${delay}ms`,
    }}>

      {/* Type label pill + dot */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
        {/* Dot */}
        <span style={{
          width:        '7px',
          height:       '7px',
          borderRadius: '50%',
          background:   cfg.dot,
          flexShrink:   0,
          boxShadow:    `0 0 0 2.5px ${cfg.dot}30`,
        }} />
        {/* Pill */}
        <span style={{
          display:       'inline-flex',
          alignItems:    'center',
          gap:           '4px',
          padding:       '2px 8px',
          borderRadius:  '999px',
          background:    cfg.labelBg,
          color:         cfg.labelColor,
          fontSize:      '0.68rem',
          fontWeight:    700,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
        }}>
          <span style={{ color: cfg.labelColor }}>{cfg.icon}</span>
          {cfg.label}
        </span>
      </div>

      {/* Title */}
      <p style={{
        margin:     '0 0 3px',
        fontFamily: 'var(--font-body)',
        fontSize:   '0.87rem',
        fontWeight: 700,
        color:      'var(--text-primary)',
        lineHeight: 1.35,
      }}>
        {alert.title}
      </p>

      {/* Detail */}
      <p style={{
        margin:     '0 0 8px',
        fontFamily: 'var(--font-body)',
        fontSize:   '0.76rem',
        fontWeight: 400,
        color:      'var(--text-muted)',
        lineHeight: 1.5,
      }}>
        {alert.detail}
      </p>

      {/* Action link */}
      <button
        style={{
          alignSelf:       'flex-start',
          display:         'inline-flex',
          alignItems:      'center',
          gap:             '5px',
          background:      cfg.bg,
          border:          `1px solid ${cfg.border}`,
          borderRadius:    '8px',
          padding:         '4px 10px',
          cursor:          'pointer',
          color:           cfg.dot,
          fontSize:        '0.73rem',
          fontWeight:      700,
          fontFamily:      'var(--font-body)',
          letterSpacing:   '0.01em',
          transition:      'opacity 0.15s ease',
        }}
        onMouseEnter={e => e.currentTarget.style.opacity = '0.75'}
        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
      >
        {alert.action}
        <IconArrow size={11} />
      </button>
    </div>
  );
}

// ── SDG bar row ───────────────────────────────────────────────────────────────
function SDGRow({ entry, maxSubs, animate, delay }) {
  const meta = SDG_META[entry.sdg] ?? { label: `SDG ${entry.sdg}`, color: '#94a3b8' };
  const pct  = maxSubs > 0 ? (entry.subs / maxSubs) * 100 : 0;
  return (
    <div style={{
      display:       'flex',
      flexDirection: 'column',
      gap:           '0.3rem',
      paddingBottom: '0.65rem',
      borderBottom:  '1px solid var(--card-border)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{
          fontFamily: 'var(--font-body)',
          fontSize:   '0.83rem',
          fontWeight: 600,
          color:      'var(--text-primary)',
        }}>
          SDG {entry.sdg} — {meta.label}
        </span>
        <span style={{
          fontFamily: 'var(--font-body)',
          fontSize:   '0.8rem',
          fontWeight: 700,
          color:      meta.color,
          whiteSpace: 'nowrap',
          marginLeft: '0.5rem',
        }}>
          {entry.subs.toLocaleString()} subs
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: 'var(--surface-alt)', overflow: 'hidden' }}>
        <div style={{
          height:       '100%',
          borderRadius: 999,
          background:   meta.color,
          width:        animate ? `${pct}%` : '0%',
          transition:   animate ? `width 0.9s cubic-bezier(0.34,1.2,0.64,1) ${delay}ms` : 'none',
        }} />
      </div>
    </div>
  );
}

// ── Skeletons ─────────────────────────────────────────────────────────────────
const pulse = { animation: 'skeletonPulse 1.4s ease-in-out infinite', background: 'var(--surface-alt)' };

function SkeletonAlert() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '0.85rem', borderBottom: '1px solid rgba(128,128,128,0.1)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', ...pulse }} />
        <div style={{ height: 16, width: '28%', borderRadius: 999, ...pulse }} />
      </div>
      <div style={{ height: 13, width: '70%', borderRadius: 6, ...pulse }} />
      <div style={{ height: 10, width: '90%', borderRadius: 6, ...pulse }} />
      <div style={{ height: 24, width: '28%', borderRadius: 8, ...pulse }} />
    </div>
  );
}

function SkeletonSDGRow() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', paddingBottom: '0.65rem', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ height: 11, width: '45%', borderRadius: 6, ...pulse }} />
        <div style={{ height: 11, width: '18%', borderRadius: 6, ...pulse }} />
      </div>
      <div style={{ height: 8, borderRadius: 999, ...pulse }} />
    </div>
  );
}

// ── Sub-cards ─────────────────────────────────────────────────────────────────
function AlertsCard({ loading, data, animate }) {
  return (
    <Card
      headerLeft={
        <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: '0.55rem' }}>
          <CardHeaderLabel
            icon={<IconBell size={16} />}
            label="System Alerts"
          />
          {!loading && <AlertCountBadge count={data.length} />}
        </div>
      }
    >
      <style>{`@keyframes skeletonPulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
        {loading
          ? [0, 1, 2].map(i => <SkeletonAlert key={i} />)
          : data.map((alert, i) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                animate={animate}
                delay={i * 100}
                index={i}
                total={data.length}
              />
            ))
        }
      </div>
    </Card>
  );
}

function SDGCard({ loading, data, animate }) {
  const maxSubs = data.reduce((m, d) => Math.max(m, d.subs), 1);
  return (
    <Card headerLeft={<CardHeaderLabel icon={<IconSDG size={16} />} label="SDG Tag Performance" />}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', paddingTop: '0.25rem' }}>
        {loading
          ? [0, 1, 2, 3].map(i => <SkeletonSDGRow key={i} />)
          : data.map((entry, i) => (
              <SDGRow key={entry.sdg} entry={entry} maxSubs={maxSubs} animate={animate} delay={i * 80} />
            ))
        }
      </div>
    </Card>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function SystemSDGCardComponents({ slot }) {
  const [alerts,  setAlerts]  = useState([]);
  const [sdgData, setSdgData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setAlerts(MOCK_ALERTS);
      setSdgData(MOCK_SDG);
      setLoading(false);
      requestAnimationFrame(() => setTimeout(() => setAnimate(true), 50));
    }, 600);
    return () => clearTimeout(t);
  }, []);

  if (slot === 'alerts') {
    return <AlertsCard loading={loading} data={alerts} animate={animate} />;
  }

  if (slot === 'sdg') {
    return (
      <>
        <style>{`@keyframes skeletonPulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
        <SDGCard loading={loading} data={sdgData} animate={animate} />
      </>
    );
  }

  return null;
}