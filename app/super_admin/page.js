'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { auth, isAdminEmail, db } from '@/app/lib/firebase';
import { loadThemeFromFirestore, initTheme } from '@/app/utils/themes';
import { useCurrentUser } from '@/app/lib/user_info';
import { publishChallenge, subscribeToChallenges } from '@/app/lib/challenge_submissions';
import SuperAdminTopNavbar from '../components/super_admin_components/top_navbar_component';
import SuperAdminLeftNavbar from '../components/super_admin_components/left_navbar_component';
import SummaryCardsComponent from '../components/super_admin_components/summary_cards_component';
import ContentsComponent from '../components/super_admin_components/contents_component';
import CampusContainer from '../components/super_admin_components/campus_containers';
import ChallengeCreated from '../components/super_admin_components/challenge_created';
import NewChallengeModal from '../components/super_admin_components/new_challenge_modal';
import CreateAccountComponent from '../components/super_admin_components/create_acc_components';
import BadgeStatusComponents from '../components/super_admin_components/badge_status_components'; // ← NEW

// ─── Session-storage keys ─────────────────────────────────────────────────────
const CAMPUS_SESSION_KEY = 'superAdmin_selectedCampus';
const TAB_SESSION_KEY    = 'superAdmin_activeTab';

const VALID_TABS = new Set([
  'dashboard',
  'challenge-submissions',
  'badge-status',
  'create-account',
]);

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

function SuperAdminPageInner() {
  const searchParams = useSearchParams();
  const router       = useRouter();
  const user         = useCurrentUser();

  const [isMobile,  setIsMobile]  = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [adminUid,  setAdminUid]  = useState(null);

  const [challenges,         setChallenges]         = useState([]);
  const [showChallengeModal, setShowChallengeModal] = useState(false);

  // ── Always initialise to safe defaults (no sessionStorage on the server) ──
  const [selectedCampus, setSelectedCampus] = useState(null);
  const [activeView,     setActiveView]     = useState('dashboard');

  // ── Restore persisted state from sessionStorage after first client render ──
  useEffect(() => {
    const savedCampus = sessionStorage.getItem(CAMPUS_SESSION_KEY);
    if (savedCampus) setSelectedCampus(savedCampus);

    const savedTab = sessionStorage.getItem(TAB_SESSION_KEY);
    if (savedTab && VALID_TABS.has(savedTab)) setActiveView(savedTab);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync activeView when the URL ?tab param changes ──────────────────────
  useEffect(() => {
    const tab       = searchParams.get('tab') ?? 'dashboard';
    const validated = VALID_TABS.has(tab) ? tab : 'dashboard';
    setActiveView(validated);
    sessionStorage.setItem(TAB_SESSION_KEY, validated);
  }, [searchParams]);

  // ── Auto-select campus from ?campus= URL param (QR code deep-link) ──
  useEffect(() => {
    const campus = searchParams.get('campus');
    if (!campus) return;
    setSelectedCampus(campus);
    sessionStorage.setItem(CAMPUS_SESSION_KEY, campus);
    const url = new URL(window.location.href);
    url.searchParams.delete('campus');
    window.history.replaceState({}, '', url.toString());
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Keep sessionStorage in sync with selectedCampus ──────────────────────
  useEffect(() => {
    if (selectedCampus) {
      sessionStorage.setItem(CAMPUS_SESSION_KEY, selectedCampus);
    } else {
      sessionStorage.removeItem(CAMPUS_SESSION_KEY);
    }
  }, [selectedCampus]);

  const unsubChallengesRef = useRef(null);

  const switchTab = (tab) => {
    if (!VALID_TABS.has(tab)) return;
    setActiveView(tab);
    setSelectedCampus(null);
    sessionStorage.setItem(TAB_SESSION_KEY, tab);
    router.push(`?tab=${tab}`, { scroll: false });
  };

  const handleBranchChange = (branch) => {
    setSelectedCampus(branch);
  };

  useEffect(() => { initTheme(); }, []);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const unsubAuth = auth.onAuthStateChanged(async (firebaseUser) => {
      if (unsubChallengesRef.current) {
        unsubChallengesRef.current();
        unsubChallengesRef.current = null;
      }

      if (!firebaseUser) { router.replace('/'); return; }
      if (!isAdminEmail(firebaseUser.email ?? '')) { router.replace('/feed_page'); return; }

      await loadThemeFromFirestore(firebaseUser.uid);
      setAdminUid(firebaseUser.uid);
      setIsLoading(false);

      const unsub = subscribeToChallenges(
        ({ challenges }) => setChallenges(challenges),
        ({ error, code }) => console.error('[challenges]', code, error)
      );
      unsubChallengesRef.current = unsub;
    });

    return () => {
      unsubAuth();
      if (unsubChallengesRef.current) {
        unsubChallengesRef.current();
        unsubChallengesRef.current = null;
      }
    };
  }, [router]);

  const handlePublish = useCallback(async (newChallenge) => {
    const currentAdminUid = auth.currentUser?.uid;
    if (!currentAdminUid) throw new Error('Not authenticated.');
    const result = await publishChallenge(newChallenge, currentAdminUid);
    if (result.error) throw new Error(result.error);
  }, []);

  const handleChallengeUpdated = useCallback((challengeId, action) => {
    if (action === 'delete') {
      setChallenges(prev => prev.filter(c => c.id !== challengeId));
    }
  }, []);

  const userCampus = user?.campus ?? 'NU Manila';
  const loading    = user === undefined || isLoading;

  const renderMain = () => {
    if (loading) return <LoadingSkeleton />;

    // Campus view takes priority over tab view
    if (selectedCampus) {
      return (
        <CampusContainer
          campusId={selectedCampus}
          challenges={challenges}
          userCampus={userCampus}
          currentUser={user}
          onChallengeUpdated={handleChallengeUpdated}
          showDrafts
        />
      );
    }

    switch (activeView) {
      case 'dashboard':
        return (
          <>
            <SummaryCardsComponent onNewChallenge={() => setShowChallengeModal(true)} />
            <ContentsComponent />
          </>
        );

      case 'challenge-submissions':
        return (
          <ChallengeCreated
            challenges={challenges}
            currentUser={user}
            onChallengeUpdated={handleChallengeUpdated}
          />
        );

      case 'create-account':
        return <CreateAccountComponent />;

      case 'badge-status':                   // ← NEW
        return <BadgeStatusComponents />;    // ← NEW

      default:
        return null;
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--background)', display: 'flex', flexDirection: 'column' }}>
      <SuperAdminTopNavbar />

      <SuperAdminLeftNavbar
        activeView={activeView}
        onViewChange={switchTab}
        selectedCampus={selectedCampus}
        onBranchChange={handleBranchChange}
      />

      <main style={{
        marginLeft:    isMobile ? '0' : '240px',
        marginTop:     '72px',
        flex:          1,
        padding:       isMobile ? '0.75rem' : '1.5rem 2rem',
        display:       'flex',
        flexDirection: 'column',
        gap:           '1.5rem',
        paddingBottom: isMobile ? '70px' : '1.5rem',
        minHeight:     'calc(100vh - 72px)',
        background:    'var(--background)',
      }}>
        {renderMain()}
      </main>

      {showChallengeModal && (
        <NewChallengeModal
          adminUid={adminUid}
          onClose={() => setShowChallengeModal(false)}
          onPublish={handlePublish}
        />
      )}
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense fallback={null}>
      <SuperAdminPageInner />
    </Suspense>
  );
}