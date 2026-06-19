'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { slideAndNavigate } from '@/app/lib/slide_navigate';

export const SDG_META = {
  1:  { label: 'No Poverty',              color: '#E5243B', icon: '/assets/icons/poverty_icon.png'      },
  2:  { label: 'Zero Hunger',             color: '#DDA63A', icon: '/assets/icons/hunger_icon.png'       },
  3:  { label: 'Good Health',             color: '#4C9F38', icon: '/assets/icons/health_icon.png'       },
  4:  { label: 'Quality Education',       color: '#C5192D', icon: '/assets/icons/education_icon.png'    },
  5:  { label: 'Gender Equality',         color: '#FF3A21', icon: '/assets/icons/equality_icon.png'     },
  6:  { label: 'Clean Water',             color: '#26BDE2', icon: '/assets/icons/water_icon.png'        },
  7:  { label: 'Affordable Energy',       color: '#FEDC00', icon: '/assets/icons/energy_icon.png'       },
  8:  { label: 'Decent Work',             color: '#A21942', icon: '/assets/icons/work_icon.png'         },
  9:  { label: 'Industry & Innovation',   color: '#FD6925', icon: '/assets/icons/industry_icon.png'     },
  10: { label: 'Reduced Inequalities',    color: '#DD1367', icon: '/assets/icons/inequalities_icon.png' },
  11: { label: 'Sustainable Cities',      color: '#FD9D24', icon: '/assets/icons/city_icon.png'         },
  12: { label: 'Responsible Consumption', color: '#BF8B2E', icon: '/assets/icons/consumption_icon.png'  },
  13: { label: 'Climate Action',          color: '#3F7E44', icon: '/assets/icons/climate_icon.png'      },
  14: { label: 'Life Below Water',        color: '#0A97D9', icon: '/assets/icons/below_water_icon.png'  },
  15: { label: 'Life On Land',            color: '#56C02B', icon: '/assets/icons/life_land_icon.png'    },
  16: { label: 'Peace & Justice',         color: '#00689D', icon: '/assets/icons/peace_icon.png'        },
  17: { label: 'Partnerships',            color: '#19486A', icon: '/assets/icons/partnerships_icon.png' },
};

// ─── Scoring (answers → display percentages) ──────────────────────────────────
// Used only for rendering the donut chart and legend.
// Saving to Firestore and setting isNewUser are handled upstream in
// assessment_component before this modal mounts.

function getSDGScoreFromAnswers(answers) {
  const scores = Object.fromEntries(Object.keys(SDG_META).map(k => [k, 0]));
  if (!answers) return scores;

  const roleHits      = { student: [4,8], faculty: [4,9], staff: [8,11], org_officer: [11,16,17] };
  const afternoonHits = { nature: [13,15], workshop: [4,8], city: [11,9], volunteering: [1,10,17] };
  const headlineHits  = { rising_seas: [13,14], urban: [11,1], gender_gap: [5,10], solar_power: [7,9] };
  const doThisHits    = { plant_trees: [15,13], donate_meal: [2,1], single_plastic: [12,14], river_cleanup: [6,14,15], solar_lamp: [7,11], books: [4,17] };
  const showUpHits    = { solo: [8,12], team: [17,16], organizer: [11,16], advocate: [13,5] };

  (roleHits[answers.role]           || []).forEach(s => { scores[s] += 2; });
  (afternoonHits[answers.afternoon] || []).forEach(s => { scores[s] += 3; });
  (headlineHits[answers.headline]   || []).forEach(s => { scores[s] += 3; });
  (doThisHits[answers.doThis]       || []).forEach(s => { scores[s] += 4; });
  (showUpHits[answers.showUp]       || []).forEach(s => { scores[s] += 3; });

  return scores;
}

function generateTopSDGs(scores) {
  const items = Object.entries(scores)
    .map(([id, value]) => ({ id: Number(id), value }))
    .filter(item => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const total = items.reduce((sum, item) => sum + item.value, 0);

  return items.map(item => ({
    ...item,
    label:      SDG_META[item.id]?.label ?? `SDG ${item.id}`,
    icon:       SDG_META[item.id]?.icon  ?? null,
    color:      SDG_META[item.id]?.color ?? '#888',
    percentage: total > 0 ? Math.round((item.value / total) * 100) : 0,
  }));
}

function buildConicGradient(topData) {
  let offset = 0;
  const slices = topData.map(item => {
    const slice = `${item.color} ${offset}% ${offset + item.percentage}%`;
    offset += item.percentage;
    return slice;
  });
  if (offset < 100) slices.push(`#e8f5e3 ${offset}% 100%`);
  return slices.join(', ');
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * Props:
 *   answers    – quiz answer object (for display scoring only)
 *   topSdgIds  – number[] already saved to Firestore by assessment_component
 *   onClose    – called when the user taps ✕ without navigating
 *
 * This component is display-only. It does NOT call saveSDGInterests or
 * touch sessionStorage. assessment_component.jsx handles both before
 * rendering this modal, so isNewUser is always set before "Head to feed" fires.
 */
export default function SDGReportComponent({ answers, topSdgIds, onClose }) {
  const router = useRouter();

  const sdgScores = useMemo(() => getSDGScoreFromAnswers(answers), [answers]);
  const topSDGs   = useMemo(() => generateTopSDGs(sdgScores),      [sdgScores]);

  const hasData  = topSDGs.length > 0;
  const topSDG   = hasData ? topSDGs[0] : null;
  const gradient = hasData ? buildConicGradient(topSDGs) : '#e8f5e3 0% 100%';

  // ── Navigate to feed page ─────────────────────────────────────────────────
  // slideAndNavigate covers the screen BEFORE router.push fires so the feed
  // page mounts exactly once and reads isNewUser on that single mount,
  // triggering the Spark badge modal correctly.
  const handleHeadToFeed = () => {
    slideAndNavigate(router, '/feed_page');
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2000,
      background: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem',
    }}>
      <div style={{
        width: 'min(560px, 100%)',
        background: '#fff',
        borderRadius: '24px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        border: '4px solid #2d7a1f',
        overflow: 'hidden',
        position: 'relative',
      }}>

        {/* ── Header ── */}
        <div style={{
          background: 'linear-gradient(135deg, #2d7a1f 0%, #4a9e36 100%)',
          padding: '1.4rem 1.5rem 1.2rem',
          display: 'flex', alignItems: 'center', gap: '1rem',
          position: 'relative',
        }}>
          <div style={{
            width: 68, height: 68, borderRadius: '50%',
            background: 'rgba(255,255,255,0.2)',
            border: '2px solid rgba(255,255,255,0.6)',
            display: 'grid', placeItems: 'center',
            flexShrink: 0, overflow: 'hidden', padding: '10px',
          }}>
            {topSDG?.icon ? (
              <Image src={topSDG.icon} alt={topSDG.label} width={44} height={44}
                style={{ objectFit: 'contain', filter: 'brightness(0) invert(1)' }} />
            ) : (
              <span style={{ fontSize: '1.8rem' }}>🌱</span>
            )}
          </div>

          <div style={{ flex: 1 }}>
            <p style={{
              margin: 0, color: 'rgba(255,255,255,0.85)',
              fontFamily: 'Inter, sans-serif', fontWeight: 600,
              fontSize: '0.82rem', letterSpacing: '0.08em',
              textTransform: 'uppercase', marginBottom: '0.2rem',
            }}>
              Your SDG Profile
            </p>
            <h2 style={{
              margin: 0, fontSize: 'clamp(1.3rem, 4vw, 1.8rem)',
              color: '#fff', letterSpacing: '0.02em', textTransform: 'uppercase',
              fontFamily: 'BatangasBold, sans-serif', lineHeight: 1.1,
            }}>
              {topSDG?.label ?? 'Your SDG'}
            </h2>
            <p style={{ margin: '0.3rem 0 0', color: 'rgba(255,255,255,0.8)', fontFamily: 'Inter, sans-serif', fontSize: '0.8rem' }}>
              SDG {topSDG?.id ?? '—'}
            </p>
          </div>

          <button onClick={onClose} style={{
            position: 'absolute', top: '0.8rem', right: '0.9rem',
            border: 'none', background: 'rgba(255,255,255,0.25)',
            color: '#fff', fontSize: '1rem', cursor: 'pointer',
            fontWeight: 700, borderRadius: '50%',
            width: 32, height: 32, display: 'grid', placeItems: 'center',
            transition: 'background 0.15s',
          }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.4)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.25)'; }}
          >
            ✕
          </button>
        </div>

        {/* ── Body ── */}
        <div style={{ padding: '1.25rem 1.5rem 1.5rem' }}>

          {/* Donut + legend */}
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            gap: '1.25rem', alignItems: 'center', marginBottom: '1.1rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div style={{
                width: 140, height: 140, borderRadius: '50%',
                background: `conic-gradient(${gradient})`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
              }}>
                <div style={{
                  width: 72, height: 72, borderRadius: '50%',
                  background: '#fff', display: 'grid', placeItems: 'center',
                  boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.08)', padding: '10px',
                }}>
                  {topSDG?.icon ? (
                    <Image src={topSDG.icon} alt={topSDG.label} width={38} height={38} style={{ objectFit: 'contain' }} />
                  ) : (
                    <span style={{ fontSize: '1.5rem' }}>🌱</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {!hasData ? (
                <p style={{ margin: 0, color: '#888', fontSize: '0.85rem' }}>
                  Complete the assessment to see your SDG breakdown.
                </p>
              ) : (
                topSDGs.map((item, index) => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {item.icon ? (
                      <div style={{ width: 22, height: 22, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                        <Image src={item.icon} alt={item.label} width={22} height={22} style={{ objectFit: 'contain' }} />
                      </div>
                    ) : (
                      <div style={{ width: 12, height: 12, borderRadius: '3px', background: item.color, flexShrink: 0 }} />
                    )}
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                    <span style={{
                      fontFamily: 'Inter, sans-serif',
                      fontWeight: index === 0 ? 700 : 500,
                      color: index === 0 ? '#111' : '#444',
                      fontSize: index === 0 ? '0.88rem' : '0.82rem',
                      flex: 1, lineHeight: 1.2,
                    }}>
                      {item.label}
                    </span>
                    <span style={{
                      color: item.color, fontWeight: 700,
                      fontSize: '0.85rem', fontFamily: 'Inter, sans-serif', flexShrink: 0,
                    }}>
                      {item.percentage}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Caption */}
          <p style={{
            margin: '0 0 1.2rem', color: '#555',
            fontFamily: 'Inter, sans-serif', fontSize: '0.82rem', lineHeight: 1.5,
            background: 'rgba(45,122,31,0.07)', borderLeft: '3px solid #2d7a1f',
            padding: '0.6rem 0.8rem', borderRadius: '0 8px 8px 0',
          }}>
            Your chart reflects which SDGs you&apos;re most aligned with, based on your choices.
            Each color corresponds to the SDG legend above.
          </p>

          {/* CTA */}
          <button
            onClick={handleHeadToFeed}
            style={{
              width: '100%', background: '#2d7a1f', color: '#fff',
              border: 'none', borderRadius: '999px', padding: '0.85rem 1rem',
              fontSize: '1rem', fontWeight: 700, fontFamily: 'Inter, sans-serif',
              cursor: 'pointer', letterSpacing: '0.02em',
              transition: 'opacity 0.15s, transform 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'scale(1.01)'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1';    e.currentTarget.style.transform = 'scale(1)'; }}
          >
            Head to feed →
          </button>
        </div>
      </div>
    </div>
  );
}