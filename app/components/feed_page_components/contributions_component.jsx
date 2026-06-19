'use client';

/**
 * contributions_component.jsx
 * Path: app/components/feed_page_components/contributions_component.jsx
 *
 * Caption moderation is now handled entirely by /api/validate-caption
 * (which calls caption_moderation.js → Gemini gemini-2.0-flash).
 *
 * Validation flow:
 *
 *   REGULAR POST
 *     1. Caption present → POST /api/validate-caption
 *        - approved: false → show error banner, stop.
 *        - approved: true  → proceed silently (no message shown).
 *     2. Media attached → moderateAndUploadAll() → /api/moderate-media
 *        (object_detection_model.js; only runs when the user attached files)
 *        - Rejected → show error, stop.
 *     3. Both pass → finalisePost() — no intermediate messages.
 *
 *   TASK POST
 *     1. Caption present → POST /api/validate-caption
 *        - Rejected → show error, stop.
 *     2. POST /api/validate-task-content (task alignment check)
 *        - Rejected → show error, stop.
 *     3. Media attached → uploadTaskMediaAll() → /api/moderate-media
 *        - Rejected → show error, stop.
 *     4. All pass → finalisePost().
 *
 * STREAK WIRING:
 *   incrementStreak(uid) is called inside finalisePost() immediately after
 *   addDoc succeeds. It is fire-and-forget — a streak failure never blocks
 *   or rolls back the post. Both regular posts and task posts qualify.
 *
 * AI TOPIC SUGGEST:
 *   "Suggest topic with AI" pill button appears in the user identity row.
 *   Opens AiTopicTooltip which calls GET /api/suggest-topics.
 *   Selecting a topic triggers a typewriter animation that fills the textarea
 *   with the AI-generated caption. The animation runs at ~28ms per character.
 *   Auto-detects hashtags from the typed-in caption on animation completion.
 *
 * Portal fix (unchanged):
 *   Modal backdrop, spinner, and panel rendered via ReactDOM.createPortal
 *   to avoid stacking-context bleed-through from StoryTile transforms.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { useCurrentUser } from '@/app/lib/user_info';
import UserAvatar from '@/app/components/shared/user_avatar';
import { STATUS_TIERS } from '@/app/utils/pointing_system';
import { getHashtags, addHashtag, normaliseHashtag } from '@/app/utils/sdg_hashtags';
import { db } from '@/app/lib/firebase';
import {
  collection, addDoc, serverTimestamp,
  doc, updateDoc, arrayUnion, arrayRemove, increment,
} from 'firebase/firestore';
import { preFlightCheck } from './media_preview';
import { awardPostCreationPoints, awardPoints } from '@/app/lib/firebase_points';
// ── STREAK WIRING ─────────────────────────────────────────────────────────────
import { incrementStreak } from '@/app/utils/streak_tracker';
// ── AI TOPIC TOOLTIP ──────────────────────────────────────────────────────────
import AiTopicTooltip from './ai_topic_tooltip';

// ── Batangas Bold font-face ───────────────────────────────────────────────────
const BATANGAS_STYLE = `
  @font-face {
    font-family: 'BatangasBold';
    src: url('/assets/fonts/Batangas Bold 700.woff2') format('woff2');
    font-weight: 700;
    font-style: normal;
    font-display: swap;
  }
`;

// ── Constants ─────────────────────────────────────────────────────────────────
const MAX_SECS        = 15;
const MAX_IMAGES      = 5;
const MAX_VIDEOS      = 3;
const MAX_MEDIA       = MAX_IMAGES + MAX_VIDEOS;
const IMAGE_MAX_BYTES = 50  * 1024 * 1024;
const VIDEO_MAX_BYTES = 1.1 * 1024 * 1024 * 1024;

const TYPEWRITER_CHAR_DELAY_MS = 18; // ms per character — fast but readable

const DIFFICULTY_TO_ACTION = {
  EASY:     'TASK_EASY',
  MEDIUM:   'TASK_MEDIUM',
  VERIFIED: 'TASK_VERIFIED',
};

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024)        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function validateFile(file, currentImages, currentVideos) {
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  if (!isImage && !isVideo) return 'Only images and videos are allowed.';
  if (isImage && file.size > IMAGE_MAX_BYTES)
    return `Image "${file.name}" exceeds the 50 MB limit (${formatBytes(file.size)}).`;
  if (isVideo && file.size > VIDEO_MAX_BYTES)
    return `Video "${file.name}" exceeds the 1.1 GB limit (${formatBytes(file.size)}).`;
  if (isImage && currentImages >= MAX_IMAGES)
    return `You can attach up to ${MAX_IMAGES} images per post.`;
  if (isVideo && currentVideos >= MAX_VIDEOS)
    return `You can attach up to ${MAX_VIDEOS} videos per post.`;
  return null;
}

function validateDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration <= MAX_SECS + 0.5); };
    v.onerror         = () => { URL.revokeObjectURL(v.src); resolve(true); };
    v.src = URL.createObjectURL(file);
  });
}

// ── Caption validation helper (calls /api/validate-caption) ──────────────────
async function validateCaption(text) {
  const res  = await fetch('/api/validate-caption', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ text }),
  });
  const data = await res.json();
  return data;
}

// ── Portal wrapper ────────────────────────────────────────────────────────────
function BodyPortal({ children }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  return createPortal(children, document.body);
}

// ── Done Pill Button ──────────────────────────────────────────────────────────
export function DonePillButton({ onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.65rem',
        border: 'none', borderRadius: '999px',
        padding: '0.52rem 1rem 0.52rem 0.52rem',
        background: hovered ? 'var(--brand-accent, #3ab882)' : 'var(--brand-primary)',
        cursor: 'pointer',
        fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.9rem',
        color: '#fff',
        transition: 'background 0.18s, transform 0.15s, box-shadow 0.15s',
        transform: hovered ? 'scale(1.02)' : 'scale(1)',
        boxShadow: hovered ? '0 6px 20px rgba(77,184,154,0.45)' : '0 2px 10px rgba(77,184,154,0.25)',
      }}
    >
      <div style={{
        width: 32, height: 32, borderRadius: '50%',
        background: 'rgba(255,255,255,0.25)',
        display: 'grid', placeItems: 'center', flexShrink: 0,
      }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
          stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      Done
    </button>
  );
}

// ── Error Banner ──────────────────────────────────────────────────────────────
function ErrorBanner({ message }) {
  return (
    <p style={{
      fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#ef4444', margin: 0,
      background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
      borderRadius: 'var(--radius-md)', padding: '0.5rem 0.75rem',
    }}>
      ⚠ {message}
    </p>
  );
}

// ── Quota Badge ───────────────────────────────────────────────────────────────
function QuotaBadge({ quota }) {
  if (!quota) return null;
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
      {['images', 'videos'].map(type => {
        const q     = quota[type];
        const empty = q.remaining === 0;
        const emoji = type === 'images' ? '🖼' : '▶';
        return (
          <span key={type} style={{
            fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 600,
            background: empty ? 'rgba(239,68,68,0.08)' : 'var(--surface-alt)',
            border: `1px solid ${empty ? 'rgba(239,68,68,0.3)' : 'var(--card-border)'}`,
            color: empty ? '#ef4444' : 'var(--text-muted)',
            borderRadius: '999px', padding: '0.15rem 0.55rem',
          }}>
            {emoji} {q.remaining}/{q.limit} {type} today
          </span>
        );
      })}
    </div>
  );
}

// ── Media Preview Card ────────────────────────────────────────────────────────
function MediaPreviewCard({ item, index, onReplace, onRemove }) {
  const isVideo    = item.file.type.startsWith('video/');
  const replaceRef = useRef(null);
  return (
    <div style={{
      position: 'relative', borderRadius: 'var(--radius-md)',
      border: '1.5px solid var(--card-border)', overflow: 'hidden',
      background: 'var(--surface-alt)', flexShrink: 0, width: '160px',
    }}>
      <div style={{ position: 'relative', width: '160px', height: '120px', background: '#000' }}>
        {isVideo
          ? <video src={item.previewUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline preload="metadata" />
          : <img src={item.previewUrl} alt={`preview-${index}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        }
        <div style={{
          position: 'absolute', top: 6, left: 6,
          background: 'rgba(0,0,0,0.65)', borderRadius: '999px',
          padding: '2px 8px', fontSize: '0.63rem',
          fontFamily: 'var(--font-body)', fontWeight: 700, color: '#fff',
        }}>
          {isVideo ? '▶ VIDEO' : '🖼 IMAGE'}
        </div>
        <button
          onClick={() => onRemove(index)}
          aria-label="Remove"
          style={{
            position: 'absolute', top: 6, right: 6,
            width: 22, height: 22, borderRadius: '50%',
            background: 'rgba(239,68,68,0.9)', border: 'none',
            color: '#fff', fontSize: '0.7rem', cursor: 'pointer',
            display: 'grid', placeItems: 'center', fontWeight: 700,
          }}
        >✕</button>
      </div>
      <div style={{ padding: '0.4rem 0.5rem 0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.67rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {item.file.name}
        </span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
          {formatBytes(item.file.size)}
        </span>
        <button
          onClick={() => replaceRef.current?.click()}
          style={{
            background: 'var(--card-bg)', border: '1.5px solid var(--card-border)',
            borderRadius: 'var(--radius-pill)', padding: '0.22rem 0.5rem',
            fontFamily: 'var(--font-body)', fontSize: '0.67rem', fontWeight: 700,
            color: 'var(--brand-primary)', cursor: 'pointer',
          }}
        >↺ Replace</button>
        <input
          ref={replaceRef} type="file" accept="image/*,video/*" style={{ display: 'none' }}
          onChange={e => { if (e.target.files?.[0]) onReplace(index, e.target.files[0]); e.target.value = ''; }}
        />
      </div>
    </div>
  );
}

// ── Trigger Button ────────────────────────────────────────────────────────────
function ContributeTriggerButton({ onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <>
      <style>{BATANGAS_STYLE}</style>
      <button
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex', alignItems: 'center', gap: '0.65rem',
          background: hovered ? 'var(--brand-accent, #3ab882)' : 'var(--brand-primary)',
          border: 'none', borderRadius: '999px',
          padding: '0.55rem 1rem 0.55rem 0.55rem', cursor: 'pointer',
          transition: 'background 0.18s, transform 0.15s, box-shadow 0.15s',
          transform: hovered ? 'scale(1.02)' : 'scale(1)',
          boxShadow: hovered ? '0 6px 20px rgba(77,184,154,0.45)' : '0 2px 10px rgba(77,184,154,0.25)',
          width: '100%', maxWidth: '480px', boxSizing: 'border-box',
        }}
      >
        <div style={{
          width: 38, height: 38, borderRadius: '50%',
          background: 'rgba(255,255,255,0.25)',
          display: 'grid', placeItems: 'center', flexShrink: 0,
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.8" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </div>
        <span style={{
          fontFamily: "'BatangasBold', var(--font-display, sans-serif)",
          fontWeight: 700, fontSize: '1rem',
          color: 'var(--text-inverse)', flex: 1,
          textAlign: 'left', letterSpacing: '0.01em',
        }}>
          Start Contributing
        </span>
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
          </svg>
        </div>
      </button>
    </>
  );
}

// ── Post Success Banner ───────────────────────────────────────────────────────
function PostSuccessBanner({ post, onDone, user, taskCompleted }) {
  const [isBoosted,  setIsBoosted]  = useState(false);
  const [boostCount, setBoostCount] = useState(post.boostCount ?? 0);

  const handleBoost = async () => {
    if (!user?.uid) return;
    const newBoosted = !isBoosted;
    setIsBoosted(newBoosted);
    setBoostCount(prev => newBoosted ? prev + 1 : Math.max(0, prev - 1));

    const userSnapshot = {
      uid:       user.uid,
      firstName: user.firstName ?? '',
      lastName:  user.lastName  ?? '',
      photoURL:  user.photoURL  ?? null,
    };

    try {
      await updateDoc(doc(db, 'posts', post.id), newBoosted
        ? { boostedBy: arrayUnion(user.uid), boostedByUsers: arrayUnion(userSnapshot), boostCount: increment(1)  }
        : { boostedBy: arrayRemove(user.uid), boostedByUsers: arrayRemove(userSnapshot), boostCount: increment(-1) }
      );
    } catch (err) {
      console.error('[PostSuccessBanner] boost error:', err.message);
      setIsBoosted(!newBoosted);
      setBoostCount(prev => newBoosted ? prev - 1 : prev + 1);
    }
  };

  const pillBase = {
    display: 'flex', alignItems: 'center', gap: '0.65rem',
    border: 'none', borderRadius: '999px',
    padding: '0.52rem 1rem 0.52rem 0.52rem',
    cursor: 'pointer', fontFamily: 'var(--font-body)',
    fontWeight: 800, fontSize: '0.9rem',
    transition: 'background 0.18s, transform 0.15s, box-shadow 0.15s',
    boxShadow: '0 2px 10px rgba(77,184,154,0.25)',
  };
  const iconCircle = {
    width: 32, height: 32, borderRadius: '50%',
    background: 'rgba(255,255,255,0.25)',
    display: 'grid', placeItems: 'center', flexShrink: 0,
  };

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: '1.1rem', padding: '2rem 1.5rem', textAlign: 'center',
      animation: 'ccSuccessIn 0.3s cubic-bezier(.34,1.56,.64,1)',
    }}>
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: 'rgba(77,184,154,0.15)', border: '2px solid var(--brand-primary)',
        display: 'grid', placeItems: 'center',
      }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none"
          stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>

      <div>
        <p style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)', margin: '0 0 0.3rem' }}>
          Your contribution is live! 🎉
        </p>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
          Help spread awareness — boost or share your post to inspire others.
        </p>
      </div>

      {taskCompleted && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.6rem',
          background: 'rgba(124,58,237,0.08)', border: '1.5px solid rgba(124,58,237,0.3)',
          borderRadius: 'var(--radius-lg)', padding: '0.65rem 1rem',
          width: '100%', boxSizing: 'border-box',
          animation: 'ccSuccessIn 0.35s 0.1s cubic-bezier(.34,1.56,.64,1) both',
        }}>
          <div style={{
            width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
            background: 'rgba(124,58,237,0.12)', display: 'grid', placeItems: 'center',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
            </svg>
          </div>
          <div style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
            <p style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.78rem', color: '#7c3aed', margin: '0 0 0.1rem' }}>
              Daily Task Completed! +{taskCompleted.points} bonus CP
            </p>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {taskCompleted.title}
            </p>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={handleBoost}
          style={{ ...pillBase, background: isBoosted ? 'var(--brand-accent, #3ab882)' : 'var(--brand-primary)', color: '#fff' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-accent, #3ab882)'; e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(77,184,154,0.45)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = isBoosted ? 'var(--brand-accent, #3ab882)' : 'var(--brand-primary)'; e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 2px 10px rgba(77,184,154,0.25)'; }}
        >
          <div style={iconCircle}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/>
              <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>
              <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/>
              <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>
            </svg>
          </div>
          <span style={{ flex: 1, textAlign: 'left', color: '#fff' }}>
            {isBoosted ? 'Boosted!' : 'Boost Contribution'}
          </span>
          {boostCount > 0 && (
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,255,255,0.22)', display: 'grid', placeItems: 'center', fontSize: '0.72rem', fontWeight: 800, color: '#fff' }}>
              {boostCount}
            </div>
          )}
        </button>

        <button
          onClick={() => {
            if (navigator.share) {
              navigator.share({ title: 'SDG Contribution', text: post.text, url: window.location.href }).catch(() => {});
            } else {
              navigator.clipboard?.writeText(window.location.href);
            }
          }}
          style={{ ...pillBase, background: 'var(--brand-primary)', color: '#fff' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--brand-accent, #3ab882)'; e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(77,184,154,0.45)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--brand-primary)'; e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 2px 10px rgba(77,184,154,0.25)'; }}
        >
          <div style={iconCircle}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
              <polyline points="16 6 12 2 8 6"/>
              <line x1="12" y1="2" x2="12" y2="15"/>
            </svg>
          </div>
          <span style={{ flex: 1, textAlign: 'left', color: '#fff' }}>Share Post</span>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </button>

        <DonePillButton onClick={onDone} />
      </div>

      <style>{`
        @keyframes ccSuccessIn {
          from { opacity: 0; transform: scale(0.92) translateY(8px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);   }
        }
      `}</style>
    </div>
  );
}

// ── Task Context Banner ───────────────────────────────────────────────────────
function TaskContextBanner({ task }) {
  const DIFF_COLOR = {
    EASY:     { bg: 'rgba(34,197,94,0.1)',   border: 'rgba(34,197,94,0.3)',   color: '#16a34a' },
    MEDIUM:   { bg: 'rgba(234,179,8,0.1)',   border: 'rgba(234,179,8,0.3)',   color: '#ca8a04' },
    VERIFIED: { bg: 'rgba(139,92,246,0.1)',  border: 'rgba(139,92,246,0.3)',  color: '#7c3aed' },
  };
  const dc = DIFF_COLOR[task.difficulty] ?? DIFF_COLOR.EASY;

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
      background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)',
      borderRadius: 'var(--radius-md)', padding: '0.75rem 0.9rem',
    }}>
      <div style={{
        width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
        background: dc.bg, border: `1.5px solid ${dc.border}`,
        display: 'grid', placeItems: 'center',
      }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={dc.color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 800,
            textTransform: 'uppercase', letterSpacing: '0.06em',
            color: dc.color, background: dc.bg, border: `1px solid ${dc.border}`,
            borderRadius: '999px', padding: '0.1rem 0.5rem',
          }}>
            {task.difficulty} TASK
          </span>
        </div>

        <p style={{
          fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
          color: 'var(--text-primary)', margin: '0 0 0.35rem', lineHeight: 1.4,
        }}>
          {task.title}
        </p>

        <p style={{
          fontFamily: 'var(--font-body)', fontSize: '0.67rem', color: 'var(--text-muted)', margin: '0 0 0.35rem', lineHeight: 1.4,
          display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap',
        }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          Required hashtags — cannot be removed:
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
          {task.hashtags.map(tag => (
            <span key={tag} style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
              background: dc.bg, border: `1.5px solid ${dc.border}`,
              borderRadius: '999px', padding: '0.18rem 0.6rem',
              fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 700, color: dc.color,
            }}>
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── AI Suggest Button (pill) ──────────────────────────────────────────────────
function AiSuggestButton({ onClick, active, anchorRef }) {
  const [hovered, setHovered] = useState(false);
  const isOn = active || hovered;
  return (
    <button
      ref={anchorRef}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label="Suggest topic with AI"
      aria-expanded={active}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
        background: active
          ? 'var(--brand-primary)'
          : isOn
            ? 'rgba(77,184,154,0.18)'
            : 'rgba(77,184,154,0.10)',
        border: `1.5px solid ${active ? 'var(--brand-primary)' : 'rgba(77,184,154,0.40)'}`,
        borderRadius: '999px',
        padding: '0.28rem 0.72rem 0.28rem 0.45rem',
        cursor: 'pointer',
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem',
        color: active ? '#fff' : 'var(--brand-primary)',
        transition: 'background 0.15s, border-color 0.15s, color 0.15s, transform 0.12s',
        transform: isOn ? 'scale(1.02)' : 'scale(1)',
        flexShrink: 0,
        whiteSpace: 'nowrap',
      }}
    >
      {/* Sparkle / AI icon */}
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        background: active ? 'rgba(255,255,255,0.25)' : 'rgba(77,184,154,0.20)',
        display: 'grid', placeItems: 'center', flexShrink: 0,
      }}>
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none"
          stroke={active ? '#fff' : 'var(--brand-primary)'}
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a10 10 0 1 0 10 10"/>
          <path d="m16 8 1.5 1.5"/>
          <path d="M22 2 12 12"/>
        </svg>
      </div>
      Suggest topic with AI
      {/* Caret */}
      <svg
        width="8" height="8" viewBox="0 0 24 24" fill="none"
        stroke={active ? '#fff' : 'var(--brand-primary)'}
        strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
        style={{ transform: active ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.18s' }}
      >
        <polyline points="6 9 12 15 18 9"/>
      </svg>
    </button>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function ContributeModal({
  isOpen,
  onClose,
  user,
  onPostSubmitted,
  onAwardResult,
  lockedTask = null,
}) {
  const [text,             setText]             = useState('');
  const [mediaItems,       setMediaItems]       = useState([]);
  const [mediaError,       setMediaError]       = useState(null);
  const [submitting,       setSubmitting]       = useState(false);
  const [spinnerStage,     setSpinnerStage]     = useState('posting');
  const [submitError,      setSubmitError]      = useState(null);
  const [selectedTags,     setSelectedTags]     = useState([]);
  const [hashtagList,      setHashtagList]      = useState(() => getHashtags());
  const [hashQuery,        setHashQuery]        = useState('');
  const [hashDropOpen,     setHashDropOpen]     = useState(false);
  const [hashCursor,       setHashCursor]       = useState(0);
  const [newTagInput,      setNewTagInput]      = useState('');
  const [newTagError,      setNewTagError]      = useState(null);
  const [newTagMatch,      setNewTagMatch]      = useState(null);
  const [autoDetectedTags, setAutoDetectedTags] = useState(new Set());
  const [quota,            setQuota]            = useState(null);
  const [postedSnapshot,   setPostedSnapshot]   = useState(null);
  const [completedTask,    setCompletedTask]    = useState(null);

  // ── AI Topic Suggest state ─────────────────────────────────────────────────
  const [aiTooltipOpen,    setAiTooltipOpen]    = useState(false);
  const [isTypewriting,    setIsTypewriting]    = useState(false);
  const aiButtonRef = useRef(null);
  const typewriterRef = useRef(null); // holds the active interval/timeout id

  const lockedTags = lockedTask ? new Set(lockedTask.hashtags) : new Set();

  const fileInputRef  = useRef(null);
  const textareaRef   = useRef(null);
  const dropdownRef   = useRef(null);
  const mediaItemsRef = useRef(mediaItems);
  useEffect(() => { mediaItemsRef.current = mediaItems; }, [mediaItems]);

  const firstName = user?.firstName ?? '';
  const fullName  = user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email : '…';
  const campus    = user?.campus    ?? '';
  const photoURL  = user?.photoURL  ?? null;
  const tierIndex = user?.tierIndex ?? 0;
  const tier      = STATUS_TIERS?.[tierIndex] ?? null;

  const placeholder    = firstName ? `What SDG is in your mind right now, ${firstName}?` : 'What SDG is in your mind right now?';
  const imageCount     = mediaItems.filter(m => m.file.type.startsWith('image/')).length;
  const videoCount     = mediaItems.filter(m => m.file.type.startsWith('video/')).length;
  const attachDisabled = imageCount >= MAX_IMAGES && videoCount >= MAX_VIDEOS;

  useEffect(() => {
    if (lockedTask?.hashtags?.length) {
      setSelectedTags(prev => {
        const merged = new Set(prev);
        lockedTask.hashtags.forEach(t => merged.add(t));
        return [...merged];
      });
    }
  }, [lockedTask]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      setTimeout(() => textareaRef.current?.focus(), 120);
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  useEffect(() => {
    return () => { mediaItemsRef.current.forEach(m => URL.revokeObjectURL(m.previewUrl)); };
  }, []);

  // Cleanup typewriter on unmount
  useEffect(() => {
    return () => { if (typewriterRef.current) clearTimeout(typewriterRef.current); };
  }, []);

  const detectHashtagsInText = useCallback((val) => {
    const rawMatches = [...val.matchAll(/#(\w+)/g)].map(m => m[1]);
    if (rawMatches.length === 0) return [];
    return hashtagList.filter(tag =>
      rawMatches.some(raw => normaliseHashtag(raw).toLowerCase() === normaliseHashtag(tag).toLowerCase())
    );
  }, [hashtagList]);

  const commitFile = useCallback((file) => {
    setMediaItems(prev => [...prev, { file, previewUrl: URL.createObjectURL(file) }]);
  }, []);

  const commitReplace = useCallback((index, file) => {
    setMediaItems(prev => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      URL.revokeObjectURL(next[index].previewUrl);
      next[index] = { file, previewUrl: URL.createObjectURL(file) };
      return next;
    });
  }, []);

  const addFiles = useCallback(async (files) => {
    setMediaError(null);
    const incoming = Array.from(files);
    const snapshot = mediaItemsRef.current;
    let imgs = snapshot.filter(m => m.file.type.startsWith('image/')).length;
    let vids = snapshot.filter(m => m.file.type.startsWith('video/')).length;
    for (const file of incoming) {
      if (imgs + vids >= MAX_MEDIA) { setMediaError(`You can attach up to ${MAX_IMAGES} images and ${MAX_VIDEOS} videos per post.`); return; }
      const err = validateFile(file, imgs, vids);
      if (err) { setMediaError(err); return; }
      if (file.type.startsWith('video/')) {
        const check = await preFlightCheck(file);
        if (!check.ok) { setMediaError(check.reason); return; }
        const ok = await validateDuration(file);
        if (!ok) { setMediaError(`Please upload a video shorter than ${MAX_SECS} seconds. Use your phone's gallery to trim it first!`); return; }
        vids++;
      } else { imgs++; }
      commitFile(file);
    }
  }, [commitFile]);

  const replaceMedia = useCallback(async (index, newFile) => {
    setMediaError(null);
    const snapshot = mediaItemsRef.current;
    const existing = snapshot[index];
    if (!existing) return;
    const wasImage = existing.file.type.startsWith('image/');
    const wasVideo = existing.file.type.startsWith('video/');
    const imgs = snapshot.filter(m => m.file.type.startsWith('image/')).length - (wasImage ? 1 : 0);
    const vids = snapshot.filter(m => m.file.type.startsWith('video/')).length - (wasVideo ? 1 : 0);
    const err = validateFile(newFile, imgs, vids);
    if (err) { setMediaError(err); return; }
    if (newFile.type.startsWith('video/')) {
      const check = await preFlightCheck(newFile);
      if (!check.ok) { setMediaError(check.reason); return; }
      const ok = await validateDuration(newFile);
      if (!ok) { setMediaError(`Please upload a video shorter than ${MAX_SECS} seconds.`); return; }
    }
    commitReplace(index, newFile);
  }, [commitReplace]);

  const removeMedia = useCallback((index) => {
    setMediaItems(prev => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      URL.revokeObjectURL(next[index].previewUrl);
      next.splice(index, 1);
      return next;
    });
  }, []);

  const resetState = useCallback(() => {
    setText(''); setMediaItems([]); setMediaError(null); setSubmitError(null);
    setSelectedTags(lockedTask?.hashtags ? [...lockedTask.hashtags] : []);
    setAutoDetectedTags(new Set());
    setHashQuery(''); setHashDropOpen(false);
    setNewTagInput(''); setNewTagError(null); setNewTagMatch(null);
    setPostedSnapshot(null); setCompletedTask(null);
    setAiTooltipOpen(false); setIsTypewriting(false);
    if (typewriterRef.current) { clearTimeout(typewriterRef.current); typewriterRef.current = null; }
  }, [lockedTask]);

  const handleClose = useCallback(() => {
    mediaItemsRef.current.forEach(m => URL.revokeObjectURL(m.previewUrl));
    resetState();
    onClose();
  }, [onClose, resetState]);

  // ── Typewriter animation ────────────────────────────────────────────────────
  /**
   * Animates caption text into the textarea character by character.
   * After completion, runs hashtag detection on the full string.
   */
  const runTypewriter = useCallback((caption) => {
    // Cancel any in-progress animation
    if (typewriterRef.current) {
      clearTimeout(typewriterRef.current);
      typewriterRef.current = null;
    }

    setText('');
    setIsTypewriting(true);
    setHashDropOpen(false);
    setAutoDetectedTags(new Set());

    let charIndex = 0;

    const tick = () => {
      charIndex++;
      const partial = caption.slice(0, charIndex);
      setText(partial);

      // Scroll textarea to bottom as text grows
      if (textareaRef.current) {
        textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
      }

      if (charIndex < caption.length) {
        typewriterRef.current = setTimeout(tick, TYPEWRITER_CHAR_DELAY_MS);
      } else {
        // Animation complete — run hashtag detection on full text
        typewriterRef.current = null;
        setIsTypewriting(false);

        const allHashtags = getHashtags();
        const rawMatches  = [...caption.matchAll(/#(\w+)/g)].map(m => m[1]);
        if (rawMatches.length > 0) {
          const matched = allHashtags.filter(tag =>
            rawMatches.some(raw => normaliseHashtag(raw).toLowerCase() === normaliseHashtag(tag).toLowerCase())
          );
          if (matched.length > 0) {
            setSelectedTags(prev => {
              const merged = new Set([...prev, ...matched]);
              return [...merged];
            });
            setAutoDetectedTags(new Set(matched));
          }
        }

        // Focus textarea after animation
        setTimeout(() => textareaRef.current?.focus(), 50);
      }
    };

    typewriterRef.current = setTimeout(tick, TYPEWRITER_CHAR_DELAY_MS);
  }, []);

  // ── Handle topic selection from tooltip ────────────────────────────────────
  const handleTopicSelect = useCallback((topic) => {
    setAiTooltipOpen(false);
    setSubmitError(null);

    // Small delay so tooltip close animation plays first
    setTimeout(() => {
      runTypewriter(topic.caption);
    }, 80);
  }, [runTypewriter]);

  // ── Media upload helpers ────────────────────────────────────────────────────

  async function moderateAndUploadAll(items, postText, uid) {
    const approved = [];
    for (const { file } of items) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('uid', uid);
      fd.append('postText', postText);
      const res  = await fetch('/api/moderate-media', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.quota) setQuota(data.quota);
      if (res.status === 429) throw new Error(data.error ?? 'Daily upload limit reached. Resets at midnight UTC.');
      if (!res.ok || !data.approved) throw new Error(data.error ?? data.reason ?? `"${file.name}" was rejected — content doesn't appear to be SDG-related.`);
      approved.push({
        url: data.url, publicId: data.publicId, resourceType: data.resourceType,
        width: data.width, height: data.height, duration: data.duration,
        sdgsDetected: data.sdgsDetected ?? [],
        mimeType: file.type, fileName: file.name,
      });
    }
    return approved;
  }

  async function uploadTaskMediaAll(items, uid) {
    const uploaded = [];
    for (const { file } of items) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('uid', uid);
      fd.append('taskPost', 'true');
      const res  = await fetch('/api/moderate-media', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.quota) setQuota(data.quota);
      if (res.status === 429) throw new Error(data.error ?? 'Daily upload limit reached. Resets at midnight UTC.');
      if (!res.ok) throw new Error(data.error ?? `Failed to upload "${file.name}". Please try again.`);
      uploaded.push({
        url: data.url, publicId: data.publicId, resourceType: data.resourceType,
        width: data.width, height: data.height, duration: data.duration,
        sdgsDetected: data.sdgsDetected ?? [],
        mimeType: file.type, fileName: file.name,
      });
    }
    return uploaded;
  }

  // ── Submit ──────────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (!text.trim() && mediaItems.length === 0) return;
    if (isTypewriting) return; // don't submit mid-animation
    setSubmitError(null);
    setSubmitting(true);

    if (selectedTags.length === 0) {
      setSubmitError('Please select at least one SDG hashtag before posting.');
      setSubmitting(false);
      return;
    }

    const captionText = text.trim();

    // ── TASK POST PATH ──────────────────────────────────────────────────────
    if (lockedTask) {

      if (captionText) {
        setSpinnerStage('validating');
        let captionResult;
        try {
          captionResult = await validateCaption(captionText);
        } catch (err) {
          console.error('[ContributeModal] Caption validation fetch error:', err);
          captionResult = { approved: true };
        }

        if (!captionResult.approved) {
          setSubmitError(captionResult.reason ?? 'Your caption was rejected. Please review and try again.');
          setSubmitting(false);
          return;
        }
      }

      try {
        setSpinnerStage('moderating');
        const fd = new FormData();
        fd.append('taskId',          lockedTask.id);
        fd.append('taskTitle',       lockedTask.title);
        fd.append('taskDescription', lockedTask.description ?? '');
        if (captionText) fd.append('caption', captionText);
        mediaItems.forEach(({ file }) => fd.append('file', file));

        const res  = await fetch('/api/validate-task-content', { method: 'POST', body: fd });
        const data = await res.json();

        if (!res.ok || !data.relevant) {
          setSubmitError(data.reason ?? `Your post doesn't match the task: "${lockedTask.title}". Please review the task and try again.`);
          setSubmitting(false);
          return;
        }
      } catch (err) {
        console.error('[ContributeModal] Task validation error:', err);
        setSubmitError('Failed to validate content against task. Please try again.');
        setSubmitting(false);
        return;
      }

      let approvedMedia = [];
      if (mediaItems.length > 0) {
        if (!user?.uid) { setSubmitError('You must be signed in to upload media.'); setSubmitting(false); return; }
        try {
          setSpinnerStage('uploading');
          approvedMedia = await uploadTaskMediaAll(mediaItems, user.uid);
        } catch (err) {
          setSubmitError(err.message);
          setSubmitting(false);
          return;
        }
      }

      return await finalisePost(approvedMedia, lockedTask);
    }

    // ── REGULAR POST PATH ───────────────────────────────────────────────────

    if (!captionText) {
      setSubmitError('Please add a caption describing your SDG-related activity before posting.');
      setSubmitting(false);
      return;
    }

    setSpinnerStage('validating');
    let captionResult;
    try {
      captionResult = await validateCaption(captionText);
    } catch (err) {
      console.error('[ContributeModal] Caption validation fetch error:', err);
      captionResult = { approved: true };
    }

    if (!captionResult.approved) {
      setSubmitError(captionResult.reason ?? 'Your caption was rejected. Please review and try again.');
      setSubmitting(false);
      return;
    }

    let approvedMedia = [];
    if (mediaItems.length > 0) {
      if (!user?.uid) { setSubmitError('You must be signed in to upload media.'); setSubmitting(false); return; }
      try {
        setSpinnerStage('uploading');
        approvedMedia = await moderateAndUploadAll(mediaItems, captionText, user.uid);
      } catch (err) {
        setSubmitError(err.message);
        setSubmitting(false);
        return;
      }
    }

    await finalisePost(approvedMedia, null);
  };

  // ── Finalise post ───────────────────────────────────────────────────────────

  async function finalisePost(approvedMedia, taskForThisPost) {
    setSpinnerStage('posting');
    const firestoreMedia   = approvedMedia.map(({ previewUrl: _ignored, ...rest }) => rest);
    const serializableTier = tier
      ? { label: tier.label ?? null, tierColor: tier.tierColor ?? null, src: tier.src ?? null }
      : null;

    const firestorePayload = {
      text, hashtags: [...selectedTags], mediaItems: firestoreMedia,
      user: {
        uid:       user?.uid       ?? null,
        email:     user?.email     ?? null,
        firstName: user?.firstName ?? null,
        lastName:  user?.lastName  ?? null,
        campus:    user?.campus    ?? null,
        photoURL:  user?.photoURL  ?? null,
      },
      tier: serializableTier, boostCount: 0, boostedBy: [], boostedByUsers: [],
      ...(taskForThisPost ? { completedTaskId: taskForThisPost.id } : {}),
      createdAt: serverTimestamp(),
    };

    let docRef;
    try {
      docRef = await addDoc(collection(db, 'posts'), firestorePayload);
    } catch (err) {
      setSubmitError('Post could not be saved. Please try again.');
      setSubmitting(false);
      return;
    }

    // ── STREAK: increment after successful post (fire-and-forget) ──────────
    if (user?.uid) {
      incrementStreak(user.uid).catch(err =>
        console.warn('[ContributeModal] incrementStreak failed silently:', err.message)
      );
    }

    // ── Award points and surface rank-up modal ──────────────────────────────
    if (user?.uid) {
      const [postResult, taskResult] = await Promise.all([
        awardPostCreationPoints(user.uid, firestoreMedia)
          .catch(err => { console.error('[ContributeModal] post creation points failed:', err); return null; }),
        taskForThisPost
          ? awardPoints(user.uid, DIFFICULTY_TO_ACTION[taskForThisPost.difficulty], taskForThisPost.points)
              .catch(err => { console.error('[ContributeModal] task points failed:', err); return null; })
          : Promise.resolve(null),
      ]);

      if (onAwardResult) {
        if (postResult) onAwardResult(postResult);
        if (taskResult) onAwardResult(taskResult);
      }
    }

    const snapshot = {
      id: docRef.id, text, hashtags: [...selectedTags], mediaItems: approvedMedia,
      user, tier, boostCount: 0, boostedBy: [], boostedByUsers: [], createdAt: new Date(),
    };

    resetState();
    setPostedSnapshot(snapshot);
    setCompletedTask(taskForThisPost);
    onPostSubmitted(snapshot);
    setSubmitting(false);
  }

  // ── Hashtag helpers ─────────────────────────────────────────────────────────

  const toggleTag = (tag) => {
    if (lockedTags.has(tag)) return;
    setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
    setAutoDetectedTags(prev => { const next = new Set(prev); next.delete(tag); return next; });
  };

  const dropdownTags = hashtagList.filter(t => t.toLowerCase().includes(hashQuery.toLowerCase())).slice(0, 8);

  const handleTextChange = (e) => {
    if (isTypewriting) return; // block manual edit during animation
    const val = e.target.value;
    setText(val);
    const matched = detectHashtagsInText(val);
    setSelectedTags(prev => {
      const merged = new Set(prev);
      matched.forEach(t => merged.add(t));
      prev.forEach(t => { if (!matched.includes(t) && autoDetectedTags.has(t) && !lockedTags.has(t)) merged.delete(t); });
      return [...merged];
    });
    setAutoDetectedTags(prev => {
      const next = new Set(prev);
      matched.forEach(t => next.add(t));
      prev.forEach(t => { if (!matched.includes(t)) next.delete(t); });
      return next;
    });
    const pos    = e.target.selectionStart;
    const before = val.slice(0, pos);
    const match  = before.match(/#(\S*)$/);
    if (match) { setHashQuery(match[1]); setHashDropOpen(true); setHashCursor(0); }
    else { setHashDropOpen(false); setHashQuery(''); }
  };

  const pickTag = (tag) => {
    const ta     = textareaRef.current;
    const pos    = ta.selectionStart;
    const before = text.slice(0, pos);
    const after  = text.slice(pos);
    const replaced = before.replace(/#(\S*)$/, tag + ' ');
    setText(replaced + after);
    setHashDropOpen(false); setHashQuery('');
    if (!selectedTags.includes(tag)) setSelectedTags(prev => [...prev, tag]);
    setAutoDetectedTags(prev => new Set([...prev, tag]));
    setTimeout(() => { ta.focus(); ta.setSelectionRange(replaced.length, replaced.length); }, 0);
  };

  const handleTextKeyDown = (e) => {
    if (isTypewriting) { e.preventDefault(); return; } // block keys during animation
    if (!hashDropOpen) return;
    if      (e.key === 'ArrowDown') { e.preventDefault(); setHashCursor(c => Math.min(c + 1, dropdownTags.length - 1)); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); setHashCursor(c => Math.max(c - 1, 0)); }
    else if ((e.key === 'Enter' || e.key === 'Tab') && dropdownTags[hashCursor]) { e.preventDefault(); pickTag(dropdownTags[hashCursor]); }
    else if (e.key === 'Escape') setHashDropOpen(false);
  };

  const handleNewTagChange = (e) => {
    const raw = e.target.value;
    setNewTagInput(raw); setNewTagError(null);
    if (!raw.trim()) { setNewTagMatch(null); return; }
    const norm  = normaliseHashtag(raw.trim()).toLowerCase();
    const found = hashtagList.find(t => t.toLowerCase() === norm);
    setNewTagMatch(found || null);
  };

  const handleAddNewTag = () => {
    setNewTagError(null);
    if (!newTagInput.trim()) return;
    if (newTagMatch) {
      if (!selectedTags.includes(newTagMatch)) setSelectedTags(prev => [...prev, newTagMatch]);
      setNewTagInput(''); setNewTagMatch(null); return;
    }
    const result = addHashtag(newTagInput.trim());
    if (result.added) {
      setHashtagList(getHashtags());
      setSelectedTags(prev => [...prev, result.tag]);
      setNewTagInput(''); setNewTagMatch(null);
    } else {
      setNewTagError(result.reason);
    }
  };

  const totalSize = mediaItems.reduce((acc, m) => acc + m.file.size, 0);
  const canSubmit = !submitting && !isTypewriting && (text.trim().length > 0 || mediaItems.length > 0) && selectedTags.length > 0;

  if (!isOpen) return null;

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <BodyPortal>
      <>
        {/* Backdrop */}
        <div
          onClick={handleClose}
          style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.6)',
            zIndex: 9999,
            backdropFilter: 'blur(3px)',
            animation: 'ccBackdropIn 0.18s ease',
          }}
        />

        {/* Spinner (above modal) */}
        {submitting && (
          <div style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
            zIndex: 10001,
            display: 'grid', placeItems: 'center',
          }}>
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
              background: 'var(--card-bg)', border: '2px solid var(--card-border)',
              borderRadius: 'var(--radius-lg)', padding: '2rem 2.5rem',
              boxShadow: '0 24px 64px rgba(0,0,0,0.4)', minWidth: 260, textAlign: 'center',
            }}>
              <div style={{
                width: 48, height: 48,
                border: '4px solid var(--card-border)', borderTopColor: 'var(--brand-primary)',
                borderRadius: '50%', animation: 'ccSpinAnim 0.75s linear infinite',
              }} />
              <span style={{
                fontFamily: 'var(--font-body)', fontWeight: 700,
                fontSize: '0.95rem', color: 'var(--text-primary)', maxWidth: 220,
              }}>
                {{
                  validating: 'Checking your caption…',
                  moderating: 'Validating your post against the task…',
                  uploading:  'Uploading your media…',
                  posting:    'Posting your contribution…',
                }[spinnerStage] ?? 'Posting your contribution…'}
              </span>
            </div>
          </div>
        )}

        {/* Modal panel */}
        <div style={{
          position: 'fixed', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 10000,
          width: 'min(560px, calc(100vw - 2rem))', maxHeight: 'calc(100vh - 4rem)',
          display: 'flex', flexDirection: 'column',
          background: 'var(--card-bg)', border: '2px solid var(--card-border)',
          borderRadius: 'var(--radius-lg)', boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
          overflow: 'hidden', animation: 'ccModalIn 0.22s cubic-bezier(.34,1.56,.64,1)',
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', borderBottom: '2px solid var(--card-border)', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', color: 'var(--text-primary)', margin: 0 }}>
                {postedSnapshot ? 'Post Submitted!' : lockedTask ? 'Complete Daily Task' : 'Start Contributing'}
              </h2>
              {lockedTask && !postedSnapshot && (
                <span style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 800,
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                  color: '#7c3aed', background: 'rgba(124,58,237,0.1)',
                  border: '1px solid rgba(124,58,237,0.3)',
                  borderRadius: '999px', padding: '0.15rem 0.55rem',
                }}>
                  +{lockedTask.points} Points bonus
                </span>
              )}
            </div>
            <button onClick={handleClose} aria-label="Close modal" style={{ background: 'var(--surface-alt)', border: 'none', borderRadius: '50%', width: 32, height: 32, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1rem' }}>✕</button>
          </div>

          {postedSnapshot ? (
            <PostSuccessBanner post={postedSnapshot} user={user} onDone={handleClose} taskCompleted={completedTask} />
          ) : (
            <>
              <div style={{ flex: 1, overflowY: 'auto', overflowX: 'visible', padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                {lockedTask && <TaskContextBanner task={lockedTask} />}

                {/* User identity row + AI Suggest button */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <UserAvatar photoURL={photoURL} firstName={user?.firstName ?? ''} lastName={user?.lastName ?? ''} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{fullName}</span>
                      {tier && (
                        <>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>·</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.28rem', background: `${tier.tierColor}18`, border: `1px solid ${tier.tierColor}55`, borderRadius: '999px', padding: '0.1rem 0.5rem 0.1rem 0.22rem' }}>
                            <div style={{ width: 15, height: 15, borderRadius: '3px', overflow: 'hidden', flexShrink: 0 }}>
                              <Image src={tier.src} alt={tier.label} width={15} height={15} style={{ objectFit: 'contain' }} />
                            </div>
                            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.67rem', fontWeight: 700, color: tier.tierColor }}>{tier.label}</span>
                          </div>
                        </>
                      )}
                    </div>
                    {campus && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', color: 'var(--text-muted)' }}>{campus}</span>}
                  </div>

                  {/* ── AI Suggest button — right side of identity row ── */}
                  <AiSuggestButton
                    anchorRef={aiButtonRef}
                    active={aiTooltipOpen}
                    onClick={() => setAiTooltipOpen(prev => !prev)}
                  />
                </div>

                <QuotaBadge quota={quota} />

                {/* Textarea + hashtag dropdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0, position: 'relative' }}>
                  <textarea
                    ref={textareaRef} value={text} onChange={handleTextChange} onKeyDown={handleTextKeyDown}
                    placeholder={placeholder} rows={4}
                    readOnly={isTypewriting}
                    style={{
                      width: '100%', resize: 'none',
                      border: '1.5px solid var(--composer-border)',
                      borderRadius: hashDropOpen && dropdownTags.length > 0 ? 'var(--radius-md) var(--radius-md) 0 0' : 'var(--radius-md)',
                      borderBottom: hashDropOpen && dropdownTags.length > 0 ? 'none' : '1.5px solid var(--composer-border)',
                      padding: '0.8rem 1rem', fontFamily: 'var(--font-body)', fontSize: '0.875rem',
                      color: 'var(--text-primary)', background: isTypewriting ? 'var(--surface-alt)' : 'var(--composer-bg)',
                      outline: 'none', lineHeight: 1.6, boxSizing: 'border-box', transition: 'border-radius 0.1s, background 0.15s',
                      cursor: isTypewriting ? 'default' : 'text',
                    }}
                    onFocus={e => { if (!isTypewriting && !(hashDropOpen && dropdownTags.length > 0)) e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
                    onBlur={e  => { if (!(hashDropOpen && dropdownTags.length > 0)) e.currentTarget.style.borderColor = 'var(--composer-border)'; }}
                  />

                  {/* Typewriting indicator */}
                  {isTypewriting && (
                    <div style={{
                      position: 'absolute', bottom: 8, right: 10,
                      display: 'flex', alignItems: 'center', gap: '0.3rem',
                      fontFamily: 'var(--font-body)', fontSize: '0.63rem',
                      color: 'var(--brand-primary)', fontWeight: 700,
                      animation: 'ccSuccessIn 0.2s ease',
                    }}>
                      <span style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                        {[0,1,2].map(i => (
                          <span key={i} style={{
                            width: 4, height: 4, borderRadius: '50%',
                            background: 'var(--brand-primary)',
                            display: 'inline-block',
                            animation: `aiTypingDot 0.9s ${i * 0.15}s ease-in-out infinite`,
                          }} />
                        ))}
                      </span>
                      AI writing…
                    </div>
                  )}

                  {hashDropOpen && dropdownTags.length > 0 && !isTypewriting && (
                    <div ref={dropdownRef} style={{ background: 'var(--card-bg)', border: '1.5px solid var(--border-strong)', borderTop: '1px solid var(--card-border)', borderRadius: '0 0 var(--radius-md) var(--radius-md)', overflow: 'hidden', animation: 'ccMenuIn 0.13s cubic-bezier(.34,1.4,.64,1)' }}>
                      <div style={{ padding: '0.3rem 0.85rem', borderBottom: '1px solid var(--card-border)', fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.06em', background: 'var(--surface-alt)' }}>
                        SDG HASHTAGS · ↑↓ navigate · Enter to select
                      </div>
                      {dropdownTags.map((tag, i) => {
                        const active  = selectedTags.includes(tag);
                        const focused = i === hashCursor;
                        return (
                          <button key={tag} onMouseDown={e => { e.preventDefault(); pickTag(tag); }} onMouseEnter={() => setHashCursor(i)}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '0.52rem 0.85rem', background: focused ? 'var(--surface-alt)' : 'transparent', border: 'none', borderBottom: i < dropdownTags.length - 1 ? '1px solid var(--card-border)' : 'none', cursor: 'pointer', textAlign: 'left', transition: 'background 0.08s' }}
                          >
                            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.84rem', fontWeight: focused ? 700 : 500, color: focused ? 'var(--brand-primary)' : 'var(--text-primary)' }}>{tag}</span>
                            {active && <span style={{ fontSize: '0.63rem', fontFamily: 'var(--font-body)', fontWeight: 700, color: 'var(--brand-primary)', background: 'rgba(77,184,154,0.13)', borderRadius: '999px', padding: '0.1rem 0.5rem', flexShrink: 0 }}>added ✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Hashtag chips + add-new-tag */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    {selectedTags.length === 0 ? (
                      <span>Type <strong style={{ color: 'var(--brand-primary)' }}>#</strong> in your caption to add hashtags, or paste content with hashtags <span style={{ color: '#ef4444' }}>*</span></span>
                    ) : (
                      <span style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
                        {selectedTags.length} hashtag{selectedTags.length > 1 ? 's' : ''} added
                        {autoDetectedTags.size > 0 && <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: '0.35rem' }}>· ✦ {autoDetectedTags.size} auto-detected</span>}
                        {lockedTags.size > 0 && <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: '0.35rem' }}>· 🔒 {lockedTags.size} required by task</span>}
                      </span>
                    )}
                  </span>
                  {selectedTags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {selectedTags.map(tag => {
                        const isLocked = lockedTags.has(tag);
                        const isAuto   = !isLocked && autoDetectedTags.has(tag);
                        return (
                          <button
                            key={tag}
                            onClick={() => toggleTag(tag)}
                            title={isLocked ? 'Required by task — cannot be removed' : isAuto ? 'Auto-detected from your text' : 'Manually added'}
                            disabled={isLocked}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '0.28rem',
                              background: isLocked ? 'rgba(124,58,237,0.12)' : isAuto ? 'rgba(77,184,154,0.22)' : 'rgba(77,184,154,0.15)',
                              border: isLocked ? '1.5px solid rgba(124,58,237,0.4)' : '1.5px solid var(--brand-primary)',
                              borderRadius: '999px', padding: '0.22rem 0.6rem',
                              fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700,
                              color: isLocked ? '#7c3aed' : 'var(--brand-primary)',
                              cursor: isLocked ? 'default' : 'pointer',
                              transition: 'background 0.15s',
                            }}
                          >
                            {isLocked && (
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                              </svg>
                            )}
                            {!isLocked && isAuto && <span style={{ fontSize: '0.58rem', opacity: 0.8, lineHeight: 1 }}>✦</span>}
                            {tag}
                            {!isLocked && <span style={{ fontSize: '0.6rem', opacity: 0.7 }}>✕</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'stretch' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <input
                        type="text" placeholder="Or add a new SDG hashtag…" value={newTagInput}
                        onChange={handleNewTagChange} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddNewTag(); } }}
                        style={{ width: '100%', boxSizing: 'border-box', border: `1.5px solid ${newTagMatch ? 'var(--brand-primary)' : 'var(--composer-border)'}`, borderRadius: 'var(--radius-md)', padding: '0.45rem 0.75rem', fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-primary)', background: newTagMatch ? 'rgba(77,184,154,0.07)' : 'var(--composer-bg)', outline: 'none', transition: 'border-color 0.15s, background 0.15s' }}
                        onFocus={e => { if (!newTagMatch) e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
                        onBlur={e  => { if (!newTagMatch) e.currentTarget.style.borderColor = 'var(--composer-border)'; }}
                      />
                      {newTagMatch && (
                        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.35rem 0.7rem', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary)', zIndex: 50, boxShadow: '0 4px 14px rgba(0,0,0,0.18)', display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap', animation: 'ccMenuIn 0.12s ease' }}>
                          <span style={{ background: 'rgba(77,184,154,0.15)', borderRadius: '999px', padding: '0.1rem 0.5rem' }}>{newTagMatch}</span>
                          already exists — click Add to select it
                        </div>
                      )}
                    </div>
                    <button onClick={handleAddNewTag}
                      style={{ background: newTagMatch ? 'var(--brand-primary)' : 'var(--surface-alt)', border: `1.5px solid ${newTagMatch ? 'var(--brand-primary)' : 'var(--card-border)'}`, borderRadius: 'var(--radius-md)', padding: '0.45rem 0.9rem', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, color: newTagMatch ? '#fff' : 'var(--text-muted)', cursor: 'pointer', flexShrink: 0, transition: 'background 0.15s, border-color 0.15s, color 0.15s' }}
                      onMouseEnter={e => { e.currentTarget.style.opacity = '0.85'; }}
                      onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
                    >
                      {newTagMatch ? 'Select' : 'Add'}
                    </button>
                  </div>
                  {newTagError && <ErrorBanner message={newTagError} />}
                </div>

                {/* Media previews */}
                {mediaItems.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {imageCount > 0 && `${imageCount}/${MAX_IMAGES} images`}
                        {imageCount > 0 && videoCount > 0 && ' · '}
                        {videoCount > 0 && `${videoCount}/${MAX_VIDEOS} videos`}
                        {' · '}{formatBytes(totalSize)}
                      </span>
                      {!attachDisabled && (
                        <button onClick={() => fileInputRef.current?.click()} style={{ background: 'transparent', border: '1.5px dashed var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.22rem 0.7rem', fontFamily: 'var(--font-body)', fontSize: '0.73rem', fontWeight: 700, color: 'var(--brand-primary)', cursor: 'pointer' }}>
                          + Add more
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.7rem', overflowX: 'auto', paddingBottom: '0.4rem', scrollbarWidth: 'thin' }}>
                      {mediaItems.map((item, i) => (
                        <MediaPreviewCard key={i} item={item} index={i} onReplace={replaceMedia} onRemove={removeMedia} />
                      ))}
                    </div>
                  </div>
                )}

                {mediaError  && <ErrorBanner message={mediaError}  />}
                {submitError && <ErrorBanner message={submitError} />}
              </div>

              {/* Footer */}
              <div style={{ padding: '0.85rem 1.25rem', borderTop: '2px solid var(--card-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexShrink: 0, flexWrap: 'wrap' }}>
                <button
                  onClick={() => fileInputRef.current?.click()} disabled={attachDisabled}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', background: attachDisabled ? 'var(--surface-alt)' : 'rgba(77,184,154,0.15)', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.5rem 1rem', fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 700, color: attachDisabled ? 'var(--text-muted)' : 'var(--brand-primary)', cursor: attachDisabled ? 'not-allowed' : 'pointer', opacity: attachDisabled ? 0.5 : 1, transition: 'background 0.15s, color 0.15s' }}
                  onMouseEnter={e => { if (!attachDisabled) e.currentTarget.style.background = 'rgba(77,184,154,0.25)'; }}
                  onMouseLeave={e => { if (!attachDisabled) e.currentTarget.style.background = 'rgba(77,184,154,0.15)'; }}
                >
                  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                  </svg>
                  Attach
                  {mediaItems.length > 0 && (
                    <span style={{ background: 'var(--brand-primary)', color: '#fff', borderRadius: '999px', padding: '0.05rem 0.45rem', fontSize: '0.68rem', fontWeight: 800, lineHeight: 1.6 }}>
                      {imageCount > 0 ? `${imageCount}` : ''}{videoCount > 0 ? ` ${videoCount}▶` : ''}
                    </span>
                  )}
                </button>

                <button
                  onClick={handleSubmit} disabled={!canSubmit}
                  style={{ marginLeft: 'auto', background: canSubmit ? 'var(--composer-submit-bg)' : 'var(--surface-alt)', color: canSubmit ? 'var(--composer-submit-text)' : 'var(--text-muted)', border: 'none', borderRadius: 'var(--radius-pill)', padding: '0.58rem 1.5rem', fontFamily: 'var(--font-body)', fontSize: '0.9rem', fontWeight: 700, cursor: canSubmit ? 'pointer' : 'not-allowed', transition: 'opacity 0.15s, transform 0.15s' }}
                  onMouseEnter={e => { if (canSubmit) { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.02)'; } }}
                  onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {lockedTask ? 'Submit & Complete Task' : 'Submit Entry'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* ── AI Topic Tooltip ── rendered via its own portal inside AiTopicTooltip */}
        <AiTopicTooltip
          isOpen={aiTooltipOpen}
          anchorRef={aiButtonRef}
          onClose={() => setAiTooltipOpen(false)}
          onSelectTopic={handleTopicSelect}
        />

        {/* Hidden file input */}
        <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }}
          onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }}
        />

        <style>{`
          @keyframes ccBackdropIn { from { opacity: 0; } to { opacity: 1; } }
          @keyframes ccModalIn {
            from { opacity: 0; transform: translate(-50%, -48%) scale(0.96); }
            to   { opacity: 1; transform: translate(-50%, -50%) scale(1); }
          }
          @keyframes ccMenuIn {
            from { opacity: 0; transform: scale(0.93) translateY(-4px); }
            to   { opacity: 1; transform: scale(1)    translateY(0);    }
          }
          @keyframes ccSpinAnim { to { transform: rotate(360deg); } }
          @keyframes aiTypingDot {
            0%, 100% { transform: translateY(0);    opacity: 0.4; }
            50%       { transform: translateY(-3px); opacity: 1;   }
          }
        `}</style>
      </>
    </BodyPortal>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────
export default function ContributionsComponent({
  onPostSubmitted,
  lockedTask      = null,
  onTaskModalClose,
  hideTrigger     = false,
  onAwardResult,
}) {
  const [regularModalOpen, setRegularModalOpen] = useState(false);
  const user = useCurrentUser();

  const taskModalOpen = !!lockedTask;

  return (
    <div style={{ position: 'relative', zIndex: 2 }}>
      {!hideTrigger && (
        <ContributeTriggerButton onClick={() => setRegularModalOpen(true)} />
      )}

      <ContributeModal
        isOpen={regularModalOpen}
        onClose={() => setRegularModalOpen(false)}
        user={user}
        onPostSubmitted={onPostSubmitted}
        onAwardResult={onAwardResult}
        lockedTask={null}
      />

      <ContributeModal
        isOpen={taskModalOpen}
        onClose={() => onTaskModalClose?.()}
        user={user}
        onPostSubmitted={(snapshot) => { onPostSubmitted(snapshot); }}
        onAwardResult={onAwardResult}
        lockedTask={lockedTask}
      />
    </div>
  );
}