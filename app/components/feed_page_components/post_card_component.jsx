'use client';

/**
 * post_card_component.jsx
 * Path: app/components/feed_page_components/post_card_component.jsx
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal }   from 'react-dom';
import Image              from 'next/image';
import UserAvatar         from '@/app/components/shared/user_avatar';
import CommentSection     from '@/app/components/feed_page_components/comment_component';
import ShareDropdown      from '@/app/components/feed_page_components/share_dropdown_component';
import DeleteConfirmationModal from '@/app/components/shared/confirmation_modal';
import { db }             from '@/app/lib/firebase';
import {
  doc, updateDoc, arrayUnion, arrayRemove,
  onSnapshot, increment,
} from 'firebase/firestore';
import { awardPoints, deductPostCreationPoints } from '@/app/lib/firebase_points';
import { logActivity }       from '@/app/lib/firebase_activity';
import { getCurrentSubRank } from '@/app/utils/pointing_system';

// ── Reaction config ──────────────────────────────────────────────────────────
const REACTIONS = [
  { id: 'heart', img: '/assets/reactions/support.png',     label: 'Support'     },
  { id: 'fire',  img: '/assets/reactions/inspired.png',    label: 'Inspired'    },
  { id: 'clap',  img: '/assets/reactions/celebration.png', label: 'Celebration' },
  { id: 'bulb',  img: '/assets/reactions/insightful.png',  label: 'Insightful'  },
  { id: 'leaf',  img: '/assets/reactions/growth.png',      label: 'Growth'      },
];

// ── SVG Icons ────────────────────────────────────────────────────────────────
function RocketIcon({ size = 13, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/>
      <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>
      <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/>
      <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>
    </svg>
  );
}

function ShareIcon({ size = 13, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5"  r="3"/>
      <circle cx="6"  cy="12" r="3"/>
      <circle cx="18" cy="19" r="3"/>
      <line x1="8.59"  y1="13.51" x2="15.42" y2="17.49"/>
      <line x1="15.41" y1="6.51"  x2="8.59"  y2="10.49"/>
    </svg>
  );
}

function CommentIcon({ size = 13, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
  );
}

function SmileIcon({ size = 13, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <path d="M8 13s1.5 2 4 2 4-2 4-2"/>
      <line x1="9"  y1="9"  x2="9.01"  y2="9"/>
      <line x1="15" y1="9"  x2="15.01" y2="9"/>
    </svg>
  );
}

// ── Mobile detection ─────────────────────────────────────────────────────────
function useIsMobile(breakpoint = 480) {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    setIsMobile(mq.matches);
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [breakpoint]);
  return isMobile;
}

// ── Relative time ────────────────────────────────────────────────────────────
function useRelativeTime(date) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    function compute() {
      const diff   = Math.max(0, Date.now() - new Date(date).getTime());
      const secs   = Math.floor(diff / 1000);
      const mins   = Math.floor(secs  / 60);
      const hours  = Math.floor(mins  / 60);
      const days   = Math.floor(hours / 24);
      const weeks  = Math.floor(days  / 7);
      const months = Math.floor(days  / 30);
      const years  = Math.floor(days  / 365);
      if (secs  <  5) return 'Just now';
      if (secs  < 60) return `${secs}s ago`;
      if (mins  < 60) return `${mins}m ago`;
      if (hours < 24) return `${hours}h ago`;
      if (days  <  7) return `${days}d ago`;
      if (weeks <  5) return `${weeks}w ago`;
      if (months< 12) return `${months}mo ago`;
      return `${years}y ago`;
    }
    setLabel(compute());
    const diff     = Math.max(0, Date.now() - new Date(date).getTime());
    const interval = diff < 60_000 ? 1_000 : 60_000;
    const id = setInterval(() => setLabel(compute()), interval);
    return () => clearInterval(id);
  }, [date]);
  return label;
}

// ── Scroll-autoplay video ─────────────────────────────────────────────────────
function AutoplayVideo({ src, style, onClick }) {
  const videoRef    = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          el.play().then(() => setPlaying(true)).catch(() => {});
        } else {
          el.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <video
        ref={videoRef}
        src={src}
        muted
        loop
        playsInline
        preload="metadata"
        onClick={onClick}
        style={{ ...style, cursor: 'pointer' }}
      />
      {!playing && (
        <div
          onClick={onClick}
          style={{
            position: 'absolute', inset: 0,
            display: 'grid', placeItems: 'center',
            background: 'rgba(0,0,0,0.28)',
            cursor: 'pointer',
            pointerEvents: 'none',
          }}
        >
          <div style={{
            width: 44, height: 44, borderRadius: '50%',
            background: 'rgba(0,0,0,0.55)',
            border: '2px solid rgba(255,255,255,0.7)',
            display: 'grid', placeItems: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Pill Button ──────────────────────────────────────────────────────────────
function PillButton({ onClick, active = false, disabled = false, title, iconOnly = false, boosted = false, children }) {
  const [hovered, setHovered] = useState(false);
  const highlighted = active || hovered;

  const bgColor      = boosted ? 'var(--brand-primary)' : highlighted ? 'var(--surface-alt)' : 'transparent';
  const borderColor  = highlighted ? 'var(--brand-primary)' : 'var(--card-border)';
  const textColor    = boosted ? '#fff' : 'var(--brand-primary)';

  return (
    <button
      onClick={onClick} disabled={disabled} title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: iconOnly ? 0 : '0.45rem',
        border: `1.5px solid ${borderColor}`,
        borderRadius: '999px',
        padding: iconOnly ? '0.42rem 0.6rem' : '0.42rem 0.85rem 0.42rem 0.52rem',
        background: bgColor,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
        color: textColor,
        transition: 'border-color 0.15s, background 0.2s, transform 0.15s, color 0.2s',
        transform: hovered && !disabled ? 'scale(1.02)' : 'scale(1)',
        opacity: disabled ? 0.45 : 1,
        flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}

// ── Icon Circle ──────────────────────────────────────────────────────────────
function IconCircle({ children, boosted = false }) {
  return (
    <div style={{
      width: 26, height: 26, borderRadius: '50%',
      background: boosted ? 'rgba(255,255,255,0.2)' : 'var(--surface-alt)',
      display: 'grid', placeItems: 'center', flexShrink: 0,
    }}>
      {children}
    </div>
  );
}

// ── Media Lightbox ───────────────────────────────────────────────────────────
function MediaLightbox({ items, startIndex, onClose }) {
  const [current, setCurrent] = useState(startIndex);
  const [closing, setClosing] = useState(false);
  const [zoomed,  setZoomed]  = useState(false);
  const [imgScale,setImgScale]= useState(1);
  const totalRef = useRef(items.length);

  const close = useCallback(() => { setClosing(true); setTimeout(onClose, 220); }, [onClose]);
  const prev  = useCallback(() => { setZoomed(false); setImgScale(1); setCurrent(c => (c - 1 + totalRef.current) % totalRef.current); }, []);
  const next  = useCallback(() => { setZoomed(false); setImgScale(1); setCurrent(c => (c + 1) % totalRef.current); }, []);

  useEffect(() => {
    const h = (e) => { if(e.key==='Escape') close(); if(e.key==='ArrowLeft') prev(); if(e.key==='ArrowRight') next(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [close, prev, next]);

  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);

  const item    = items[current];
  const isVideo = (item.mimeType ?? '').startsWith('video/') || item.resourceType === 'video';

  return createPortal(
    <div onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      style={{ position:'fixed', inset:0, zIndex:99999, background:'rgba(0,0,0,0.92)', backdropFilter:'blur(8px)', display:'flex', alignItems:'center', justifyContent:'center', animation: closing ? 'lbFadeOut 0.22s ease forwards' : 'lbFadeIn 0.22s ease forwards' }}>

      <div style={{ position:'absolute', top:0, left:0, right:0, display:'flex', alignItems:'center', justifyContent:'space-between', padding:'1rem 1.25rem', background:'linear-gradient(to bottom,rgba(0,0,0,0.7),transparent)', zIndex:2 }}>
        {items.length > 1 && <span style={{ fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:700, color:'rgba(255,255,255,0.7)', background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:'999px', padding:'0.25rem 0.7rem' }}>{current + 1} / {items.length}</span>}
        <div style={{ flex:1 }}/>
        {!isVideo && <span style={{ fontFamily:'var(--font-body)', fontSize:'0.7rem', fontWeight:600, color:'rgba(255,255,255,0.45)', marginRight:'0.75rem' }}>{zoomed ? 'Click to zoom out' : 'Click image to zoom'}</span>}
        <button onClick={close} aria-label="Close"
          style={{ width:36, height:36, borderRadius:'50%', background:'rgba(255,255,255,0.12)', border:'1.5px solid rgba(255,255,255,0.2)', display:'grid', placeItems:'center', cursor:'pointer', color:'#fff' }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      {items.length > 1 && <button onClick={prev} aria-label="Previous"
        style={{ position:'absolute', left:'1rem', top:'50%', transform:'translateY(-50%)', width:44, height:44, borderRadius:'50%', background:'rgba(255,255,255,0.1)', border:'1.5px solid rgba(255,255,255,0.18)', display:'grid', placeItems:'center', cursor:'pointer', color:'#fff', zIndex:2 }}
        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.22)'}
        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>}

      <div onClick={isVideo ? undefined : () => { setZoomed(z => !z); setImgScale(s => s === 1 ? 2 : 1); }}
        style={{ maxWidth:zoomed?'100vw':'90vw', maxHeight:'88vh', display:'flex', alignItems:'center', justifyContent:'center', cursor:isVideo?'default':(zoomed?'zoom-out':'zoom-in'), overflow:zoomed?'auto':'hidden', borderRadius:zoomed?0:12 }}>
        {isVideo
          ? <video src={item.url} controls autoPlay style={{ maxWidth:'90vw', maxHeight:'85vh', borderRadius:12, display:'block', boxShadow:'0 24px 80px rgba(0,0,0,0.6)' }}/>
          : <img src={item.url} alt="Full view" draggable={false} style={{ maxWidth:zoomed?'none':'90vw', maxHeight:zoomed?'none':'85vh', width:zoomed?`${imgScale*100}%`:'auto', objectFit:'contain', display:'block', borderRadius:zoomed?0:12, boxShadow:zoomed?'none':'0 24px 80px rgba(0,0,0,0.6)', userSelect:'none' }}/>
        }
      </div>

      {items.length > 1 && <button onClick={next} aria-label="Next"
        style={{ position:'absolute', right:'1rem', top:'50%', transform:'translateY(-50%)', width:44, height:44, borderRadius:'50%', background:'rgba(255,255,255,0.1)', border:'1.5px solid rgba(255,255,255,0.18)', display:'grid', placeItems:'center', cursor:'pointer', color:'#fff', zIndex:2 }}
        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.22)'}
        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>}

      {items.length > 1 && (
        <div style={{ position:'absolute', bottom:'1.25rem', left:'50%', transform:'translateX(-50%)', display:'flex', gap:'0.4rem', alignItems:'center', background:'rgba(0,0,0,0.5)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:'999px', padding:'0.4rem 0.6rem', zIndex:2 }}>
          {items.map((it, i) => {
            const isVid  = (it.mimeType ?? '').startsWith('video/') || it.resourceType === 'video';
            const active = i === current;
            return (
              <button key={i} onClick={() => { setZoomed(false); setImgScale(1); setCurrent(i); }}
                style={{ width:active?36:28, height:active?36:28, borderRadius:'6px', overflow:'hidden', border:`2px solid ${active?'var(--brand-primary,#4db89a)':'rgba(255,255,255,0.25)'}`, padding:0, cursor:'pointer', background:'#000', flexShrink:0, transition:'width 0.15s,height 0.15s,border-color 0.15s' }}>
                {isVid
                  ? <div style={{ width:'100%', height:'100%', display:'grid', placeItems:'center', background:'rgba(255,255,255,0.08)', fontSize:'0.65rem' }}>▶</div>
                  : <img src={it.url} alt={`thumb-${i}`} style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }}/>
                }
              </button>
            );
          })}
        </div>
      )}
      <style>{`
        @keyframes lbFadeIn  { from { opacity:0 } to { opacity:1 } }
        @keyframes lbFadeOut { from { opacity:1 } to { opacity:0 } }
      `}</style>
    </div>,
    document.body
  );
}

// ── Reaction Picker Inline ───────────────────────────────────────────────────
function ReactionPickerInline({ closing, localReacts, meUid, onReact, onMouseEnter, onMouseLeave }) {
  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position:        'absolute',
        bottom:          'calc(100% + 10px)',
        left:            0,
        display:         'flex',
        gap:             '3px',
        alignItems:      'center',
        padding:         '6px 9px',
        background:      'var(--card-bg, #fff)',
        border:          '1.5px solid var(--card-border, #e5e7eb)',
        borderRadius:    '999px',
        boxShadow:       '0 8px 32px rgba(0,0,0,0.18)',
        whiteSpace:      'nowrap',
        zIndex:          50,
        transformOrigin: 'bottom left',
        animation:       closing
          ? 'rxCollapse 0.18s cubic-bezier(0.4,0,1,1) forwards'
          : 'rxExpand   0.28s cubic-bezier(0.34,1.45,0.64,1) forwards',
      }}
    >
      {REACTIONS.map(r => {
        const isActive = (localReacts[r.id] ?? []).includes(meUid);
        return (
          <button
            key={r.id}
            title={r.label}
            onClick={() => onReact(r.id)}
            style={{
              padding:      0,
              background:   isActive ? 'var(--surface-alt)' : 'transparent',
              border:       `1.5px solid ${isActive ? 'var(--brand-primary)' : 'transparent'}`,
              borderRadius: '50%',
              width:        60,
              height:       60,
              display:      'grid',
              placeItems:   'center',
              cursor:       'pointer',
              flexShrink:   0,
              transform:    isActive ? 'scale(1.18)' : 'scale(1)',
              transition:   'transform 0.12s, background 0.1s, border-color 0.1s',
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.35)'; }}
            onMouseLeave={e => { e.currentTarget.style.transform = isActive ? 'scale(1.18)' : 'scale(1)'; }}
          >
            <img
              src={r.img}
              alt={r.label}
              width={42}
              height={42}
              style={{ objectFit: 'contain', display: 'block', pointerEvents: 'none' }}
            />
          </button>
        );
      })}
    </div>
  );
}

// ── Reaction Picker ──────────────────────────────────────────────────────────
function ReactionPicker({
  postId, currentUser, reactions, reactorUsers,
  postAuthorUid, postAuthorName, postText,
  onReacted, onReactorUsersChanged, iconOnly,
}) {
  const [open,        setOpen]        = useState(false);
  const [closing,     setClosing]     = useState(false);
  const [localReacts, setLocalReacts] = useState(reactions);

  const wrapperRef = useRef(null);
  const closeTimer = useRef(null);
  const openTimer  = useRef(null);
  const overBtn    = useRef(false);
  const overPicker = useRef(false);

  useEffect(() => { setLocalReacts(reactions); }, [reactions]);
  useEffect(() => () => { clearTimeout(closeTimer.current); clearTimeout(openTimer.current); }, []);

  const meUid            = currentUser?.uid ?? currentUser?.email ?? null;
  const myReactionId     = meUid ? REACTIONS.find(r => (localReacts[r.id] ?? []).includes(meUid))?.id ?? null : null;
  const dominantReaction = myReactionId ? REACTIONS.find(r => r.id === myReactionId) : null;

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      if (!overBtn.current && !overPicker.current) {
        setClosing(true);
        closeTimer.current = setTimeout(() => { setOpen(false); setClosing(false); }, 180);
      }
    }, 80);
  }

  const handleWrapperEnter = () => {
    overBtn.current = true;
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    if (open && !closing) return;
    setClosing(false);
    openTimer.current = setTimeout(() => setOpen(true), 80);
  };

  const handleWrapperLeave = () => { overBtn.current = false; scheduleClose(); };
  const handlePickerEnter  = () => { overPicker.current = true;  clearTimeout(closeTimer.current); setClosing(false); };
  const handlePickerLeave  = () => { overPicker.current = false; scheduleClose(); };

  const handleReact = async (reactionId) => {
    if (!meUid || !postId) return;
    overBtn.current = false; overPicker.current = false;
    setClosing(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => { setOpen(false); setClosing(false); }, 180);

    const prevReacts = { ...localReacts };
    const next       = { ...localReacts };
    let   isAdding   = false;

    REACTIONS.forEach(r => {
      const arr = [...(next[r.id] ?? [])];
      if (r.id === reactionId) {
        const alreadyIn = arr.includes(meUid);
        isAdding        = !alreadyIn;
        next[r.id]      = alreadyIn ? arr.filter(u => u !== meUid) : [...arr, meUid];
      } else {
        next[r.id] = arr.filter(u => u !== meUid);
      }
    });

    setLocalReacts(next);
    onReacted?.(next);

    const userSnapshot = {
      uid:        meUid,
      firstName:  currentUser?.firstName ?? '',
      lastName:   currentUser?.lastName  ?? '',
      photoURL:   currentUser?.photoURL  ?? null,
      reactionId,
    };
    const prevReactorUsers = reactorUsers ?? [];
    const nextReactorUsers = isAdding
      ? [...prevReactorUsers.filter(u => u.uid !== meUid), userSnapshot]
      : prevReactorUsers.filter(u => u.uid !== meUid);
    onReactorUsersChanged?.(nextReactorUsers);

    if (isAdding && currentUser?.uid && currentUser.uid !== postAuthorUid) {
      awardPoints(currentUser.uid, 'LIKE').catch(console.error);
      logActivity({
        actorUid:   currentUser.uid,
        actorName:  `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim(),
        actorPhoto: currentUser.photoURL ?? null,
        postAuthorUid, type: 'react', reactionId, postId, postAuthorName, postText,
      });
    }

    try {
      const updates = {};
      REACTIONS.forEach(r => {
        const wasIn = (prevReacts[r.id] ?? []).includes(meUid);
        if (r.id === reactionId)
          updates[`reactions.${r.id}`] = wasIn ? arrayRemove(meUid) : arrayUnion(meUid);
        else if (wasIn)
          updates[`reactions.${r.id}`] = arrayRemove(meUid);
      });
      updates['reactorUsers'] = nextReactorUsers;
      await updateDoc(doc(db, 'posts', postId), updates);
    } catch (err) {
      console.error('[ReactionPicker] failed:', err.message);
      setLocalReacts(prevReacts);
      onReacted?.(prevReacts);
      onReactorUsersChanged?.(prevReactorUsers);
    }
  };

  const handleClick = () => {
    if (myReactionId) {
      handleReact(myReactionId);
    } else {
      if (open) {
        overBtn.current = false; overPicker.current = false; scheduleClose();
      } else {
        clearTimeout(openTimer.current);
        setClosing(false);
        setOpen(true);
      }
    }
  };

  return (
    <div
      ref={wrapperRef}
      onMouseEnter={handleWrapperEnter}
      onMouseLeave={handleWrapperLeave}
      style={{ position: 'relative', display: 'inline-flex' }}
    >
      <PillButton onClick={handleClick} active={!!myReactionId || open} iconOnly={iconOnly} title="React to this post">
        <IconCircle>
          {dominantReaction
            ? <img src={dominantReaction.img} alt={dominantReaction.label} width={16} height={16} style={{ objectFit: 'contain', display: 'block' }} />
            : <SmileIcon />
          }
        </IconCircle>
        {!iconOnly && <span>{dominantReaction ? dominantReaction.label : 'React'}</span>}
      </PillButton>

      {open && (
        <ReactionPickerInline
          closing={closing}
          localReacts={localReacts}
          meUid={meUid}
          onReact={handleReact}
          onMouseEnter={handlePickerEnter}
          onMouseLeave={handlePickerLeave}
        />
      )}
    </div>
  );
}

// ── Reaction Summary Tooltip (Portal) ────────────────────────────────────────
// Rendered into document.body via createPortal so it is never clipped by any
// ancestor's overflow or stacking context. Positioned dynamically from the
// anchor element's bounding rect. Always sits at zIndex 99998.
//
// Shows up to 6 reactors directly; 7+ enables an internal scrollable list.
function ReactionSummaryTooltip({ anchorRef, reactorUsers, meUid, onMouseEnter, onMouseLeave }) {
  const [coords, setCoords] = useState(null);

  // Recompute position whenever the anchor moves (scroll / resize).
  useEffect(() => {
    function place() {
      if (!anchorRef.current) return;
      const r = anchorRef.current.getBoundingClientRect();
      setCoords({
        // Align left edge of tooltip with left edge of anchor, in page coords.
        left: r.left + window.scrollX,
        // Place tooltip ABOVE the anchor with an 8 px gap.
        top:  r.top  + window.scrollY - 8,
      });
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchorRef]);

  if (!coords || !reactorUsers?.length) return null;

  // Hard cap: show 6 rows; 7+ become scrollable inside the same box.
  const MAX_VISIBLE  = 6;
  const needsScroll  = reactorUsers.length > MAX_VISIBLE;
  // Row height ≈ 26px avatar + 0.3rem gap ≈ 34px; show ~6 rows max = ~204px.
  const listMaxHeight = needsScroll ? '204px' : 'none';

  return createPortal(
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position:     'absolute',
        left:         coords.left,
        top:          coords.top,
        // Shift up by 100% of own height so the bottom edge sits at `top`.
        transform:    'translateY(-100%)',
        zIndex:       99998,
        background:   'var(--card-bg, #fff)',
        border:       '1.5px solid var(--card-border, #e5e7eb)',
        borderRadius: '14px',
        boxShadow:    '0 10px 40px rgba(0,0,0,0.22)',
        padding:      '0.7rem 0.9rem',
        minWidth:     220,
        maxWidth:     270,
        animation:    'rxSummaryIn 0.16s ease-out forwards',
        // Prevent the tooltip itself from being clipped.
        overflow:     'visible',
      }}
    >
      {/* Invisible hover-bridge: covers the gap between anchor and tooltip
          so moving the mouse from trigger → tooltip doesn't trigger mouseleave. */}
      <div style={{
        position:       'absolute',
        bottom:         -10,
        left:           0,
        right:          0,
        height:         10,
        background:     'transparent',
        pointerEvents:  'auto',
      }} />

      <div style={{
        fontFamily:    'var(--font-body)',
        fontSize:      '0.67rem',
        fontWeight:    700,
        color:         'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        marginBottom:  '0.45rem',
      }}>
        Reactions
      </div>

      {/* Scrollable list — max 6 rows visible; 7+ rows scroll. */}
      <div style={{
        maxHeight:      listMaxHeight,
        overflowY:      needsScroll ? 'auto' : 'visible',
        overflowX:      'hidden',
        display:        'flex',
        flexDirection:  'column',
        gap:            '0.3rem',
        scrollbarWidth: 'thin',
        scrollbarColor: 'var(--card-border) transparent',
      }}>
        {reactorUsers.map((reactor, i) => {
          const isMe        = reactor.uid === meUid;
          const fullName    = `${reactor.firstName ?? ''} ${reactor.lastName ?? ''}`.trim();
          const initials    = `${reactor.firstName?.[0] ?? ''}${reactor.lastName?.[0] ?? ''}`.toUpperCase() || '?';
          const displayName = isMe ? 'You' : (fullName || 'Someone');
          const rxDef       = REACTIONS.find(r => r.id === reactor.reactionId);

          return (
            <div
              key={`${reactor.uid ?? 'unknown'}-${i}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}
            >
              <div style={{
                width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                border: `1.5px solid ${isMe ? 'var(--brand-primary)' : 'var(--card-border)'}`,
                background: 'rgba(77,184,154,0.12)', overflow: 'hidden',
                display: 'grid', placeItems: 'center',
              }}>
                {reactor.photoURL
                  ? <img src={reactor.photoURL} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}/>
                  : <span style={{ fontSize: '0.55rem', fontWeight: 700, color: 'var(--brand-primary)', lineHeight: 1 }}>{initials}</span>
                }
              </div>

              <span style={{
                flex:          1,
                fontFamily:    'var(--font-body)',
                fontSize:      '0.78rem',
                fontWeight:    isMe ? 700 : 500,
                color:         isMe ? 'var(--brand-primary)' : 'var(--text-primary)',
                whiteSpace:    'nowrap',
                overflow:      'hidden',
                textOverflow:  'ellipsis',
              }}>
                {displayName}
              </span>

              {rxDef && (
                <img src={rxDef.img} alt={rxDef.label} width={16} height={16}
                  style={{ objectFit: 'contain', flexShrink: 0 }}/>
              )}
            </div>
          );
        })}
      </div>

      {/* Scroll hint shown only when the list overflows */}
      {needsScroll && (
        <div style={{
          fontFamily:  'var(--font-body)',
          fontSize:    '0.7rem',
          color:       'var(--text-muted)',
          marginTop:   '0.4rem',
          paddingTop:  '0.35rem',
          borderTop:   '1px solid var(--card-border)',
        }}>
          Scroll to see all {reactorUsers.length} reactions
        </div>
      )}
    </div>,
    document.body
  );
}

// ── Reaction Summary ─────────────────────────────────────────────────────────
function ReactionSummary({ reactions, reactorUsers, meUid }) {
  const [showTip,   setShowTip]   = useState(false);
  const anchorRef   = useRef(null);
  const overTrigger = useRef(false);
  const overTooltip = useRef(false);
  const hideTimer   = useRef(null);

  function scheduleHide() {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!overTrigger.current && !overTooltip.current) setShowTip(false);
    }, 100);
  }

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const totals = REACTIONS
    .map(r => ({ ...r, count: (reactions[r.id] ?? []).length }))
    .filter(r => r.count > 0)
    .sort((a, b) => b.count - a.count);

  if (totals.length === 0) return null;

  const total = totals.reduce((acc, r) => acc + r.count, 0);

  return (
    <>
      <div
        ref={anchorRef}
        onMouseEnter={() => {
          overTrigger.current = true;
          clearTimeout(hideTimer.current);
          hideTimer.current = setTimeout(() => setShowTip(true), 120);
        }}
        onMouseLeave={() => {
          overTrigger.current = false;
          scheduleHide();
        }}
        style={{
          display:    'inline-flex',
          alignItems: 'center',
          gap:        '0.35rem',
          padding:    '0.75rem 1rem 0.5rem',
          cursor:     'default',
          // No `position: relative` needed — tooltip is a portal now.
        }}
      >
        <div style={{ display: 'flex' }}>
          {totals.slice(0, 3).map((r, i) => (
            <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', marginLeft: i > 0 ? '-4px' : 0, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.15))' }}>
              <img src={r.img} alt={r.label} width={18} height={18} style={{ objectFit: 'contain', display: 'block' }} />
            </span>
          ))}
        </div>

        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
          {total} {total === 1 ? 'reaction' : 'reactions'}
        </span>
      </div>

      {/* Portal tooltip — rendered outside the card DOM tree */}
      {showTip && reactorUsers?.length > 0 && (
        <ReactionSummaryTooltip
          anchorRef={anchorRef}
          reactorUsers={reactorUsers}
          meUid={meUid}
          onMouseEnter={() => {
            overTooltip.current = true;
            clearTimeout(hideTimer.current);
          }}
          onMouseLeave={() => {
            overTooltip.current = false;
            scheduleHide();
          }}
        />
      )}
    </>
  );
}

// ── Boost Tooltip Portal ─────────────────────────────────────────────────────
function BoostTooltip({ anchorRef, boostedByUsers, meUid }) {
  const [coords, setCoords] = useState(null);
  useEffect(() => {
    function place() {
      if (!anchorRef.current) return;
      const r = anchorRef.current.getBoundingClientRect();
      setCoords({ left: r.left + r.width / 2 + window.scrollX, top: r.top + window.scrollY - 10 });
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [anchorRef]);

  if (!coords || boostedByUsers.length === 0) return null;
  const shown    = boostedByUsers.slice(0, 5);
  const overflow = boostedByUsers.length - 5;

  return createPortal(
    <div style={{
      position: 'absolute', left: coords.left, top: coords.top,
      transform: 'translateX(-50%) translateY(-100%)',
      background: 'var(--card-bg, #fff)', border: '1.5px solid var(--card-border, #e5e7eb)',
      borderRadius: '12px', boxShadow: '0 8px 28px rgba(0,0,0,0.15)',
      padding: '0.6rem 0.85rem', zIndex: 99999, minWidth: 160, maxWidth: 240,
      pointerEvents: 'none', animation: 'boostTipIn 0.18s cubic-bezier(0.34,1.45,0.64,1) forwards',
    }}>
      <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.67rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
        <RocketIcon size={11} color="var(--text-muted)"/> Boosted by
      </div>
      {shown.map((u, i) => {
        const isMe        = u.uid === meUid;
        const fullName    = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
        const initials    = `${u.firstName?.[0] ?? ''}${u.lastName?.[0] ?? ''}`.toUpperCase() || '?';
        const displayName = isMe ? 'You' : (fullName || u.uid?.slice(0, 12) || '?');
        return (
          <div key={`${u.uid ?? 'unknown'}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: i < shown.length - 1 ? '0.3rem' : 0 }}>
            <div style={{ width: 24, height: 24, borderRadius: '50%', flexShrink: 0, border: `1.5px solid ${isMe ? 'var(--brand-primary)' : 'var(--card-border)'}`, background: 'rgba(77,184,154,0.12)', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
              {u.photoURL
                ? <img src={u.photoURL} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                : <span style={{ fontSize: '0.58rem', fontWeight: 700, color: 'var(--brand-primary)', lineHeight: 1 }}>{initials}</span>
              }
            </div>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: isMe ? 700 : 500, color: isMe ? 'var(--brand-primary)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 160 }}>
              {displayName}
            </span>
          </div>
        );
      })}
      {overflow > 0 && <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>+{overflow} more</div>}
    </div>,
    document.body
  );
}

// ── Boost Button ─────────────────────────────────────────────────────────────
function BoostButton({
  postId, currentUser, boostCount, boostedBy, boostedByUsers,
  postAuthorUid, postAuthorName, postText, iconOnly,
}) {
  const meUid = currentUser?.uid ?? null;
  const [isBoosted,      setIsBoosted]      = useState(meUid ? boostedBy.includes(meUid) : false);
  const [localCount,     setLocalCount]     = useState(boostCount);
  const [localBoostedBy, setLocalBoostedBy] = useState(boostedBy);
  const [localUsers,     setLocalUsers]     = useState(boostedByUsers ?? []);
  const [launching,      setLaunching]      = useState(false);
  const [showTip,        setShowTip]        = useState(false);
  const btnRef   = useRef(null);
  const tipTimer = useRef(null);

  useEffect(() => {
    setIsBoosted(meUid ? boostedBy.includes(meUid) : false);
    setLocalCount(boostCount);
    setLocalBoostedBy(boostedBy);
    setLocalUsers(boostedByUsers ?? []);
  }, [boostCount, boostedBy, boostedByUsers, meUid]);

  useEffect(() => () => clearTimeout(tipTimer.current), []);

  const handleBoost = async () => {
    if (!meUid || !postId) return;
    const next = !isBoosted;
    if (next) { setLaunching(true); setTimeout(() => setLaunching(false), 600); }
    const userSnapshot = { uid: meUid, firstName: currentUser?.firstName ?? '', lastName: currentUser?.lastName ?? '', photoURL: currentUser?.photoURL ?? null };
    setIsBoosted(next);
    setLocalCount(prev => next ? prev + 1 : Math.max(0, prev - 1));
    setLocalBoostedBy(prev => next ? [...prev, meUid] : prev.filter(u => u !== meUid));
    setLocalUsers(prev => next ? [...prev.filter(u => u.uid !== meUid), userSnapshot] : prev.filter(u => u.uid !== meUid));
    if (next && currentUser?.uid && currentUser.uid !== postAuthorUid) {
      awardPoints(currentUser.uid, 'BOOST').catch(console.error);
      logActivity({
        actorUid:   currentUser.uid,
        actorName:  `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim(),
        actorPhoto: currentUser.photoURL ?? null,
        postAuthorUid, type: 'boost', postId, postAuthorName, postText,
      });
    }
    try {
      await updateDoc(doc(db, 'posts', postId), next
        ? { boostedBy: arrayUnion(meUid),  boostedByUsers: arrayUnion(userSnapshot),  boostCount: increment(1)  }
        : { boostedBy: arrayRemove(meUid), boostedByUsers: arrayRemove(userSnapshot), boostCount: increment(-1) }
      );
    } catch (err) {
      console.error('[BoostButton] failed:', err.message);
      setIsBoosted(!next);
      setLocalCount(prev => next ? prev - 1 : prev + 1);
      setLocalBoostedBy(boostedBy);
      setLocalUsers(boostedByUsers ?? []);
    }
  };

  return (
    <div ref={btnRef}
      onMouseEnter={() => { clearTimeout(tipTimer.current); tipTimer.current = setTimeout(() => setShowTip(true), 120); }}
      onMouseLeave={() => { clearTimeout(tipTimer.current); setShowTip(false); }}
      style={{ position: 'relative', display: 'inline-flex' }}
    >
      <PillButton
        onClick={handleBoost}
        active={isBoosted}
        boosted={isBoosted}
        disabled={!meUid}
        iconOnly={iconOnly}
        title={isBoosted ? 'Remove boost' : 'Boost this contribution'}
      >
        <IconCircle boosted={isBoosted}>
          <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: isBoosted ? '#fff' : 'var(--brand-primary)', animation: launching ? 'rocketLaunch 0.6s cubic-bezier(0.22,1,0.36,1) forwards' : 'none' }}>
            <RocketIcon />
          </span>
        </IconCircle>
        {!iconOnly && <span>{isBoosted ? 'Boosted' : 'Boost'}{localCount > 0 ? ` · ${localCount}` : ''}</span>}
      </PillButton>
      {showTip && localUsers.length > 0 && <BoostTooltip anchorRef={btnRef} boostedByUsers={localUsers} meUid={meUid}/>}
    </div>
  );
}

// ── Post Card ────────────────────────────────────────────────────────────────
export default function PostCard({ post, currentUser, onDelete }) {
  const [visible,            setVisible]            = useState(false);
  const [menuOpen,           setMenuOpen]           = useState(false);
  const [showComments,       setShowComments]       = useState(false);
  const [commentCount,       setCommentCount]       = useState(post.commentCount   ?? 0);
  const [liveReactions,      setLiveReactions]      = useState(post.reactions      ?? {});
  const [liveReactorUsers,   setLiveReactorUsers]   = useState(post.reactorUsers   ?? []);
  const [liveBoostCount,     setLiveBoostCount]     = useState(post.boostCount     ?? 0);
  const [liveBoostedBy,      setLiveBoostedBy]      = useState(post.boostedBy      ?? []);
  const [liveBoostedByUsers, setLiveBoostedByUsers] = useState(post.boostedByUsers ?? []);
  const [lightboxIndex,      setLightboxIndex]      = useState(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading,     setDeleteLoading]     = useState(false);

  const menuRef   = useRef(null);
  const timeLabel = useRelativeTime(post.createdAt);
  const isMobile  = useIsMobile(480);

  const postAuthorUid  = post.user?.uid ?? null;
  const postAuthorName = post.user
    ? `${post.user.firstName ?? ''} ${post.user.lastName ?? ''}`.trim() || post.user.email || ''
    : '';
  const postText = post.text ?? '';
  const meUid    = currentUser?.uid ?? currentUser?.email ?? null;

  const authorPoints  = post.user?.points ?? 0;
  const authorSubRank = getCurrentSubRank(authorPoints);

  const pointsToDeduct = (() => {
    const mediaItems = post.mediaItems ?? [];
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

  const isOwner = currentUser && post.user && (
    (currentUser.uid   && post.user.uid   && currentUser.uid   === post.user.uid) ||
    (currentUser.email && post.user.email && currentUser.email === post.user.email)
  );

  useEffect(() => { const t = setTimeout(() => setVisible(true), 30); return () => clearTimeout(t); }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [menuOpen]);

  useEffect(() => {
    if (!post.id) return;
    const unsub = onSnapshot(doc(db, 'posts', post.id), snap => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.reactions      !== undefined) setLiveReactions(d.reactions);
      if (d.reactorUsers   !== undefined) setLiveReactorUsers(d.reactorUsers);
      if (d.commentCount   !== undefined) setCommentCount(d.commentCount);
      if (d.boostCount     !== undefined) setLiveBoostCount(d.boostCount);
      if (d.boostedBy      !== undefined) setLiveBoostedBy(d.boostedBy);
      if (d.boostedByUsers !== undefined) setLiveBoostedByUsers(d.boostedByUsers);
    });
    return () => unsub();
  }, [post.id]);

  const handleDeleteConfirmed = async () => {
    setDeleteLoading(true);
    try {
      await onDelete(post.id);
      if (currentUser?.uid && currentUser.uid === postAuthorUid) {
        deductPostCreationPoints(currentUser.uid, post.mediaItems ?? [])
          .catch(err => console.error('[PostCard] CP deduction failed after delete:', err));
      }
    } catch (err) {
      console.error('[PostCard] delete failed — CP not deducted:', err);
    } finally {
      setDeleteLoading(false);
      setShowDeleteConfirm(false);
    }
  };

  const hasMedia   = post.mediaItems?.length > 0;
  const postAuthor = postAuthorName || 'Anonymous';

  const shareTriggerStyle = {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    gap: isMobile ? 0 : '0.45rem',
    borderWidth: '1.5px', borderStyle: 'solid', borderColor: 'var(--card-border)',
    borderRadius: '999px',
    padding: isMobile ? '0.42rem 0.6rem' : '0.42rem 0.85rem 0.42rem 0.52rem',
    background: 'transparent',
    fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
    color: 'var(--brand-primary)', cursor: 'pointer',
    transition: 'border-color 0.15s, background 0.15s, transform 0.15s',
    flexShrink: 0,
  };

  return (
    <>
      <DeleteConfirmationModal
        open={showDeleteConfirm}
        loading={deleteLoading}
        title="Delete Contribution?"
        description="Your post will be permanently removed from the feed. This action cannot be undone."
        pointsToDeduct={pointsToDeduct}
        confirmLabel="Yes, Delete"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => !deleteLoading && setShowDeleteConfirm(false)}
      />

      <div style={{
        background: 'var(--card-bg)', border: '1.5px solid var(--card-border)',
        borderRadius: 'var(--radius-lg)', overflow: 'visible',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(18px)',
        transition: 'opacity 0.35s ease, transform 0.35s cubic-bezier(.34,1.4,.64,1)',
        position: 'relative',
      }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.9rem 1rem 0.75rem' }}>
          <UserAvatar photoURL={post.user?.photoURL ?? null} firstName={post.user?.firstName ?? ''} lastName={post.user?.lastName ?? ''} size={40}/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{postAuthor}</span>
              {post.tier && (
                <>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>·</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: `${post.tier.tierColor}18`, border: `1px solid ${post.tier.tierColor}55`, borderRadius: '999px', padding: '0.1rem 0.45rem 0.1rem 0.2rem' }}>
                    <div style={{ width: 13, height: 13, borderRadius: '3px', overflow: 'hidden', flexShrink: 0 }}>
                      <Image src={post.tier.src} alt={post.tier.label} width={13} height={13} style={{ objectFit: 'contain' }}/>
                    </div>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.63rem', fontWeight: 700, color: post.tier.tierColor }}>
                      {authorSubRank.label}
                    </span>
                  </div>
                </>
              )}
            </div>
            {post.user?.campus && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{post.user.campus}</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{timeLabel}</span>
            {isOwner && (
              <div ref={menuRef} style={{ position: 'relative' }}>
                <button onClick={() => setMenuOpen(p => !p)} aria-label="Post options"
                  style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: '50%', background: menuOpen ? 'var(--surface-alt)' : 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', transition: 'background 0.15s,color 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-alt)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
                  onMouseLeave={e => { if (!menuOpen) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-muted)'; } }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
                </button>
                {menuOpen && (
                  <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, background: 'var(--card-bg)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--card-shadow-hover)', minWidth: 148, zIndex: 100, overflow: 'hidden', animation: 'menuIn 0.14s cubic-bezier(.34,1.4,.64,1)' }}>
                    <button
                      onClick={() => { setMenuOpen(false); setShowDeleteConfirm(true); }}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', padding: '0.6rem 0.85rem', background: 'transparent', border: 'none', fontFamily: 'var(--font-body)', fontSize: '0.82rem', fontWeight: 600, color: '#ef4444', cursor: 'pointer', textAlign: 'left', transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
                      </svg>
                      Delete post
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Caption ── */}
        {post.text && (
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.875rem', color: 'var(--text-primary)', lineHeight: 1.65, padding: '0 1rem', margin: '0 0 0.5rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {post.text}
          </p>
        )}

        {/* ── Hashtags ── */}
        {post.hashtags?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', padding: '0 1rem', marginBottom: '0.75rem' }}>
            {post.hashtags.map(tag => (
              <span key={tag} style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary)', background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: '999px', padding: '0.15rem 0.55rem' }}>
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* ── Media grid ── */}
        {hasMedia && (
          <div style={{ display: 'grid', gridTemplateColumns: post.mediaItems.length === 1 ? '1fr' : 'repeat(2,1fr)', gap: '2px' }}>
            {post.mediaItems.slice(0, 4).map((item, i) => {
              const isVideo = (item.mimeType ?? '').startsWith('video/') || item.resourceType === 'video';
              const isLast  = i === 3 && post.mediaItems.length > 4;
              return (
                <div
                  key={i}
                  onClick={() => setLightboxIndex(i)}
                  style={{
                    position: 'relative',
                    aspectRatio: post.mediaItems.length === 1 ? '16/9' : '1/1',
                    background: '#000',
                    overflow: 'hidden',
                    cursor: 'pointer',
                  }}
                >
                  {isVideo ? (
                    <AutoplayVideo
                      src={item.url}
                      onClick={() => setLightboxIndex(i)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <>
                      <div className="media-hover-overlay" style={{ position: 'absolute', inset: 0, zIndex: 1, background: 'rgba(0,0,0,0)', display: 'grid', placeItems: 'center', transition: 'background 0.18s' }}>
                        <div className="media-zoom-icon" style={{ opacity: 0, transform: 'scale(0.8)', transition: 'opacity 0.18s,transform 0.18s', background: 'rgba(0,0,0,0.55)', borderRadius: '50%', width: 40, height: 40, display: 'grid', placeItems: 'center' }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                        </div>
                      </div>
                      <img src={item.url} alt={`media-${i}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                    </>
                  )}
                  {isLast && (
                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'grid', placeItems: 'center', zIndex: 2 }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.5rem', color: '#fff' }}>+{post.mediaItems.length - 4}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Reaction summary ── */}
        <ReactionSummary reactions={liveReactions} reactorUsers={liveReactorUsers} meUid={meUid} />

        {/* ── Comment count ── */}
        {commentCount > 0 && (
          <div style={{ padding: '0 1rem 0.4rem', display: 'flex', justifyContent: 'flex-end' }}>
            <button onClick={() => setShowComments(p => !p)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500, padding: 0 }}>
              {commentCount} {commentCount === 1 ? 'comment' : 'comments'}
            </button>
          </div>
        )}

        {/* ── Action bar ── */}
        <div style={{
          display: 'flex', alignItems: 'center',
          gap:      isMobile ? '0.3rem' : '0.5rem',
          padding:  isMobile ? '0.55rem 0.6rem' : '0.65rem 0.85rem',
          borderTop: '1.5px solid var(--card-border)',
          flexWrap: 'nowrap',
          overflow: 'visible',
          position: 'relative',
        }}>
          <ReactionPicker
            postId={post.id}
            currentUser={currentUser}
            reactions={liveReactions}
            reactorUsers={liveReactorUsers}
            postAuthorUid={postAuthorUid}
            postAuthorName={postAuthorName}
            postText={postText}
            onReacted={setLiveReactions}
            onReactorUsersChanged={setLiveReactorUsers}
            iconOnly={isMobile}
          />

          <PillButton onClick={() => setShowComments(p => !p)} active={showComments} iconOnly={isMobile} title="Comment on this post">
            <IconCircle><CommentIcon/></IconCircle>
            {!isMobile && <span>Comment{commentCount > 0 ? ` · ${commentCount}` : ''}</span>}
          </PillButton>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: isMobile ? '0.3rem' : '0.5rem' }}>
            <BoostButton
              postId={post.id}
              currentUser={currentUser}
              boostCount={liveBoostCount}
              boostedBy={liveBoostedBy}
              boostedByUsers={liveBoostedByUsers}
              postAuthorUid={postAuthorUid}
              postAuthorName={postAuthorName}
              postText={postText}
              iconOnly={isMobile}
            />

            <ShareDropdown
              postId={post.id}
              postText={postText}
              hashtags={post.hashtags ?? []}
              mediaFiles={post.mediaItems ?? []}
              align="right"
              triggerStyle={shareTriggerStyle}
              triggerContent={
                <>
                  <IconCircle><ShareIcon/></IconCircle>
                  {!isMobile && <span>Share</span>}
                </>
              }
              onShared={() => {
                if (currentUser?.uid && currentUser.uid !== postAuthorUid) {
                  logActivity({
                    actorUid:   currentUser.uid,
                    actorName:  `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim(),
                    actorPhoto: currentUser.photoURL ?? null,
                    postAuthorUid, type: 'share', postId: post.id, postAuthorName, postText,
                  });
                }
              }}
            />
          </div>
        </div>

        {/* ── Comments section ── */}
        {showComments && (
          <CommentSection
            postId={post.id}
            currentUser={currentUser}
            onCommentCountChange={setCommentCount}
            onCommentAdded={() => {
              if (currentUser?.uid && currentUser.uid !== postAuthorUid) {
                awardPoints(currentUser.uid, 'COMMENT').catch(console.error);
                logActivity({
                  actorUid:   currentUser.uid,
                  actorName:  `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`.trim(),
                  actorPhoto: currentUser.photoURL ?? null,
                  postAuthorUid, type: 'comment', postId: post.id, postAuthorName, postText,
                });
              }
            }}
          />
        )}

        <style>{`
          div[style*="cursor: pointer"]:hover .media-hover-overlay { background: rgba(0,0,0,0.28) !important; }
          div[style*="cursor: pointer"]:hover .media-zoom-icon     { opacity: 1 !important; transform: scale(1) !important; }

          @keyframes menuIn {
            from { opacity:0; transform:scale(0.93) translateY(-4px); }
            to   { opacity:1; transform:scale(1)    translateY(0);    }
          }
          @keyframes rxExpand {
            0%   { opacity:0; transform:scale(0.4) translateY(12px);  }
            65%  { opacity:1; transform:scale(1.04) translateY(-2px); }
            100% { opacity:1; transform:scale(1)    translateY(0);    }
          }
          @keyframes rxCollapse {
            0%   { opacity:1; transform:scale(1)   translateY(0);    }
            100% { opacity:0; transform:scale(0.4) translateY(10px); }
          }
          @keyframes rxSummaryIn {
            from { opacity: 0; transform: translateY(calc(-100% + 6px)) scale(0.97); }
            to   { opacity: 1; transform: translateY(-100%)               scale(1);   }
          }
          @keyframes rocketLaunch {
            0%   { transform:translate(0,0)       scale(1)   rotate(0deg);  opacity:1; }
            40%  { transform:translate(4px,-12px)  scale(1.2) rotate(12deg); opacity:1; }
            60%  { transform:translate(7px,-22px)  scale(0.8) rotate(18deg); opacity:0; }
            61%  { transform:translate(0,5px)       scale(0.6) rotate(0deg);  opacity:0; }
            100% { transform:translate(0,0)         scale(1)   rotate(0deg);  opacity:1; }
          }
          @keyframes boostTipIn {
            from { opacity:0; transform:translateX(-50%) translateY(calc(-100% + 8px)) scale(0.9); }
            to   { opacity:1; transform:translateX(-50%) translateY(-100%)              scale(1);   }
          }
        `}</style>
      </div>

      {lightboxIndex !== null && (
        <MediaLightbox items={post.mediaItems} startIndex={lightboxIndex} onClose={() => setLightboxIndex(null)}/>
      )}
    </>
  );
}