'use client';

/**
 * view_story_modal.jsx
 * Path: app/components/feed_page_components/view_story_modal.jsx
 *
 * Changes in this version:
 *  • Story deletion now opens the shared <DeleteConfirmationModal> so the
 *    user must explicitly confirm before the story is removed and CP deducted.
 *  • The inline <DeleteConfirm> sub-component has been removed; its role is
 *    fully replaced by the shared modal.
 *  • All other logic (mediaTransform pan/zoom, CP deduction, progress bar,
 *    keyboard nav, etc.) is unchanged.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useCurrentUser } from '@/app/lib/user_info';
import { db } from '@/app/lib/firebase';
import { doc, deleteDoc } from 'firebase/firestore';
import { deductPostCreationPoints } from '@/app/lib/firebase_points';
import DeleteConfirmationModal from '@/app/components/shared/confirmation_modal';

// ── Constants ─────────────────────────────────────────────────────────────────
const STORY_DURATION_MS = 7000;
const VIDEO_MAX_MS      = 30000;

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTime(story) {
  if (!story?.createdAt) return '';
  const d    = story.createdAt?.toDate ? story.createdAt.toDate() : new Date(story.createdAt);
  const diff = Date.now() - d.getTime();
  const h    = Math.floor(diff / 3_600_000);
  if (h < 1)  return '< 1h ago';
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function getDisplayName(user) {
  if (!user) return 'Anonymous';
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Anonymous';
}

function getInitials(user) {
  if (!user) return '?';
  return `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || '?';
}

function groupByUser(stories) {
  const map = new Map();
  for (const s of stories) {
    const uid = s.user?.uid ?? s.id;
    if (!map.has(uid)) map.set(uid, { uid, user: s.user, stories: [] });
    map.get(uid).stories.push(s);
  }
  return [...map.values()];
}

// ── Avatar ────────────────────────────────────────────────────────────────────
function Avatar({ user, size = 40, ringColor = 'var(--brand-primary)' }) {
  const initials = getInitials(user);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      border: `2.5px solid ${ringColor}`,
      overflow: 'hidden', flexShrink: 0,
      background: 'rgba(77,184,154,0.2)',
      display: 'grid', placeItems: 'center',
    }}>
      {user?.photoURL
        ? <img src={user.photoURL} alt={getDisplayName(user)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <span style={{
            fontFamily: 'var(--font-body)', fontWeight: 700,
            fontSize: size * 0.36, color: 'var(--brand-primary)', lineHeight: 1,
          }}>{initials}</span>
      }
    </div>
  );
}

// ── Tier Badge ────────────────────────────────────────────────────────────────
function TierBadge({ tier }) {
  if (!tier) return null;
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
      background: `${tier.tierColor ?? '#4db89a'}22`,
      border: `1px solid ${tier.tierColor ?? '#4db89a'}55`,
      borderRadius: '999px', padding: '0.08rem 0.4rem 0.08rem 0.22rem',
      flexShrink: 0,
    }}>
      {tier.src && (
        <div style={{ width: 11, height: 11, borderRadius: '3px', overflow: 'hidden', flexShrink: 0 }}>
          <img src={tier.src} alt={tier.label} width={11} height={11} style={{ objectFit: 'contain', display: 'block' }} />
        </div>
      )}
      <span style={{
        fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700,
        color: tier.tierColor ?? '#4db89a', lineHeight: 1,
      }}>{tier.label}</span>
    </div>
  );
}

// ── Progress Bar Segment ──────────────────────────────────────────────────────
function ProgressSegment({ state, duration, paused }) {
  const fillRef      = useRef(null);
  const startTimeRef = useRef(null);
  const rafRef       = useRef(null);
  const progressRef  = useRef(0);

  useEffect(() => {
    if (!fillRef.current) return;
    const el = fillRef.current;

    if (state !== 'active') {
      cancelAnimationFrame(rafRef.current);
      el.style.transition = 'none';
      el.style.width = state === 'done' ? '100%' : '0%';
      progressRef.current = state === 'done' ? 1 : 0;
      startTimeRef.current = null;
      return;
    }

    if (paused) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const resumeFrom  = progressRef.current;
    startTimeRef.current = performance.now();

    const tick = (now) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(resumeFrom + elapsed / duration, 1);
      progressRef.current = pct;
      el.style.transition = 'none';
      el.style.width = `${pct * 100}%`;
      if (pct < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafRef.current);
  }, [state, duration, paused]);

  return (
    <div style={{ flex: 1, height: 3, borderRadius: 99, background: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
      <div ref={fillRef} style={{ height: '100%', background: '#fff', width: state === 'done' ? '100%' : '0%', borderRadius: 99 }} />
    </div>
  );
}

// ── Overlay renderer (read-only) ──────────────────────────────────────────────
function StoryOverlays({ overlays = [] }) {
  return (
    <>
      {overlays.map(item => (
        <div key={item.id} style={{ position: 'absolute', left: `${item.x}%`, top: `${item.y}%`, zIndex: 10, pointerEvents: 'none' }}>
          {item.type === 'text' ? (
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.95rem', color: '#fff', background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', padding: '0.22rem 0.55rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxWidth: 200, lineHeight: 1.4, display: 'block', textShadow: '0 1px 3px rgba(0,0,0,0.4)' }}>
              {item.content}
            </span>
          ) : (
            <span style={{ fontSize: '2rem', lineHeight: 1, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))' }}>{item.content}</span>
          )}
        </div>
      ))}
    </>
  );
}

// ── Framed Media — applies the saved pan/zoom transform ───────────────────────
function FramedMedia({ story, videoRef, onVideoEnded }) {
  const containerRef = useRef(null);
  const [ready, setReady] = useState(false);

  const transform = story.mediaTransform ?? { offsetX: 0, offsetY: 0, scale: 1 };
  const { offsetX, offsetY, scale } = transform;

  const applyTransform = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const el = container.querySelector('[data-framed-inner]');
    if (!el) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const px = offsetX * cw;
    const py = offsetY * ch;
    el.style.transform = `translate(${px}px, ${py}px) scale(${scale})`;
  }, [offsetX, offsetY, scale]);

  useEffect(() => {
    applyTransform();
    setReady(true);
    const ro = new ResizeObserver(applyTransform);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [applyTransform]);

  const isVideo = story.mediaType === 'video';
  const hasMedia = !!story.mediaURL;

  if (!hasMedia) return null;

  return (
    <div
      ref={containerRef}
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#000' }}
    >
      <div
        data-framed-inner
        style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transformOrigin: 'center center',
          willChange: 'transform',
          opacity: ready ? 1 : 0,
          transition: 'opacity 0.15s',
        }}
      >
        {isVideo ? (
          <video
            ref={videoRef}
            src={story.mediaURL}
            autoPlay playsInline muted={false}
            onEnded={onVideoEnded}
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' }}
          />
        ) : (
          <img
            src={story.mediaURL}
            alt={story.caption ?? 'Story'}
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none', userSelect: 'none' }}
            draggable={false}
          />
        )}
      </div>
    </div>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function ViewStoryModal({ stories = [], initialStoryId, onClose, onJoinTrend }) {
  const currentUser = useCurrentUser();
  const currentUID  = currentUser?.uid ?? currentUser?.email ?? null;

  const userGroups = useMemo(() => groupByUser(stories), [stories]);

  const initialIndices = useMemo(() => {
    for (let gi = 0; gi < userGroups.length; gi++) {
      const si = userGroups[gi].stories.findIndex(s => s.id === initialStoryId);
      if (si !== -1) return { gi, si };
    }
    return { gi: 0, si: 0 };
  }, [userGroups, initialStoryId]);

  const [groupIdx,          setGroupIdx]          = useState(initialIndices.gi);
  const [segIdx,            setSegIdx]            = useState(initialIndices.si);
  const [paused,            setPaused]            = useState(false);
  const [closing,           setClosing]           = useState(false);
  const [joinPulsed,        setJoinPulsed]        = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting,          setDeleting]          = useState(false);
  const [localStories,      setLocalStories]      = useState(stories);

  useEffect(() => { setLocalStories(stories); }, [stories]);

  const localGroups = useMemo(() => groupByUser(localStories), [localStories]);

  const timerRef   = useRef(null);
  const videoRef   = useRef(null);
  const overlayRef = useRef(null);

  const currentGroup = localGroups[groupIdx];
  const currentStory = currentGroup?.stories[segIdx];
  const totalSegs    = currentGroup?.stories.length ?? 0;
  const segDuration  = currentStory?.mediaType === 'video' ? VIDEO_MAX_MS : STORY_DURATION_MS;
  const isOwner      = currentUID && currentStory?.user?.uid === currentUID;

  // Calculate CP that will be deducted so the modal can inform the user
  const storyPointsToDeduct = (() => {
    const mediaItems = currentStory?.mediaItems ?? [];
    const BASE    = 10;
    const PER_IMG = 5;
    const PER_VID = 10;
    let pts = BASE;
    mediaItems.forEach(item => {
      const isVideo = (item.mimeType ?? '').startsWith('video/') || item.resourceType === 'video';
      pts += isVideo ? PER_VID : PER_IMG;
    });
    return pts;
  })();

  // ── Auto-advance ──────────────────────────────────────────────────────────
  const advance = useCallback(() => {
    setSegIdx(prev => {
      if (prev + 1 < totalSegs) return prev + 1;
      setGroupIdx(g => {
        if (g + 1 < localGroups.length) { setSegIdx(0); return g + 1; }
        setTimeout(() => onClose?.(), 100);
        return g;
      });
      return prev;
    });
  }, [totalSegs, localGroups.length, onClose]);

  useEffect(() => {
    if (paused || showDeleteConfirm) { clearTimeout(timerRef.current); return; }
    if (currentStory?.mediaType === 'video' && videoRef.current) { clearTimeout(timerRef.current); return; }
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(advance, segDuration);
    return () => clearTimeout(timerRef.current);
  }, [groupIdx, segIdx, paused, segDuration, advance, currentStory?.mediaType, showDeleteConfirm]);

  useEffect(() => {
    if (!videoRef.current) return;
    if (paused) { videoRef.current.pause(); } else { videoRef.current.play().catch(() => {}); }
  }, [paused]);

  // ── Keyboard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e) => {
      if (showDeleteConfirm) return;
      if (e.key === 'Escape')     handleClose();
      if (e.key === 'ArrowRight') goForward();
      if (e.key === 'ArrowLeft')  goBack();
      if (e.key === ' ')          { e.preventDefault(); setPaused(p => !p); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // ── Navigation ────────────────────────────────────────────────────────────
  const goBack = useCallback(() => {
    clearTimeout(timerRef.current);
    if (segIdx > 0) {
      setSegIdx(s => s - 1);
    } else if (groupIdx > 0) {
      setGroupIdx(g => g - 1);
      setSegIdx(localGroups[groupIdx - 1]?.stories.length - 1 ?? 0);
    }
  }, [segIdx, groupIdx, localGroups]);

  const goForward = useCallback(() => {
    clearTimeout(timerRef.current);
    advance();
  }, [advance]);

  const handleClose = useCallback(() => {
    setClosing(true);
    clearTimeout(timerRef.current);
    setTimeout(() => onClose?.(), 200);
  }, [onClose]);

  const switchToGroup = (gi) => {
    clearTimeout(timerRef.current);
    setGroupIdx(gi);
    setSegIdx(0);
  };

  const handleJoin = () => {
    if (!currentStory?.trendId) return;
    setJoinPulsed(true);
    setTimeout(() => setJoinPulsed(false), 300);
    onJoinTrend?.(currentStory.trendId);
  };

  const togglePause = useCallback(() => { setPaused(p => !p); }, []);

  // ── Delete story (called after confirmation) ──────────────────────────────
  const handleDeleteConfirmed = async () => {
    if (!currentStory?.id || deleting) return;
    setDeleting(true);

    const storyId    = currentStory.id;
    const authorUid  = currentStory.user?.uid;
    const mediaItems = currentStory.mediaItems ?? [];

    try {
      await deleteDoc(doc(db, 'stories', storyId));

      if (authorUid && authorUid === currentUID) {
        const result = await deductPostCreationPoints(authorUid, mediaItems);
        if (!result.ok) {
          console.warn('[ViewStoryModal] CP deduction failed (story already deleted):', result.error);
        }
      }

      const newStories = localStories.filter(s => s.id !== storyId);
      setLocalStories(newStories);
      setShowDeleteConfirm(false);
      setDeleting(false);
      setPaused(false);

      if (newStories.length === 0) { handleClose(); return; }

      const newGroups = groupByUser(newStories);
      if (!newGroups[groupIdx]) {
        setGroupIdx(Math.max(0, groupIdx - 1));
        setSegIdx(0);
      } else {
        setSegIdx(Math.max(0, Math.min(segIdx, newGroups[groupIdx].stories.length - 1)));
      }
    } catch (err) {
      console.error('[ViewStoryModal] delete failed:', err.message);
      setDeleting(false);
      setShowDeleteConfirm(false);
      setPaused(false);
    }
  };

  if (!currentStory) return null;

  const hasTrend = !!currentStory.trendId;
  const hasMedia = !!currentStory.mediaURL;
  const textBg   = 'linear-gradient(160deg, #0a2a1a 0%, #1a4a2e 50%, #0d3322 100%)';
  const storyUserTier = currentStory.user?.tier ?? null;

  return createPortal(
    <>
      {/* ── Shared delete confirmation modal ── */}
      <DeleteConfirmationModal
        open={showDeleteConfirm}
        loading={deleting}
        title="Delete Story?"
        description="Your story will be permanently removed. This action cannot be undone."
        pointsToDeduct={storyPointsToDeduct}
        confirmLabel="Yes, Delete"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => {
          if (!deleting) {
            setShowDeleteConfirm(false);
            setPaused(false);
          }
        }}
      />

      <div
        ref={overlayRef}
        onClick={(e) => { if (e.target === overlayRef.current) handleClose(); }}
        style={{
          position: 'fixed', inset: 0, zIndex: 10000,
          background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
          animation: closing ? 'vsm_fadeOut 0.2s ease forwards' : 'vsm_fadeIn 0.2s ease forwards',
        }}
      >
        {/* ── Story card ── */}
        <div style={{
          position: 'relative',
          width: '100%', maxWidth: 390,
          height: 'min(82vh, 720px)',
          borderRadius: '20px', overflow: 'hidden',
          background: hasMedia ? '#000' : textBg,
          boxShadow: '0 32px 80px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08)',
          display: 'flex', flexDirection: 'column',
          animation: closing
            ? 'vsm_slideOut 0.2s ease forwards'
            : 'vsm_slideIn 0.28s cubic-bezier(0.34,1.3,0.64,1) forwards',
        }}>

          {/* ── Framed media ── */}
          {hasMedia && (
            <>
              <FramedMedia
                key={currentStory.id}
                story={currentStory}
                videoRef={videoRef}
                onVideoEnded={goForward}
              />
              <div style={{ position: 'absolute', inset: 0, zIndex: 2, background: 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 35%, transparent 55%, rgba(0,0,0,0.75) 100%)', pointerEvents: 'none' }} />
            </>
          )}

          {/* ── Overlays ── */}
          <div style={{ position: 'absolute', inset: 0, zIndex: 10, pointerEvents: 'none' }}>
            <StoryOverlays overlays={currentStory.overlays ?? []} />
          </div>

          {/* ── Top: progress + header ── */}
          <div style={{ position: 'relative', zIndex: 20, padding: '0.75rem 0.75rem 0' }}>
            <div style={{ display: 'flex', gap: '4px', marginBottom: '0.6rem' }}>
              {currentGroup.stories.map((_, i) => (
                <ProgressSegment
                  key={i}
                  duration={segDuration}
                  paused={paused || showDeleteConfirm}
                  state={i < segIdx ? 'done' : i === segIdx ? 'active' : 'pending'}
                />
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Avatar user={currentStory.user} size={38} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 1px 3px rgba(0,0,0,0.5)' }}>
                    {getDisplayName(currentStory.user)}
                  </span>
                  {currentStory.user?.campus && (
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 500, color: 'rgba(255,255,255,0.65)', background: 'rgba(255,255,255,0.12)', borderRadius: '999px', padding: '0.1rem 0.4rem', flexShrink: 0 }}>
                      {currentStory.user.campus}
                    </span>
                  )}
                  {storyUserTier && <TierBadge tier={storyUserTier} />}
                </div>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'rgba(255,255,255,0.6)', display: 'block' }}>
                  {fmtTime(currentStory)}
                  {totalSegs > 1 && <span style={{ marginLeft: '0.4rem', opacity: 0.75 }}>· {segIdx + 1} / {totalSegs}</span>}
                </span>
              </div>

              {/* Pause/Play */}
              <button onClick={togglePause} title={paused ? 'Resume' : 'Pause'}
                style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', flexShrink: 0 }}>
                {paused ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
                )}
              </button>

              {/* Delete (owner only) — opens shared confirmation modal */}
              {isOwner && (
                <button
                  onClick={() => { setPaused(true); setShowDeleteConfirm(true); }}
                  title="Delete story"
                  style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(239,68,68,0.18)', border: '1px solid rgba(239,68,68,0.35)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#ef4444', flexShrink: 0, transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.32)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.18)'}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                  </svg>
                </button>
              )}

              {/* Close */}
              <button onClick={handleClose}
                style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', flexShrink: 0 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>

          {/* ── Tap zones ── */}
          <div style={{ position: 'absolute', inset: 0, zIndex: 15, display: 'flex' }}>
            <div onClick={goBack}    style={{ flex: 1, cursor: 'pointer', userSelect: 'none' }} />
            <div onClick={goForward} style={{ flex: 1, cursor: 'pointer', userSelect: 'none' }} />
          </div>

          {/* ── Text-only caption (center, no media) ── */}
          {!hasMedia && currentStory.caption && (
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 12, textAlign: 'center', padding: '0 1.5rem', pointerEvents: 'none', width: '100%' }}>
              <p style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 'clamp(1.1rem, 5vw, 1.6rem)', color: '#fff', lineHeight: 1.35, textShadow: '0 2px 16px rgba(0,0,0,0.6)', margin: 0 }}>
                {currentStory.caption}
              </p>
            </div>
          )}

          {/* ── Bottom: caption + hashtags + join ── */}
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 20, padding: '1.5rem 1rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.55rem', background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)' }}>
            {hasMedia && currentStory.caption && (
              <p style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem', color: '#fff', margin: 0, lineHeight: 1.4, textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
                {currentStory.caption}
              </p>
            )}
            {currentStory.hashtags?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                {currentStory.hashtags.map((tag, i) => (
                  <span key={i} style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 600, color: 'var(--brand-primary)', background: 'rgba(77,184,154,0.18)', border: '1px solid rgba(77,184,154,0.4)', borderRadius: '999px', padding: '0.12rem 0.5rem' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
            {hasTrend && (
              <button onClick={handleJoin}
                style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', background: joinPulsed ? 'rgba(77,184,154,0.9)' : 'rgba(77,184,154,0.2)', border: '2px solid var(--brand-primary)', borderRadius: '999px', cursor: 'pointer', backdropFilter: 'blur(8px)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: '#fff', transition: 'background 0.15s, transform 0.15s', transform: joinPulsed ? 'scale(0.96)' : 'scale(1)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(77,184,154,0.55)'}
                onMouseLeave={e => e.currentTarget.style.background = joinPulsed ? 'rgba(77,184,154,0.9)' : 'rgba(77,184,154,0.2)'}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
                Join this Trend
              </button>
            )}
          </div>
        </div>

        {/* ── Desktop nav arrows ── */}
        {groupIdx > 0 && (
          <button onClick={() => switchToGroup(groupIdx - 1)}
            style={{ position: 'absolute', left: 'max(1rem, calc(50% - 230px))', top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, borderRadius: '50%', background: 'rgba(255,255,255,0.12)', border: '1.5px solid rgba(255,255,255,0.25)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', zIndex: 10001, backdropFilter: 'blur(4px)', transition: 'background 0.15s' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
        )}
        {groupIdx < localGroups.length - 1 && (
          <button onClick={() => switchToGroup(groupIdx + 1)}
            style={{ position: 'absolute', right: 'max(1rem, calc(50% - 230px))', top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, borderRadius: '50%', background: 'rgba(255,255,255,0.12)', border: '1.5px solid rgba(255,255,255,0.25)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', zIndex: 10001, backdropFilter: 'blur(4px)', transition: 'background 0.15s' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        )}

        <style>{`
          @keyframes vsm_fadeIn   { from { opacity:0 } to { opacity:1 } }
          @keyframes vsm_fadeOut  { from { opacity:1 } to { opacity:0 } }
          @keyframes vsm_slideIn  { from { opacity:0; transform:scale(0.92) translateY(24px); } to { opacity:1; transform:scale(1) translateY(0); } }
          @keyframes vsm_slideOut { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.92) translateY(16px); } }
        `}</style>
      </div>
    </>,
    document.body
  );
}