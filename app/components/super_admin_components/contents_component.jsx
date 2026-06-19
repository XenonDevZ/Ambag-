'use client';

import { useState, useEffect } from 'react';
import LeaderboardComponent      from './leaderboard_component';
import ActiveChallengesComponent from './active_challenges_component';
import SystemSDGCardComponents   from './system_sdg_cards_component';

export default function ContentsComponent() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return (
    <div style={{
      display:       'flex',
      flexDirection: 'column',
      gap:           '1.25rem',
      width:         '100%',
    }}>
      {/* ── Campus points leaderboard + pie chart ── */}
      <LeaderboardComponent />

      {/* ── Active challenges table ── */}
      <ActiveChallengesComponent />

      {/* ── System Alerts (40%) + SDG Tag Performance (60%) ── */}
      <div style={{
        display:       'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap:           '1rem',
        alignItems:    'stretch',
        width:         '100%',
      }}>
        {/* System Alerts — 40% */}
        <div style={{ flex: isMobile ? '1 1 auto' : '0 0 40%', minWidth: 0 }}>
          <SystemSDGCardComponents slot="alerts" />
        </div>

        {/* SDG Tag Performance — 60% */}
        <div style={{ flex: isMobile ? '1 1 auto' : '0 0 calc(60% - 1rem)', minWidth: 0 }}>
          <SystemSDGCardComponents slot="sdg" />
        </div>
      </div>
    </div>
  );
}