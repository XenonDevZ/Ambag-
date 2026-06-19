'use client';

/**
 * ai_topic_tooltip.jsx
 * app/components/feed_page_components/ai_topic_tooltip.jsx
 *
 * Floating tooltip that displays AI-generated SDG topic suggestions.
 * Renders via ReactDOM.createPortal to avoid stacking-context bleed.
 *
 * USAGE:
 *   <AiTopicTooltip
 *     isOpen={bool}
 *     anchorRef={ref}          ← ref of the trigger button
 *     onClose={fn}
 *     onSelectTopic={fn}       ← called with { title, caption, sdg, sdgNumber }
 *   />
 *
 * TOPIC FETCH:
 *   Calls GET /api/suggest-topics on open (if not already loaded).
 *   Results are cached in module-level memory for the session duration
 *   to avoid redundant API calls while the modal is open/closed repeatedly.
 *
 * CATEGORY DISPLAY:
 *   • 1 "Trending Now" topic  — globe icon, amber accent
 *   • 4 "Interesting Topics"  — star icon, brand-primary accent
 *
 * SDG COLOUR MAP:
 *   Each SDG number maps to a distinct background pill colour so topics
 *   feel visually distinct and scannable at a glance.
 *
 * SCROLLBAR:
 *   Styled to match the left navbar aesthetic — thin track, muted thumb,
 *   brand-primary highlight on hover.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

// ── SDG colour map (number → { bg, border, color }) ──────────────────────────
const SDG_COLORS = {
  1:  { bg: 'rgba(229,36,59,0.10)',   border: 'rgba(229,36,59,0.30)',   color: '#b91c1c' },
  2:  { bg: 'rgba(221,166,58,0.12)',  border: 'rgba(221,166,58,0.35)',  color: '#92400e' },
  3:  { bg: 'rgba(76,159,56,0.12)',   border: 'rgba(76,159,56,0.32)',   color: '#15803d' },
  4:  { bg: 'rgba(197,25,45,0.10)',   border: 'rgba(197,25,45,0.30)',   color: '#9f1239' },
  5:  { bg: 'rgba(255,58,33,0.10)',   border: 'rgba(255,58,33,0.28)',   color: '#c2410c' },
  6:  { bg: 'rgba(38,189,226,0.12)',  border: 'rgba(38,189,226,0.32)',  color: '#0e7490' },
  7:  { bg: 'rgba(252,195,11,0.14)',  border: 'rgba(252,195,11,0.35)',  color: '#854d0e' },
  8:  { bg: 'rgba(162,25,66,0.10)',   border: 'rgba(162,25,66,0.28)',   color: '#9d174d' },
  9:  { bg: 'rgba(253,105,37,0.10)',  border: 'rgba(253,105,37,0.28)', color: '#c2410c' },
  10: { bg: 'rgba(221,19,103,0.10)',  border: 'rgba(221,19,103,0.28)', color: '#be185d' },
  11: { bg: 'rgba(253,157,36,0.12)',  border: 'rgba(253,157,36,0.30)', color: '#92400e' },
  12: { bg: 'rgba(191,139,46,0.12)',  border: 'rgba(191,139,46,0.30)', color: '#78350f' },
  13: { bg: 'rgba(63,126,68,0.12)',   border: 'rgba(63,126,68,0.30)',  color: '#166534' },
  14: { bg: 'rgba(0,121,188,0.12)',   border: 'rgba(0,121,188,0.30)',  color: '#1e40af' },
  15: { bg: 'rgba(86,192,43,0.12)',   border: 'rgba(86,192,43,0.30)',  color: '#15803d' },
  16: { bg: 'rgba(0,104,157,0.12)',   border: 'rgba(0,104,157,0.30)',  color: '#1e3a8a' },
  17: { bg: 'rgba(25,72,106,0.12)',   border: 'rgba(25,72,106,0.28)',  color: '#1e3a8a' },
};

function getSdgColor(n) {
  return SDG_COLORS[n] ?? { bg: 'rgba(77,184,154,0.12)', border: 'rgba(77,184,154,0.30)', color: 'var(--brand-primary)' };
}

// ── Module-level cache (persists across modal open/close within session) ──────
let _cachedTopics    = null;
let _cacheExpiresAt  = 0;
const CACHE_TTL_MS   = 6 * 60 * 60 * 1000; // 6 hours — matches backend rotation

// ── Portal wrapper ────────────────────────────────────────────────────────────
function BodyPortal({ children }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  return createPortal(children, document.body);
}

// ── SDG badge pill ────────────────────────────────────────────────────────────
function SdgBadge({ sdgNumber, sdgName }) {
  const c = getSdgColor(sdgNumber);
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
      background: c.bg, border: `1px solid ${c.border}`,
      borderRadius: '999px', padding: '0.1rem 0.55rem',
      fontFamily: 'var(--font-body)', fontSize: '0.63rem', fontWeight: 700,
      color: c.color, whiteSpace: 'nowrap', flexShrink: 0,
    }}>
      SDG {sdgNumber}
    </span>
  );
}

// ── Topic card ────────────────────────────────────────────────────────────────
function TopicCard({ topic, variant, onClick, index }) {
  const [hovered, setHovered] = useState(false);
  const isTrending = variant === 'trending';

  const accentColor  = isTrending ? '#d97706' : 'var(--brand-primary)';
  const accentBg     = isTrending ? 'rgba(217,119,6,0.08)' : 'rgba(77,184,154,0.08)';
  const accentBorder = isTrending ? 'rgba(217,119,6,0.25)' : 'rgba(77,184,154,0.20)';

  return (
    <button
      onClick={() => onClick(topic)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'flex-start', gap: '0.65rem',
        width: '100%', textAlign: 'left',
        background: hovered ? (isTrending ? 'rgba(217,119,6,0.06)' : 'rgba(77,184,154,0.06)') : 'transparent',
        border: `1.5px solid ${hovered ? (isTrending ? 'rgba(217,119,6,0.35)' : 'rgba(77,184,154,0.35)') : 'var(--card-border)'}`,
        borderRadius: 'var(--radius-md)',
        padding: '0.7rem 0.8rem',
        cursor: 'pointer',
        transition: 'background 0.14s, border-color 0.14s, transform 0.12s',
        transform: hovered ? 'translateX(2px)' : 'translateX(0)',
        animation: `aiTopicFadeIn 0.22s ${index * 0.055}s cubic-bezier(.34,1.4,.64,1) both`,
      }}
    >
      {/* Icon */}
      <div style={{
        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
        background: accentBg, border: `1.5px solid ${accentBorder}`,
        display: 'grid', placeItems: 'center', marginTop: '0.05rem',
      }}>
        {isTrending ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={accentColor} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={accentColor} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        )}
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
          <span style={{
            fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
            color: 'var(--text-primary)', lineHeight: 1.3,
          }}>
            {topic.title}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <SdgBadge sdgNumber={topic.sdgNumber} sdgName={topic.sdg} />
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: '0.63rem',
            color: 'var(--text-muted)', fontStyle: 'italic',
          }}>
            {topic.sdg}
          </span>
        </div>
      </div>

      {/* Arrow */}
      <div style={{ flexShrink: 0, opacity: hovered ? 1 : 0, transition: 'opacity 0.14s', marginTop: '0.35rem' }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6"/>
        </svg>
      </div>
    </button>
  );
}

// ── Skeleton loader ───────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div style={{
      border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)',
      padding: '0.7rem 0.8rem', display: 'flex', gap: '0.65rem', alignItems: 'flex-start',
    }}>
      <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--surface-alt)', flexShrink: 0, animation: 'aiTopicPulse 1.4s ease-in-out infinite' }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        <div style={{ height: 12, borderRadius: 6, background: 'var(--surface-alt)', width: '80%', animation: 'aiTopicPulse 1.4s ease-in-out infinite' }} />
        <div style={{ height: 10, borderRadius: 6, background: 'var(--surface-alt)', width: '40%', animation: 'aiTopicPulse 1.4s 0.2s ease-in-out infinite' }} />
      </div>
    </div>
  );
}

// ── Section header ────────────────────────────────────────────────────────────
function SectionHeader({ icon, label, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0 0.1rem' }}>
      <span style={{ color, display: 'flex', alignItems: 'center' }}>{icon}</span>
      <span style={{
        fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 800,
        textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)',
      }}>
        {label}
      </span>
      <div style={{ flex: 1, height: '1px', background: 'var(--card-border)', marginLeft: '0.2rem' }} />
    </div>
  );
}

// ── Main tooltip component ────────────────────────────────────────────────────
export default function AiTopicTooltip({ isOpen, anchorRef, onClose, onSelectTopic }) {
  const [topics,  setTopics]  = useState(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const tooltipRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  // Position calculation
  const recalcPos = useCallback(() => {
    if (!anchorRef?.current) return;
    const rect     = anchorRef.current.getBoundingClientRect();
    const TOOLTIP_W = 320;
    const MARGIN    = 8;

    let left = rect.right - TOOLTIP_W;
    if (left < MARGIN) left = MARGIN;
    if (left + TOOLTIP_W > window.innerWidth - MARGIN) left = window.innerWidth - TOOLTIP_W - MARGIN;

    setPos({
      top:  rect.bottom + 8 + window.scrollY,
      left: left,
    });
  }, [anchorRef]);

  useEffect(() => {
    if (!isOpen) return;
    recalcPos();
    window.addEventListener('resize', recalcPos);
    return () => window.removeEventListener('resize', recalcPos);
  }, [isOpen, recalcPos]);

  // Click-outside to close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => {
      if (
        tooltipRef.current && !tooltipRef.current.contains(e.target) &&
        anchorRef?.current && !anchorRef.current.contains(e.target)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen, onClose, anchorRef]);

  // Escape key to close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  // Fetch topics
  useEffect(() => {
    if (!isOpen) return;

    // Use cached topics if still fresh
    if (_cachedTopics && Date.now() < _cacheExpiresAt) {
      setTopics(_cachedTopics);
      return;
    }

    setLoading(true);
    setError(null);

    fetch('/api/suggest-topics')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        _cachedTopics   = data;
        _cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        setTopics(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('[AiTopicTooltip] fetch error:', err.message);
        setError('Could not load suggestions. Please try again.');
        setLoading(false);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <BodyPortal>
      <>
        {/* Tooltip panel */}
        <div
          ref={tooltipRef}
          role="dialog"
          aria-label="AI topic suggestions"
          style={{
            position: 'absolute',
            top:  pos.top,
            left: pos.left,
            width: 320,
            zIndex: 10002,
            background: 'var(--card-bg)',
            border: '2px solid var(--card-border)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: '0 16px 48px rgba(0,0,0,0.28)',
            overflow: 'hidden',
            animation: 'aiTopicSlideIn 0.2s cubic-bezier(.34,1.4,.64,1)',
          }}
        >
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0.75rem 0.9rem 0.6rem',
            borderBottom: '1.5px solid var(--card-border)',
            background: 'var(--surface-alt)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <div style={{
                width: 22, height: 22, borderRadius: '50%',
                background: 'rgba(77,184,154,0.18)', border: '1.5px solid rgba(77,184,154,0.35)',
                display: 'grid', placeItems: 'center',
              }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a10 10 0 1 0 10 10"/>
                  <path d="m16 8 1.5 1.5"/>
                  <path d="M22 2 12 12"/>
                </svg>
              </div>
              <span style={{
                fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.8rem',
                color: 'var(--text-primary)',
              }}>
                AI Topic Ideas
              </span>
            </div>
            <button
              onClick={onClose}
              aria-label="Close suggestions"
              style={{
                background: 'transparent', border: 'none',
                width: 22, height: 22, borderRadius: '50%',
                display: 'grid', placeItems: 'center',
                cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.8rem',
              }}
            >
              ✕
            </button>
          </div>

          {/* Body — scrollable region with navbar-style scrollbar */}
          <div
            className="ai-topic-scroll"
            style={{
              padding: '0.75rem 0.8rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              maxHeight: 420,
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            {loading && (
              <>
                <SectionHeader
                  icon={<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>}
                  label="Trending Now"
                  color="#d97706"
                />
                <SkeletonCard />
                <SectionHeader
                  icon={<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>}
                  label="Interesting Topics"
                  color="var(--brand-primary)"
                />
                {[0,1,2,3].map(i => <SkeletonCard key={i} />)}
              </>
            )}

            {error && !loading && (
              <div style={{
                padding: '0.75rem', borderRadius: 'var(--radius-md)',
                background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
                fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#ef4444',
                textAlign: 'center',
              }}>
                ⚠ {error}
                <button
                  onClick={() => {
                    _cachedTopics   = null;
                    _cacheExpiresAt = 0;
                    setTopics(null);
                    setError(null);
                    setLoading(true);
                    fetch('/api/suggest-topics')
                      .then(r => r.json())
                      .then(data => { _cachedTopics = data; _cacheExpiresAt = Date.now() + CACHE_TTL_MS; setTopics(data); setLoading(false); })
                      .catch(() => { setError('Still unavailable. Please try again later.'); setLoading(false); });
                  }}
                  style={{ display: 'block', margin: '0.4rem auto 0', background: 'transparent', border: 'none', color: '#ef4444', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.72rem', fontFamily: 'var(--font-body)' }}
                >
                  Retry
                </button>
              </div>
            )}

            {topics && !loading && (
              <>
                <SectionHeader
                  icon={<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>}
                  label="Trending Now"
                  color="#d97706"
                />
                <TopicCard topic={topics.trending} variant="trending" onClick={onSelectTopic} index={0} />

                <SectionHeader
                  icon={<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>}
                  label="Interesting Topics"
                  color="var(--brand-primary)"
                />
                {topics.interesting.map((topic, i) => (
                  <TopicCard key={i} topic={topic} variant="interesting" onClick={onSelectTopic} index={i + 1} />
                ))}
              </>
            )}
          </div>

          {/* Footer hint */}
          {topics && !loading && (
            <div style={{
              padding: '0.45rem 0.9rem',
              borderTop: '1px solid var(--card-border)',
              background: 'var(--surface-alt)',
              fontFamily: 'var(--font-body)', fontSize: '0.61rem',
              color: 'var(--text-muted)', textAlign: 'center',
            }}>
              Click any topic to auto-fill your post ✦ Topics refresh every 6 hours
            </div>
          )}
        </div>

        <style>{`
          @keyframes aiTopicSlideIn {
            from { opacity: 0; transform: scale(0.94) translateY(-6px); }
            to   { opacity: 1; transform: scale(1)    translateY(0);    }
          }
          @keyframes aiTopicFadeIn {
            from { opacity: 0; transform: translateX(-4px); }
            to   { opacity: 1; transform: translateX(0);    }
          }
          @keyframes aiTopicPulse {
            0%, 100% { opacity: 0.5; }
            50%       { opacity: 1;   }
          }

          /* ── Navbar-style scrollbar ───────────────────────────────────────
             Mirrors the sidebar's overflowY: auto appearance.
             - Track: transparent so it blends into the card background.
             - Thumb: muted white/alpha, same family as sidebar-divider colour.
             - Thumb hover: brand-primary glow, matching sidebar active state.
             - Firefox: scrollbar-color with thin width.
          ── */
          .ai-topic-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(255,255,255,0.18) transparent;
          }
          .ai-topic-scroll::-webkit-scrollbar {
            width: 4px;
          }
          .ai-topic-scroll::-webkit-scrollbar-track {
            background: transparent;
            border-radius: 999px;
          }
          .ai-topic-scroll::-webkit-scrollbar-thumb {
            background: rgba(255,255,255,0.18);
            border-radius: 999px;
            border: none;
            transition: background 0.2s;
          }
          .ai-topic-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(77,184,154,0.55);
          }
          .ai-topic-scroll::-webkit-scrollbar-thumb:active {
            background: rgba(77,184,154,0.80);
          }
          /* Only show scrollbar while actively scrolling (non-hover idle state) */
          .ai-topic-scroll:not(:hover)::-webkit-scrollbar-thumb {
            background: rgba(255,255,255,0.08);
          }
        `}</style>
      </>
    </BodyPortal>
  );
}