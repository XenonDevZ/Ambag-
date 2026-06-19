'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { auth, db, isAdminEmail } from '@/app/lib/firebase';
import { loadThemeFromFirestore, initTheme } from '@/app/utils/themes';
import { useCurrentUser } from '@/app/lib/user_info';
import TopNavbar from '../components/feed_page_components/top_navbar_component';
import LeftNavbar from '../components/feed_page_components/left_navbar_component';
import StoryComponent from '../components/feed_page_components/story_component';
import RightNavbar, { TrendingChallenges } from '../components/feed_page_components/right_navbar_component';
import ContentsComponent from '../components/feed_page_components/contents_component';
import ContributionsComponent from '../components/feed_page_components/contributions_component';
import UserProfileComponent from '../components/feed_page_components/user_profile_component';
import DailyTasksCard, { SnapshotCard, EmptyState } from '../components/feed_page_components/daily_task_component';
import StoryComponentModal from '../components/feed_page_components/story_component_modal';
import CampusContainer from '../components/super_admin_components/campus_containers';
import CommunityContributions from '../components/feed_page_components/community_contributions';
import BadgeAchievementModal from '../components/shared/badge_achievement_modal';
import FeedPageLeaderboard from '../components/feed_page_components/leaderboard_component';
import { subscribeToChallenges, submitEntry } from '@/app/lib/challenge_submissions';
import { STATUS_TIERS } from '@/app/utils/pointing_system';
import { markBadgeShownInFirestore } from '@/app/lib/firebase_points';
import { incrementStreak } from '@/app/utils/streak_tracker';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
} from 'firebase/firestore';

// ─── Session-storage key ──────────────────────────────────────────────────────
const CAMPUS_SESSION_KEY = 'feedPage_selectedCampus';

// ─── Must match top_navbar_component's height: 72px ──────────────────────────
const NAV_H = 72;

// ─── Loading skeleton ─────────────────────────────────────────────────────────
function LoadingSkeleton() {
  const pulse = {
    background:   'var(--surface-alt)',
    borderRadius: 'var(--radius-md)',
    animation:    'skeletonPulse 1.4s ease-in-out infinite',
  };
  return (
    <>
      <style>{`
        @keyframes skeletonPulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
      `}</style>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ ...pulse, height: '120px', width: '100%' }} />
        <div style={{ ...pulse, height: '200px', width: '100%' }} />
        <div style={{ ...pulse, height: '160px', width: '100%' }} />
      </div>
    </>
  );
}

function MobileDailyTasksView({ onDoTask }) {
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.75rem', animation: 'fadeSlideUp 0.22s cubic-bezier(.34,1.4,.64,1)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '0.02em' }}>Daily Tasks</h2>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>Complete tasks to earn contribution points. Resets at midnight UTC.</p>
      </div>
      <DailyTasksCard onDoTask={onDoTask} />
      <style>{`@keyframes fadeSlideUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }`}</style>
    </div>
  );
}

function DesktopDailyTasksView({ onDoTask }) {
  return (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'center', paddingTop: '2rem', animation: 'fadeSlideUp 0.3s ease-out' }}>
      <div style={{ width: '680px', maxWidth: '100%', background: 'var(--card-bg)', borderRadius: 'var(--radius-lg)', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', border: '1px solid var(--card-border)' }}>
        <DailyTasksCard onDoTask={onDoTask} />
      </div>
      <style>{`@keyframes fadeSlideUp { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }`}</style>
    </div>
  );
}

function TrendingActivitiesView() {
  const [modalOpen,     setModalOpen]     = useState(false);
  const [lockedTrendId, setLockedTrendId] = useState(null);
  const handleJoinTrend   = (id) => { setLockedTrendId(id);   setModalOpen(true); };
  const handleOpenExplore = ()   => { setLockedTrendId(null); setModalOpen(true); };
  const handleCloseModal  = ()   => { setModalOpen(false); setLockedTrendId(null); };
  return (
    <>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem', animation: 'fadeSlideUp 0.22s cubic-bezier(.34,1.4,.64,1)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '0.02em' }}>Trending Activities</h2>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>Join active trends and challenges happening across the community right now.</p>
        </div>
        <SnapshotCard title="Trending Challenges" icon="trending_icon" actionLabel="Explore" onAction={handleOpenExplore}>
          <div style={{ position: 'relative' }}>
            <style>{`.trending-section-list { max-height: none !important; }`}</style>
            <div className="trending-section-list"><TrendingChallenges onJoinTrend={handleJoinTrend} /></div>
          </div>
        </SnapshotCard>
      </div>
      {modalOpen && <StoryComponentModal onClose={handleCloseModal} lockedTrendId={lockedTrendId} />}
      <style>{`@keyframes fadeSlideUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }`}</style>
    </>
  );
}

function CampusView({ campusId, challenges, user, onSubmit }) {
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem', animation: 'fadeSlideUp 0.22s cubic-bezier(.34,1.4,.64,1)' }}>
      <CampusContainer campusId={campusId} challenges={challenges} userCampus={user?.campus ?? ''} currentUser={null} onSubmit={onSubmit} onChallengeUpdated={null} />
      <style>{`@keyframes fadeSlideUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }`}</style>
    </div>
  );
}

function LeaderboardView() {
  return (
    <div style={{
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
      animation: 'fadeSlideUp 0.22s cubic-bezier(.34,1.4,.64,1)',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <h2 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.25rem',
          fontWeight: 800,
          color: 'var(--text-primary)',
          margin: 0,
          letterSpacing: '0.02em',
        }}>
          Leaderboard
        </h2>
        <p style={{
          fontFamily: 'var(--font-body)',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          margin: 0,
          lineHeight: 1.5,
        }}>
          See how campuses and students rank by contribution points.
        </p>
      </div>
      <FeedPageLeaderboard />
      <style>{`@keyframes fadeSlideUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }`}</style>
    </div>
  );
}

const TAB_LABELS = {
  feed:                      'Feed',
  profile:                   'My Profile',
  leaderboard:               'Leaderboard',
  'daily-tasks':             'Daily Tasks',
  'community-contributions': 'Community Contributions',
  'trending-activities':     'Trending Activities',
};

const VALID_TABS = new Set([
  'feed', 'profile', 'leaderboard', 'daily-tasks',
  'community-contributions', 'trending-activities',
]);

function firestoreDocToPost(docSnap) {
  const data = docSnap.data();
  return {
    id:       docSnap.id,
    text:     data.text     ?? '',
    hashtags: data.hashtags ?? [],
    mediaItems: (data.mediaItems ?? []).map(m => ({
      url:          m.url,
      publicId:     m.publicId     ?? null,
      resourceType: m.resourceType ?? 'image',
      mimeType:     m.mimeType     ?? 'image/jpeg',
      previewUrl:   m.url,
      width:        m.width        ?? null,
      height:       m.height       ?? null,
      duration:     m.duration     ?? null,
    })),
    user:      data.user  ?? null,
    tier:      data.tier  ?? null,
    createdAt: data.createdAt?.toDate?.() ?? new Date(data.createdAt ?? Date.now()),
  };
}

function buildAchievement(result) {
  if (!result?.ok) return null;
  if (result.tieredUp && result.newTier) {
    return { ...result.newTier, isMajorTier: true };
  }
  if (result.subRankedUp && result.newSubRank) {
    const parentTier = STATUS_TIERS.find(t => t.id === result.newSubRank.tierId) ?? null;
    return { ...result.newSubRank, isMajorTier: false, parentTier };
  }
  return null;
}

function getBadgeId(achievement) {
  if (achievement.isMajorTier) return achievement.id ?? '';
  const tierId = achievement.tierId ?? achievement.parentTier?.id ?? '';
  const label  = achievement.label ?? '';
  return `${tierId}:${label}`;
}

// ─── Inner page ───────────────────────────────────────────────────────────────
function FeedPageInner() {
  const searchParams = useSearchParams();
  const router       = useRouter();
  const user         = useCurrentUser();

  const [isMobile,       setIsMobile]      = useState(false);
  const [feedPosts,      setFeedPosts]      = useState([]);
  const [feedLoading,    setFeedLoading]    = useState(true);
  const [activeTask,     setActiveTask]     = useState(null);
  const [feedRefreshKey, setFeedRefreshKey] = useState(0);

  const [achievement, setAchievement] = useState(null);

  const handleAwardResult = useCallback(async (awardResult) => {
    const built = buildAchievement(awardResult);
    if (!built) return;
    const badgeId = getBadgeId(built);
    if (!badgeId) return;
    const shownIds = user?.shownBadgeIds ?? [];
    if (shownIds.includes(badgeId)) return;
    if (user?.uid) await markBadgeShownInFirestore(user.uid, badgeId);
    setAchievement(built);
  }, [user]);

  const handleCloseBadgeModal = useCallback(() => setAchievement(null), []);

  useEffect(() => {
    const handler = (e) => setAchievement(e.detail);
    window.addEventListener('ambag:test-achievement', handler);
    return () => window.removeEventListener('ambag:test-achievement', handler);
  }, []);

  useEffect(() => {
    const handler = (e) => { if (e.detail) handleAwardResult(e.detail); };
    window.addEventListener('ambag:award-result', handler);
    return () => window.removeEventListener('ambag:award-result', handler);
  }, [handleAwardResult]);

  const [selectedCampus,  setSelectedCampus]  = useState(null);
  const [challenges,      setChallenges]       = useState([]);
  const [challengesReady, setChallengesReady]  = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem(CAMPUS_SESSION_KEY);
    if (saved) setSelectedCampus(saved);
  }, []);

  useEffect(() => {
    if (selectedCampus) sessionStorage.setItem(CAMPUS_SESSION_KEY, selectedCampus);
    else sessionStorage.removeItem(CAMPUS_SESSION_KEY);
  }, [selectedCampus]);

  const scrollContainerRef = useRef(null);
  const rawTab      = searchParams.get('tab') ?? 'feed';
  const activeView  = VALID_TABS.has(rawTab) ? rawTab : 'feed';
  const postIdParam = searchParams.get('postId');

  const switchTab = useCallback((tab) => {
    if (!VALID_TABS.has(tab)) return;
    setSelectedCampus(null);
    router.push(`?tab=${tab}`, { scroll: false });
  }, [router]);

  const handleBranchChange = useCallback((branch) => setSelectedCampus(branch), []);

  const handleLogoClick = useCallback(() => {
    setSelectedCampus(null);
    if (activeView !== 'feed') { router.push('?tab=feed', { scroll: false }); return; }
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    setFeedRefreshKey(k => k + 1);
  }, [activeView, router]);

  const prevTabRef = useRef(activeView);
  useEffect(() => {
    if (prevTabRef.current !== 'feed' && activeView === 'feed') {
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
      setFeedRefreshKey(k => k + 1);
    }
    prevTabRef.current = activeView;
  }, [activeView]);

  // ── Scroll-to-post logic ──────────────────────────────────────────────────
  //
  // FIX: The old logic had two bugs:
  //   1. It called router.replace() to clean the URL inside the retry loop,
  //      which cleared postIdParam before retries could finish — so if the
  //      post element wasn't in the DOM yet on the first try, all subsequent
  //      retries were skipped.
  //   2. The effect only re-ran when feedLoading changed, but if posts loaded
  //      before the component mounted (e.g. cached), the effect never fired.
  //
  // The fix separates concerns:
  //   - scrollToPost() is a stable ref-based function that retries up to 15
  //     times (3 seconds total) without depending on React state mid-loop.
  //   - The effect that triggers it re-runs whenever EITHER postIdParam OR
  //     feedLoading changes, so it works regardless of which settles last.
  //   - URL cleanup (router.replace) only happens AFTER a successful scroll,
  //     not inside the retry loop.

  const scrollToPost = useCallback((postId) => {
    const scrollContainer = scrollContainerRef.current;
    let attempts = 0;
    const MAX_ATTEMPTS = 15;  // 15 × 200ms = 3 seconds
    const INTERVAL_MS  = 200;

    const tryScroll = () => {
      attempts++;
      const el = document.getElementById(`post-${postId}`);

      if (el) {
        // Scroll the post into view inside the feed's scroll container
        const containerRect = scrollContainer?.getBoundingClientRect() ?? { top: 0 };
        const elRect        = el.getBoundingClientRect();
        const offset        = elRect.top - containerRect.top - 80;
        if (scrollContainer) {
          scrollContainer.scrollBy({ top: offset, behavior: 'smooth' });
        }

        // Highlight the post with a green outline that fades out
        el.style.transition   = 'outline 0.3s ease, box-shadow 0.3s ease';
        el.style.outline      = '2px solid var(--brand-primary, #4db89a)';
        el.style.boxShadow    = '0 0 0 5px rgba(77,184,154,0.18)';
        el.style.borderRadius = 'var(--radius-lg, 12px)';
        setTimeout(() => {
          el.style.outline   = '2px solid transparent';
          el.style.boxShadow = '';
        }, 2500);

        // Clean the URL now that we've successfully scrolled
        router.replace('/feed_page?tab=feed', { scroll: false });
        return; // done
      }

      // Post element not in DOM yet — retry if we still have attempts left
      if (attempts < MAX_ATTEMPTS) {
        setTimeout(tryScroll, INTERVAL_MS);
      }
      // If we exhaust retries silently, the user is just on the feed normally
    };

    tryScroll();
  }, [router]);

  useEffect(() => {
    // Only run when we're on the feed tab with a postId param and data is loaded
    if (!postIdParam || activeView !== 'feed' || feedLoading) return;
    scrollToPost(postIdParam);
  }, [postIdParam, activeView, feedLoading, scrollToPost]);

  useEffect(() => { initTheme(); }, []);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const unsub = subscribeToChallenges(
      ({ challenges: data }) => { setChallenges(data); setChallengesReady(true); },
      (err) => { console.error('[FeedPage] challenges listener error:', err); setChallengesReady(true); },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let unsubFirestore = null;
    const unsubAuth = auth.onAuthStateChanged(async (firebaseUser) => {
      if (unsubFirestore) { unsubFirestore(); unsubFirestore = null; }
      if (!firebaseUser) { setFeedPosts([]); setFeedLoading(false); router.push('/'); return; }
      if (isAdminEmail(firebaseUser.email ?? '')) { router.replace('/super_admin'); return; }
      await loadThemeFromFirestore(firebaseUser.uid);
      setFeedLoading(true);
      const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
      unsubFirestore = onSnapshot(
        q,
        (snapshot) => { setFeedPosts(snapshot.docs.map(firestoreDocToPost)); setFeedLoading(false); },
        (err) => { if (err.code !== 'permission-denied') { console.error('[FeedPage] posts listener error:', err); setFeedLoading(false); } },
      );
    });
    return () => { unsubAuth(); if (unsubFirestore) unsubFirestore(); };
  }, []);

  const handleStreakIncrement = useCallback(async () => {
    if (!user?.uid) return;
    try { await incrementStreak(user.uid); }
    catch (err) { console.warn('[FeedPage] incrementStreak failed:', err.message); }
  }, [user?.uid]);

  const handleChallengeSubmit = useCallback(async (challenge) => {
    if (!user) return;
    const result = await submitEntry(challenge.id, {
      uid:      user.uid,
      campus:   user.campus ?? '',
      userName: user.displayName ?? user.email ?? 'Anonymous',
    });
    if (result.error) {
      console.error('[FeedPage] submitEntry error:', result.error);
    } else {
      handleAwardResult(result);
      handleStreakIncrement();
    }
  }, [user, handleAwardResult, handleStreakIncrement]);

  const isLoading  = user === undefined || feedLoading;
  const showCampus = !!selectedCampus;

  return (
    <>
      <TopNavbar onLogoClick={handleLogoClick} />
      <LeftNavbar
        activeView={activeView}
        onViewChange={switchTab}
        selectedCampus={selectedCampus}
        onBranchChange={handleBranchChange}
      />

      <div
        ref={scrollContainerRef}
        style={{
          position:      'relative',
          zIndex:        0,
          marginLeft:    isMobile ? '0' : '240px',
          marginTop:     `${NAV_H}px`,
          height:        `calc(100vh - ${NAV_H}px)`,
          background:    'var(--background)',
          display:       'flex',
          gap:           isMobile ? '0' : '1.25rem',
          padding:       isMobile ? '0.75rem' : '1.25rem',
          overflowY:     'auto',
          overflowX:     'hidden',
          paddingBottom: isMobile ? '70px' : '1.25rem',
        }}
      >
        <main style={{
          flex: 1, minWidth: 0,
          maxWidth:      isMobile ? '100%' : 'none',
          display:       'flex',
          flexDirection: 'column',
          alignItems:    'flex-start',
          gap:           isMobile ? '0.75rem' : '1rem',
        }}>
          {isLoading ? (
            <LoadingSkeleton />
          ) : showCampus ? (
            <CampusView
              key={selectedCampus}
              campusId={selectedCampus}
              challenges={challenges}
              user={user}
              onSubmit={handleChallengeSubmit}
            />
          ) : (
            <>
              {activeView === 'feed' && (
                <>
                  <StoryComponent />
                  <ContentsComponent
                    key={feedRefreshKey}
                    posts={feedPosts}
                    onPostsChange={setFeedPosts}
                    lockedTask={activeTask}
                    onTaskModalClose={() => setActiveTask(null)}
                    onAwardResult={handleAwardResult}
                    onStreakIncrement={handleStreakIncrement}
                  />
                </>
              )}

              {activeView === 'profile' && (
                <UserProfileComponent onSwitchToFeed={() => switchTab('feed')} />
              )}

              {activeView === 'daily-tasks' && isMobile && (
                <MobileDailyTasksView onDoTask={(task) => setActiveTask(task)} />
              )}
              {activeView === 'daily-tasks' && !isMobile && (
                <DesktopDailyTasksView onDoTask={(task) => setActiveTask(task)} />
              )}

              {activeView === 'trending-activities' && <TrendingActivitiesView />}
              {activeView === 'community-contributions' && <CommunityContributions />}
              {activeView === 'leaderboard' && <LeaderboardView />}
            </>
          )}
        </main>

        <RightNavbar
          isVisible={activeView === 'feed' && !isMobile && !showCampus}
          onDoTask={(task) => setActiveTask(task)}
          onViewChange={switchTab}
        />
      </div>

      {activeView === 'daily-tasks' && !showCampus && (
        <ContributionsComponent
          hideTrigger
          lockedTask={activeTask}
          onTaskModalClose={() => setActiveTask(null)}
          onPostSubmitted={(snapshot) => {
            setFeedPosts(prev => [snapshot, ...prev]);
            setActiveTask(null);
            switchTab('feed');
            handleStreakIncrement();
          }}
          onAwardResult={handleAwardResult}
        />
      )}

      <BadgeAchievementModal
        achievement={achievement}
        onClose={handleCloseBadgeModal}
      />
    </>
  );
}

export default function FeedPage() {
  return (
    <Suspense fallback={null}>
      <FeedPageInner />
    </Suspense>
  );
}