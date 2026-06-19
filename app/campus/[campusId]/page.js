'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { auth, isAdminEmail, db } from '@/app/lib/firebase';
import { loadThemeFromFirestore, initTheme } from '@/app/utils/themes';
import { useCurrentUser } from '@/app/lib/user_info';
import { subscribeToChallenges } from '@/app/lib/challenge_submissions';
import CampusContainer from '@/app/components/super_admin_components/campus_containers';

// ── Loading skeleton ──────────────────────────────────────────────────────────
function LoadingSkeleton() {
  return (
    <>
      <style>{`
        @keyframes campusSkeletonPulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.35; }
        }
      `}</style>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '1.5rem' }}>
        {[120, 220, 160, 200].map((h, i) => (
          <div
            key={i}
            style={{
              height: h,
              width: '100%',
              background: 'var(--surface-alt, rgba(255,255,255,0.06))',
              borderRadius: 'var(--radius-md, 12px)',
              animation: `campusSkeletonPulse 1.4s ease-in-out ${i * 0.1}s infinite`,
            }}
          />
        ))}
      </div>
    </>
  );
}

// ── Auth gate states ──────────────────────────────────────────────────────────
function NotSignedIn({ campusId, onSignIn }) {
  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--background, #0d1117)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1.5rem',
    }}>
      <div style={{
        background: 'var(--card-bg, rgba(255,255,255,0.04))',
        border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
        borderRadius: 'var(--radius-xl, 20px)',
        padding: '2.5rem 2rem',
        maxWidth: 400,
        width: '100%',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1rem',
      }}>
        <div style={{
          width: 56, height: 56,
          borderRadius: '50%',
          background: 'rgba(var(--brand-primary-rgb, 77,184,154), 0.1)',
          border: '2px solid var(--brand-primary, #4db89a)',
          display: 'grid',
          placeItems: 'center',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary, #4db89a)" strokeWidth="2" strokeLinecap="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>
        <div>
          <h2 style={{
            margin: '0 0 0.4rem',
            fontFamily: 'var(--font-display, sans-serif)',
            fontWeight: 800,
            fontSize: '1.2rem',
            color: 'var(--text-primary, #fff)',
          }}>
            Sign in to view this campus
          </h2>
          <p style={{
            margin: 0,
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize: '0.85rem',
            color: 'var(--text-muted, rgba(255,255,255,0.5))',
            lineHeight: 1.6,
          }}>
            You need to be signed in to your National University account to view campus challenges and submissions.
          </p>
        </div>
        <button
          onClick={onSignIn}
          style={{
            marginTop: '0.5rem',
            width: '100%',
            padding: '0.75rem',
            background: 'var(--brand-primary, #4db89a)',
            border: 'none',
            borderRadius: 'var(--radius-pill, 999px)',
            fontFamily: 'var(--font-body, sans-serif)',
            fontWeight: 700,
            fontSize: '0.9rem',
            color: 'var(--text-inverse, #0d1117)',
            cursor: 'pointer',
            transition: 'opacity 0.15s',
          }}
          onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
          onMouseLeave={e => e.currentTarget.style.opacity = '1'}
        >
          Go to Sign In
        </button>
      </div>
    </div>
  );
}

// ── Minimal top bar for non-admin visitors ────────────────────────────────────
function CampusTopBar({ campusId }) {
  const label = campusId?.startsWith('NU ') ? campusId : `NU ${campusId}`;
  return (
    <header style={{
      position: 'fixed',
      top: 0, left: 0, right: 0,
      height: 60,
      background: 'var(--card-bg, rgba(13,17,23,0.95))',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid var(--card-border, rgba(255,255,255,0.08))',
      display: 'flex',
      alignItems: 'center',
      padding: '0 1.5rem',
      gap: '0.75rem',
      zIndex: 1000,
    }}>
      {/* NU Logo */}
      <div style={{
        width: 32, height: 32,
        borderRadius: '50%',
        background: 'var(--surface-alt, rgba(255,255,255,0.06))',
        border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/logos/nu_logo.png"
          alt="NU"
          style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 4 }}
        />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          margin: 0,
          fontFamily: 'var(--font-display, sans-serif)',
          fontWeight: 800,
          fontSize: '0.9rem',
          color: 'var(--text-primary, #fff)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {label}
        </p>
        <p style={{
          margin: 0,
          fontFamily: 'var(--font-body, sans-serif)',
          fontSize: '0.62rem',
          fontWeight: 600,
          color: 'var(--brand-primary, #4db89a)',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
        }}>
          Campus Challenges
        </p>
      </div>
    </header>
  );
}

// ── Inner page (needs useSearchParams so must be inside Suspense) ─────────────
function CampusPageInner() {
  const params       = useParams();
  const searchParams = useSearchParams();
  const router       = useRouter();
  const user         = useCurrentUser();

  // Decode the dynamic segment: "NU%20Manila" → "NU Manila"
  const campusId = params?.campusId
    ? decodeURIComponent(String(params.campusId))
    : null;

  const [authState,   setAuthState]   = useState('loading'); // 'loading' | 'signed-in' | 'signed-out'
  const [challenges,  setChallenges]  = useState([]);
  const [themeReady,  setThemeReady]  = useState(false);

  const unsubChallengesRef = useRef(null);

  // ── Init theme ─────────────────────────────────────────────────────────────
  useEffect(() => { initTheme(); }, []);

  // ── Auth + challenges listener ─────────────────────────────────────────────
  useEffect(() => {
    const unsubAuth = auth.onAuthStateChanged(async (firebaseUser) => {
      // Tear down any existing challenges listener first
      if (unsubChallengesRef.current) {
        unsubChallengesRef.current();
        unsubChallengesRef.current = null;
      }

      if (!firebaseUser) {
        setAuthState('signed-out');
        return;
      }

      // Load user's saved theme
      await loadThemeFromFirestore(firebaseUser.uid);
      setThemeReady(true);
      setAuthState('signed-in');

      // Subscribe to challenges (all campuses — CampusContainer filters by campusId)
      const unsub = subscribeToChallenges(
        ({ challenges: incoming }) => setChallenges(incoming),
        ({ error, code }) => console.error('[CampusPage] challenges error:', code, error),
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
  }, []);

  // ── Optimistic challenge removal (delete action) ───────────────────────────
  const handleChallengeUpdated = useCallback((challengeId, action) => {
    if (action === 'delete') {
      setChallenges(prev => prev.filter(c => c.id !== challengeId));
    }
  }, []);

  // ── Derive values ──────────────────────────────────────────────────────────
  const isSuperAdmin = isAdminEmail(user?.email ?? '');
  const userCampus   = user?.campus ?? user?.campusId ?? '';
  const isLoading    = authState === 'loading' || user === undefined;

  // ── Redirect unsigned-in users to login ───────────────────────────────────
  if (authState === 'signed-out') {
    return (
      <NotSignedIn
        campusId={campusId}
        onSignIn={() => {
          // Preserve the current URL so the user is sent back after login
          const returnTo = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/?returnTo=${returnTo}`);
        }}
      />
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--background, #0d1117)',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Only show the slim top bar for non-super-admins */}
      {!isSuperAdmin && <CampusTopBar campusId={campusId} />}

      <main style={{
        flex: 1,
        marginTop: isSuperAdmin ? 0 : 60,
        padding: '1.5rem',
        maxWidth: 1200,
        width: '100%',
        margin: `${isSuperAdmin ? 0 : 60}px auto 0`,
        boxSizing: 'border-box',
      }}>
        {isLoading ? (
          <LoadingSkeleton />
        ) : (
          <CampusContainer
            campusId={campusId}
            challenges={challenges}
            userCampus={userCampus}
            currentUser={user}
            onChallengeUpdated={handleChallengeUpdated}
            // Super-admins coming directly via URL can still see drafts
            showDrafts={isSuperAdmin}
          />
        )}
      </main>
    </div>
  );
}

// ── Page export (Suspense boundary required for useSearchParams) ──────────────
export default function CampusPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', background: 'var(--background, #0d1117)' }}>
        <LoadingSkeleton />
      </div>
    }>
      <CampusPageInner />
    </Suspense>
  );
}