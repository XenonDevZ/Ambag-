'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { auth, db } from '@/app/lib/firebase';
import { useCurrentUser } from '@/app/lib/user_info';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  collection, query, orderBy, onSnapshot,
} from 'firebase/firestore';
import StoryComponentModal from './story_component_modal';
import ViewStoryModal      from './view_story_modal';

// ── Constants ─────────────────────────────────────────────────────────────────
const STORY_TTL_MS = 24 * 60 * 60 * 1000;

// ── Helpers ───────────────────────────────────────────────────────────────────
function isExpired(story) {
  if (story.expiresAt) {
    const exp = story.expiresAt?.toDate ? story.expiresAt.toDate() : new Date(story.expiresAt);
    return Date.now() > exp.getTime();
  }
  if (story.createdAt) {
    const created = story.createdAt?.toDate ? story.createdAt.toDate() : new Date(story.createdAt);
    return Date.now() - created.getTime() > STORY_TTL_MS;
  }
  return false;
}

function getDisplayName(user) {
  if (!user) return 'Anonymous';
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Anonymous';
}

function getInitials(user) {
  if (!user) return '?';
  return `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || '?';
}

function groupStoriesByUser(stories) {
  const map = new Map();
  for (const s of stories) {
    const uid = s.user?.uid ?? s.id;
    if (!map.has(uid)) map.set(uid, { uid, user: s.user, stories: [] });
    map.get(uid).stories.push(s);
  }
  return [...map.values()];
}

// ── Add Story Tile ────────────────────────────────────────────────────────────
function AddStoryTile({ onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flexShrink: 0,
        width: 165, height: 240,
        borderRadius: '18px',
        border: `2px dashed ${hovered ? 'var(--brand-primary)' : 'var(--card-border)'}`,
        background: hovered ? 'rgba(77,184,154,0.08)' : 'var(--surface-alt)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: '0.65rem', cursor: 'pointer',
        transition: 'border-color 0.18s, background 0.18s, transform 0.15s',
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        outline: 'none',
      }}
    >
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: hovered ? 'var(--brand-primary)' : 'rgba(77,184,154,0.15)',
        border: `1.5px solid ${hovered ? 'var(--brand-primary)' : 'rgba(77,184,154,0.4)'}`,
        display: 'grid', placeItems: 'center',
        transition: 'background 0.18s',
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
          stroke={hovered ? '#fff' : 'var(--brand-primary)'}
          strokeWidth="2.5" strokeLinecap="round">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5"  y1="12" x2="19" y2="12"/>
        </svg>
      </div>
      <span style={{
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
        color: hovered ? 'var(--brand-primary)' : 'var(--text-muted)',
        textAlign: 'center', lineHeight: 1.3, transition: 'color 0.18s',
      }}>
        Story<br/>highlight
      </span>
    </button>
  );
}

// ── Story Tile (per-user grouped) ─────────────────────────────────────────────
function StoryTile({ group, currentUID, onClick }) {
  const [hovered, setHovered] = useState(false);
  const activeStory = group.stories[0];
  const count       = group.stories.length;
  const isOwn       = group.uid === currentUID;
  const hasTrend    = !!activeStory?.trendId;
  const hasMedia    = !!activeStory?.mediaURL;
  const isVideo     = activeStory?.mediaType === 'video';

  const mediaTransform = activeStory?.mediaTransform ?? { offsetX: 0, offsetY: 0, scale: 1 };
  const { offsetX, offsetY, scale } = mediaTransform;
  const TILE_W = 165;
  const TILE_H = 240;
  const tx = offsetX * TILE_W;
  const ty = offsetY * TILE_H;
  const thumbnailTransform = `translate(${tx}px, ${ty}px) scale(${scale})`;

  const timeLeft = (() => {
    if (!activeStory?.createdAt) return '';
    const created = activeStory.createdAt?.toDate
      ? activeStory.createdAt.toDate()
      : new Date(activeStory.createdAt);
    const remainMs = STORY_TTL_MS - (Date.now() - created.getTime());
    const h = Math.ceil(remainMs / 3_600_000);
    if (h <= 0) return '';
    return `${h}h left`;
  })();

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flexShrink: 0,
        width: TILE_W, height: TILE_H,
        borderRadius: '18px',
        border: `2px solid ${isOwn ? 'rgba(77,184,154,0.6)' : hovered ? 'var(--brand-primary)' : 'var(--card-border)'}`,
        overflow: 'hidden',
        position: 'relative',
        cursor: 'pointer',
        outline: 'none',
        background: '#000',
        transition: 'border-color 0.18s, transform 0.15s, box-shadow 0.18s',
        transform: hovered ? 'translateY(-3px) scale(1.02)' : 'translateY(0) scale(1)',
        boxShadow: hovered ? '0 12px 32px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      {hasMedia ? (
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#000' }}>
          {isVideo ? (
            <video
              src={activeStory.mediaURL}
              muted playsInline
              style={{
                position: 'absolute', inset: 0,
                width: '100%', height: '100%',
                objectFit: 'cover', display: 'block',
                transformOrigin: 'center center',
                transform: thumbnailTransform,
                willChange: 'transform',
              }}
            />
          ) : (
            <img
              src={activeStory.mediaURL}
              alt={activeStory.caption ?? 'Story'}
              style={{
                position: 'absolute', inset: 0,
                width: '100%', height: '100%',
                objectFit: 'cover', display: 'block',
                transformOrigin: 'center center',
                transform: thumbnailTransform,
                willChange: 'transform',
                userSelect: 'none',
                pointerEvents: 'none',
              }}
              draggable={false}
            />
          )}
        </div>
      ) : (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(160deg, #0d2b1e 0%, #1a4a2e 55%, #0a3322 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '0.75rem',
        }}>
          {activeStory?.caption && (
            <p style={{
              fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
              color: '#fff', textAlign: 'center', lineHeight: 1.4, margin: 0,
              display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical',
              overflow: 'hidden', textShadow: '0 1px 6px rgba(0,0,0,0.5)',
            }}>
              {activeStory.caption}
            </p>
          )}
        </div>
      )}

      <div style={{
        position: 'absolute', inset: 0, zIndex: 2,
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, transparent 40%, transparent 55%, rgba(0,0,0,0.75) 100%)',
        pointerEvents: 'none',
      }} />

      <div style={{
        position: 'absolute', top: '0.65rem', left: '0.65rem', right: '0.65rem',
        zIndex: 5, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
      }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: `2.5px solid ${isOwn ? 'var(--brand-primary)' : '#fff'}`,
          overflow: 'hidden', flexShrink: 0,
          background: 'rgba(77,184,154,0.2)',
          display: 'grid', placeItems: 'center',
        }}>
          {group.user?.photoURL ? (
            <img src={group.user.photoURL} alt={getDisplayName(group.user)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : (
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: isOwn ? 'var(--brand-primary)' : '#fff', lineHeight: 1 }}>
              {getInitials(group.user)}
            </span>
          )}
        </div>
        {timeLeft && (
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
            color: '#fff', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
            border: '1px solid rgba(255,255,255,0.18)', borderRadius: '999px',
            padding: '0.15rem 0.45rem', lineHeight: 1.4, whiteSpace: 'nowrap',
          }}>
            {timeLeft}
          </span>
        )}
      </div>

      {count > 1 && (
        <div style={{
          position: 'absolute', top: '0.65rem', left: '50%', transform: 'translateX(-50%)',
          zIndex: 6, display: 'flex', gap: '4px', alignItems: 'center',
        }}>
          {group.stories.slice(0, 5).map((_, i) => (
            <div key={i} style={{
              width: i === 0 ? 18 : 6, height: 3.5, borderRadius: 99,
              background: i === 0 ? 'var(--brand-primary)' : 'rgba(255,255,255,0.45)',
            }} />
          ))}
          {count > 5 && (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.55rem', fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginLeft: '1px' }}>+{count - 5}</span>
          )}
        </div>
      )}

      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 5, padding: '0.6rem 0.65rem 0.65rem' }}>
        <span style={{
          fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
          color: '#fff', display: 'block',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          textShadow: '0 1px 4px rgba(0,0,0,0.5)',
          marginBottom: hasTrend ? '0.35rem' : 0,
        }}>
          {isOwn ? 'You' : (group.user?.firstName ?? 'User')}
        </span>
        {hasTrend && (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
            fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700,
            color: '#fff', background: 'rgba(77,184,154,0.25)', backdropFilter: 'blur(4px)',
            border: '1px solid rgba(77,184,154,0.5)', borderRadius: '999px',
            padding: '0.15rem 0.55rem',
          }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
            Join Trend
          </span>
        )}
      </div>

      {count > 1 && (
        <div style={{
          position: 'absolute', top: '0.6rem', right: '0.6rem', zIndex: 7,
          width: 24, height: 24, borderRadius: '50%',
          background: 'var(--brand-primary)', display: 'grid', placeItems: 'center',
        }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 800, color: '#fff', lineHeight: 1 }}>
            {count > 9 ? '9+' : count}
          </span>
        </div>
      )}
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function StoryComponent() {
  const currentUser  = useCurrentUser();
  const currentUID   = currentUser?.uid ?? currentUser?.email ?? null;
  const router       = useRouter();
  const searchParams = useSearchParams();

  const [stories,        setStories]        = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [createOpen,     setCreateOpen]     = useState(false);
  const [viewOpen,       setViewOpen]       = useState(false);
  const [viewInitialId,  setViewInitialId]  = useState(null);
  const [joinTrendId,    setJoinTrendId]    = useState(null);

  // Tracks which URL-triggered open we've already handled to avoid double-firing
  const handledParamRef = useRef(null);

  // ── Firestore listener — only starts once Firebase Auth confirms a user ────
  useEffect(() => {
    let unsubFirestore = null;

    const unsubAuth = auth.onAuthStateChanged((firebaseUser) => {
      // Tear down any existing Firestore listener whenever auth state changes
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      if (!firebaseUser) {
        // No authenticated user — clear stories and stop loading
        setStories([]);
        setStoriesLoading(false);
        return;
      }

      // User is confirmed — safe to open the Firestore listener now
      setStoriesLoading(true);
      const q = query(collection(db, 'stories'), orderBy('createdAt', 'desc'));
      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          setStories(all.filter(s => !isExpired(s)));
          setStoriesLoading(false);
        },
        (err) => {
          if (err.code === 'permission-denied') return;
          console.error('[StoryComponent] snapshot error:', err.message);
          setStoriesLoading(false);
        },
      );
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  // ── Handle URL params: storyId (specific) or openStories (any) ───────────
  useEffect(() => {
    if (storiesLoading) return;

    const storyId     = searchParams.get('storyId');
    const openStories = searchParams.get('openStories');

    // Build a key so we only handle each unique param value once
    const paramKey = storyId ? `storyId:${storyId}` : openStories ? `openStories:${openStories}` : null;
    if (!paramKey) return;
    if (handledParamRef.current === paramKey) return;
    handledParamRef.current = paramKey;

    // Clean the URL immediately
    const params = new URLSearchParams(searchParams.toString());
    params.delete('storyId');
    params.delete('openStories');
    const newSearch = params.toString();
    router.replace(
      newSearch ? `?${newSearch}` : '?tab=feed',
      { scroll: false }
    );

    if (stories.length === 0) return;

    if (storyId) {
      const target  = stories.find(s => s.id === storyId);
      const firstId = target?.id ?? stories[0]?.id ?? null;
      if (firstId) { setViewInitialId(firstId); setViewOpen(true); }
    } else if (openStories) {
      const firstId = stories[0]?.id ?? null;
      if (firstId) { setViewInitialId(firstId); setViewOpen(true); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storiesLoading, searchParams]);

  const userGroups = useMemo(() => groupStoriesByUser(stories), [stories]);

  const handleOpenCreate = () => { setJoinTrendId(null); setCreateOpen(true); };
  const handleOpenView   = (group) => { setViewInitialId(group.stories[0]?.id ?? null); setViewOpen(true); };
  const handleJoinTrend  = (trendId) => { setViewOpen(false); setJoinTrendId(trendId); setCreateOpen(true); };

  if (storiesLoading) {
    return (
      <div style={{ position: 'relative', zIndex: 1, width: '100%' }}>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', padding: '0.5rem 0', overflowX: 'auto' }}>
          {[...Array(4)].map((_, i) => (
            <div key={i} style={{ width: 165, height: 240, borderRadius: '18px', background: 'var(--surface-alt)', border: '2px solid var(--card-border)', flexShrink: 0, animation: 'scPulse 1.4s ease-in-out infinite', animationDelay: `${i * 0.15}s` }} />
          ))}
          <style>{`@keyframes scPulse { 0%,100% { opacity:0.4 } 50% { opacity:0.8 } }`}</style>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ position: 'relative', zIndex: 1, width: '100%' }}>
        <div style={{
          display: 'flex', gap: '0.75rem', alignItems: 'stretch',
          overflowX: 'auto', padding: '0.5rem 0 0.75rem',
          scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch',
        }}>
          <AddStoryTile onClick={handleOpenCreate} />

          {userGroups.map(group => (
            <StoryTile
              key={group.uid}
              group={group}
              currentUID={currentUID}
              onClick={() => handleOpenView(group)}
            />
          ))}

          {userGroups.length === 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 240, height: 240, fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.5 }}>
              No stories yet.<br />Be the first to share!
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <StoryComponentModal
          onClose={() => { setCreateOpen(false); setJoinTrendId(null); }}
          lockedTrendId={joinTrendId}
        />
      )}

      {viewOpen && viewInitialId && (
        <ViewStoryModal
          stories={stories}
          initialStoryId={viewInitialId}
          onClose={() => { setViewOpen(false); setViewInitialId(null); }}
          onJoinTrend={handleJoinTrend}
        />
      )}
    </>
  );
}