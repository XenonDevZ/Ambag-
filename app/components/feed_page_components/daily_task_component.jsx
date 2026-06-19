'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import { useCurrentUser } from '@/app/lib/user_info';
import { getDailyTasks, VERIFIED_UNLOCK_TIER_INDEX, getTodayDateKey } from '@/app/utils/daily_tasks';
import { db } from '@/app/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

// --- Reusable card ---
export function SnapshotCard({ title, icon, children, actionLabel, onAction }) {
  return (
    <div style={{
      background: 'var(--card-bg)',
      border: '1px solid var(--card-border)',
      borderRadius: 'var(--radius-lg)',
      boxShadow: 'var(--card-shadow)',
      transition: 'box-shadow 0.2s',
      width: '100%',
      position: 'relative',  // ← establishes stacking context
      zIndex: 2,             // ← sits above StoryComponent (zIndex: 1)
    }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = 'var(--card-shadow)'; }}
    >
      <div style={{
        background: 'var(--card-header-bg)',
        padding: '0.85rem 1.25rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem',
        borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
      }}>
        {icon && (
          <Image
            src={`/assets/icons/${icon}.png`}
            alt={title}
            width={20}
            height={20}
            style={{ objectFit: 'contain', filter: 'brightness(0) invert(1)', opacity: 0.9 }}
          />
        )}
        <h3 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '0.95rem',
          color: 'var(--card-header-text)',
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          flex: 1,
          margin: 0,
        }}>
          {title}
        </h3>
        {actionLabel && (
          <button
            onClick={onAction}
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '0.72rem',
              color: 'rgba(255,255,255,0.75)',
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: 'var(--radius-pill)',
              padding: '0.25rem 0.75rem',
              cursor: onAction ? 'pointer' : 'default',
              fontWeight: 600,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { if (onAction) e.currentTarget.style.background = 'rgba(255,255,255,0.25)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
          >
            {actionLabel}
          </button>
        )}
      </div>
      <div style={{ padding: '0.75rem 1.25rem 1.25rem' }}>
        {children}
      </div>
    </div>
  );
}

// --- Empty state ---
export function EmptyState({ message }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1.5rem 0.75rem',
      gap: '0.6rem',
    }}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-accent-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/>
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
      </svg>
      <p style={{
        fontFamily: 'var(--font-body)',
        fontSize: '0.78rem',
        color: 'var(--text-muted)',
        textAlign: 'center',
        lineHeight: 1.6,
        margin: 0,
        wordBreak: 'break-word',
        whiteSpace: 'normal',
      }}>
        {message}
      </p>
    </div>
  );
}

const DIFF_CONFIG = {
  EASY:     { label: 'Easy',     bg: 'rgba(34,197,94,0.12)',  border: 'rgba(34,197,94,0.35)',  color: '#16a34a' },
  MEDIUM:   { label: 'Medium',   bg: 'rgba(234,179,8,0.12)',  border: 'rgba(234,179,8,0.35)',  color: '#ca8a04' },
  VERIFIED: { label: 'Verified', bg: 'rgba(139,92,246,0.12)', border: 'rgba(139,92,246,0.35)', color: '#7c3aed' },
};

function DailyTaskRow({ task, locked, completed, onDoTask }) {
  const diff = DIFF_CONFIG[task.difficulty] ?? DIFF_CONFIG.EASY;
  const [hover, setHover] = useState(false);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '0.65rem',
      padding: '1rem 0',
      borderBottom: '1px solid var(--border)',
      opacity: locked ? 0.52 : 1,
      transition: 'opacity 0.2s',
    }}>
      {/* Top row: difficulty badge + points badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.28rem',
          background: locked ? 'var(--surface-alt)' : diff.bg,
          border: `1px solid ${locked ? 'var(--border)' : diff.border}`,
          borderRadius: '999px',
          padding: '0.22rem 0.75rem',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-body)',
          fontWeight: 700,
          color: locked ? 'var(--text-muted)' : diff.color,
          letterSpacing: '0.03em',
          textTransform: 'uppercase',
          flexShrink: 0,
        }}>
          {locked && (
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          )}
          {locked ? 'Locked' : diff.label}
        </span>

        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.2rem',
          background: completed ? 'rgba(34,197,94,0.1)' : 'rgba(77,184,154,0.1)',
          border: `1px solid ${completed ? 'rgba(34,197,94,0.3)' : 'rgba(77,184,154,0.3)'}`,
          borderRadius: '999px',
          padding: '0.22rem 0.65rem',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-body)',
          fontWeight: 700,
          color: completed ? '#16a34a' : 'var(--brand-primary)',
          flexShrink: 0,
        }}>
          {completed ? '✓ Earned' : `+${task.points} pts`}
        </span>
      </div>

      {/* Task title */}
      <p style={{
        fontFamily: 'var(--font-body)',
        fontSize: '0.88rem',
        fontWeight: 600,
        color: locked ? 'var(--text-muted)' : completed ? 'var(--text-muted)' : 'var(--text-primary)',
        margin: 0,
        lineHeight: 1.5,
        textDecoration: completed ? 'line-through' : 'none',
      }}>
        {task.title}
      </p>

      {/* CTA row */}
      {locked ? (
        <p style={{
          fontFamily: 'var(--font-body)',
          fontSize: '0.72rem',
          color: 'var(--text-muted)',
          margin: 0,
          lineHeight: 1.4,
          display: 'flex',
          alignItems: 'center',
          gap: '0.3rem',
        }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          Unlocks at Advocate tier
        </p>
      ) : completed ? (
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          alignSelf: 'flex-start',
          background: 'rgba(34,197,94,0.1)',
          border: '1.5px solid rgba(34,197,94,0.35)',
          borderRadius: '999px',
          padding: '0.4rem 1rem',
          fontFamily: 'var(--font-body)',
          fontWeight: 700,
          fontSize: '0.78rem',
          color: '#16a34a',
        }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Completed
        </div>
      ) : (
        <button
          onClick={() => onDoTask?.(task)}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            alignSelf: 'flex-start',
            background: hover ? 'var(--brand-primary)' : 'transparent',
            color: hover ? 'var(--text-inverse)' : 'var(--brand-primary)',
            border: `1.5px solid var(--brand-primary)`,
            borderRadius: '999px',
            padding: '0.4rem 1rem',
            fontFamily: 'var(--font-body)',
            fontWeight: 700,
            fontSize: '0.78rem',
            cursor: 'pointer',
            transition: 'background 0.15s, color 0.15s, transform 0.12s',
            transform: hover ? 'scale(1.03)' : 'scale(1)',
          }}
        >
          Do Task
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 5 19 12 12 19"/>
          </svg>
        </button>
      )}
    </div>
  );
}

// ─── Hook: fetch which of today's task IDs the user has already completed ─────
function useCompletedTaskIds(uid) {
  const [completedIds, setCompletedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid || uid === 'anonymous') {
      setLoading(false);
      return;
    }

    const todayKey = getTodayDateKey();
    const startOfDay = new Date(todayKey + 'T00:00:00.000Z');
    const endOfDay   = new Date(todayKey + 'T23:59:59.999Z');

    const q = query(
      collection(db, 'posts'),
      where('user.uid', '==', uid),
      where('completedTaskId', '!=', null),
    );

    getDocs(q)
      .then(snapshot => {
        const ids = new Set();
        snapshot.forEach(doc => {
          const data = doc.data();
          const createdAt = data.createdAt?.toDate?.() ?? null;
          if (createdAt && createdAt >= startOfDay && createdAt <= endOfDay) {
            ids.add(data.completedTaskId);
          }
        });
        setCompletedIds(ids);
      })
      .catch(err => {
        console.error('[DailyTasksCard] failed to fetch completed tasks:', err);
      })
      .finally(() => setLoading(false));
  }, [uid]);

  return { completedIds, loading };
}

// ─── Main exported card ───────────────────────────────────────────────────────
// onViewAll: optional callback fired when the "View all" header button is clicked.
//            Typically passed from a parent that controls routing (e.g. RightNavbar).
export default function DailyTasksCard({ onDoTask, onViewAll }) {
  const user = useCurrentUser();
  const tierIndex = user?.tierIndex ?? 0;
  const uid = user?.uid ?? 'anonymous';

  const [tasks, setTasks] = useState(null);
  const [dateKey, setDateKey] = useState('');

  const { completedIds, loading: completedLoading } = useCompletedTaskIds(uid);

  useEffect(() => {
    const daily = getDailyTasks(uid, tierIndex);
    setTasks(daily);
    setDateKey(daily.dateKey);
  }, [uid, tierIndex]);

  const formattedDate = dateKey
    ? new Date(dateKey + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    : '';

  const isLoading = !tasks || completedLoading;

  return (
    // ↓ onAction={onViewAll} wires the "View all" button to the parent-supplied handler
    <SnapshotCard title="Daily Tasks" icon="daily_tasks_icon" actionLabel="View all" onAction={onViewAll}>
      {isLoading ? (
        <EmptyState message="Loading today's tasks…" />
      ) : (
        <div>
          {/* Date + reset pill */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.65rem 0 0.35rem',
            marginBottom: '0.15rem',
          }}>
            <span style={{
              fontFamily: 'var(--font-body)',
              fontSize: '0.72rem',
              color: 'var(--text-muted)',
              fontWeight: 600,
            }}>
              {formattedDate} · 3 tasks today
            </span>
            <span style={{
              fontFamily: 'var(--font-body)',
              fontSize: '0.66rem',
              color: 'var(--text-muted)',
              background: 'var(--surface-alt)',
              border: '1px solid var(--border)',
              borderRadius: '999px',
              padding: '0.15rem 0.6rem',
              fontWeight: 600,
            }}>
              Resets daily
            </span>
          </div>

          <DailyTaskRow
            task={tasks.easy.task}
            locked={tasks.easy.locked}
            completed={completedIds.has(tasks.easy.task.id)}
            onDoTask={onDoTask}
          />
          <DailyTaskRow
            task={tasks.medium.task}
            locked={tasks.medium.locked}
            completed={completedIds.has(tasks.medium.task.id)}
            onDoTask={onDoTask}
          />
          <div style={{ borderBottom: 'none' }}>
            <DailyTaskRow
              task={tasks.verified.task}
              locked={tasks.verified.locked}
              completed={completedIds.has(tasks.verified.task.id)}
              onDoTask={onDoTask}
            />
          </div>

          {tierIndex < VERIFIED_UNLOCK_TIER_INDEX && (
            <p style={{
              fontFamily: 'var(--font-body)',
              fontSize: '0.7rem',
              color: 'var(--text-muted)',
              margin: '0.75rem 0 0',
              lineHeight: 1.5,
              textAlign: 'center',
            }}>
              Reach <strong style={{ color: '#7c3aed', fontWeight: 700 }}>Advocate</strong> status to unlock Verified tasks
            </p>
          )}
        </div>
      )}
    </SnapshotCard>
  );
}