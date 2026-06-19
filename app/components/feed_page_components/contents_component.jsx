'use client';

/**
 * contents_component.jsx
 * Path: app/components/feed_page_components/contents_component.jsx
 *
 * FIXED: Added `position: relative; z-index: 0` to the animated wrapper so
 * the CSS animation no longer creates a stacking context that bleeds over
 * StoryComponent above it in the DOM.  StoryComponent gets z-index: 1 via
 * its own wrapper in feed_page.jsx (see comment below).
 */

import { useCurrentUser } from '@/app/lib/user_info';
import ContributionsComponent from '@/app/components/feed_page_components/contributions_component';
import PostCard from '@/app/components/feed_page_components/post_card_component';
import { db } from '@/app/lib/firebase';
import { doc, deleteDoc } from 'firebase/firestore';

// ── Empty Feed ────────────────────────────────────────────────────────────────
function EmptyFeed() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: '0.6rem', padding: '3rem 1rem',
      background: 'var(--card-bg)', border: '1.5px solid var(--card-border)',
      borderRadius: 'var(--radius-lg)',
    }}>
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/>
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
      </svg>
      <p style={{
        fontFamily: 'var(--font-body)', fontSize: '0.9rem',
        color: 'var(--text-muted)', margin: 0, textAlign: 'center',
      }}>
        Your personalised SDG feed will appear here.<br />Be the first to contribute!
      </p>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────
export default function ContentsComponent({
  posts = [],
  onPostsChange,
  lockedTask = null,
  onTaskModalClose,
  onAwardResult,       // ← now accepted and forwarded
}) {
  const user = useCurrentUser();

  const handleDelete = async (postId) => {
    onPostsChange(prev => prev.filter(p => p.id !== postId));
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      console.error('[ContentsComponent] delete failed:', err.message);
    }
  };

  const handlePostSubmitted = (snapshot) => {
    onPostsChange(prev => {
      if (prev.some(p => p.id === snapshot.id)) return prev;
      return [snapshot, ...prev];
    });
  };

  return (
    <>
      <style>{`
        @keyframes feedFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
      `}</style>

      {/*
        FIX: position + z-index here are critical.

        When a CSS animation is running, the browser promotes the element into
        its own stacking context — exactly as if you had set
        `isolation: isolate` or `z-index` with a non-static position.
        Without an explicit z-index the browser assigns it an *auto* context
        that paints on top of all earlier siblings, including StoryComponent.

        Setting `position: relative; z-index: 0` pins this element to the
        bottom of the local stacking order so StoryComponent (which has no
        explicit z-index and therefore sits in the normal flow above) always
        renders on top.
      */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        width: '100%',
        position: 'relative',
        zIndex: 0,
        animation: 'feedFadeIn 0.3s ease both',
      }}>
        <ContributionsComponent
          onPostSubmitted={handlePostSubmitted}
          lockedTask={lockedTask}
          onTaskModalClose={onTaskModalClose}
          onAwardResult={onAwardResult}   // ← forwarded down
        />
        {posts.length === 0 && <EmptyFeed />}
          {posts.map(post => (
            <div key={post.id} id={`post-${post.id}`}>
              <PostCard post={post} currentUser={user} onDelete={handleDelete} />
            </div>
          ))}
      </div>
    </>
  );
}