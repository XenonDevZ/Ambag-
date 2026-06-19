'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import {
  pauseChallenge,
  resumeChallenge,
  archiveChallenge,
  unarchiveChallenge,
  deleteChallenge,
  updateChallengeDetails,
} from '@/app/utils/challenge_settings';
import { subscribeToCampusEntries } from '@/app/lib/challenge_submissions';
import { deleteDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, isAdminEmail } from '@/app/lib/firebase';
import { awardPoints, deductPoints } from '@/app/lib/firebase_points';
import EntryChallengeModal from './entry_challenge_modal';
import ChallengeDetailsModal from './challenge_details_component';
import { useCurrentUser } from '@/app/lib/user_info';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDateRange(start, end) {
  if (!start && !end) return 'No dates set';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  const s = start ? new Date(start).toLocaleDateString('en-US', opts) : '?';
  const e = end   ? new Date(end).toLocaleDateString('en-US', opts)   : '?';
  return `${s} – ${e}`;
}

function getChallengeTimeStatus(challenge) {
  if (challenge.status === 'paused')   return 'paused';
  if (challenge.status === 'archived') return 'archived';
  if (challenge.status === 'draft')    return 'draft';
  const now   = Date.now();
  const start = challenge.startDate ? new Date(challenge.startDate).getTime() : null;
  const end   = challenge.endDate   ? new Date(challenge.endDate).getTime()   : null;
  if (end && now > end)     return 'ended';
  if (start && now < start) return 'upcoming';
  return 'active';
}

function getDaysLeft(endDate) {
  if (!endDate) return null;
  const diff = new Date(endDate).getTime() - Date.now();
  if (diff <= 0) return 'Ended';
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  return days === 1 ? '1 day left' : `${days} days left`;
}

function useRelativeTime(ms) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!ms) { setLabel(''); return; }
    function compute() {
      const diff  = Math.max(0, Date.now() - ms);
      const secs  = Math.floor(diff / 1000);
      const mins  = Math.floor(secs  / 60);
      const hours = Math.floor(mins  / 60);
      const days  = Math.floor(hours / 24);
      if (secs  < 60)  return `${secs}s ago`;
      if (mins  < 60)  return `${mins}m ago`;
      if (hours < 24)  return `${hours}h ago`;
      return `${days}d ago`;
    }
    setLabel(compute());
    const id = setInterval(() => setLabel(compute()), 60_000);
    return () => clearInterval(id);
  }, [ms]);
  return label;
}

const DIFFICULTY_COLOR = {
  Easy:   { bg: 'rgba(34,197,94,0.18)',  text: '#22c55e' },
  Medium: { bg: 'rgba(251,191,36,0.18)', text: '#f59e0b' },
  Hard:   { bg: 'rgba(239,68,68,0.18)',  text: '#ef4444' },
};

// ── Shared Delete Confirmation Modal ──────────────────────────────────────────
function DeleteConfirmModal({ title, body, confirmLabel = 'Yes, Delete', onConfirm, onCancel, loading }) {
  const handleBackdrop = (e) => { if (e.target === e.currentTarget) onCancel(); };

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onCancel]);

  const modalContent = (
    <div
      onClick={handleBackdrop}
      style={{
        position: 'fixed', inset: 0, zIndex: 999999,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
        animation: 'dcmFadeIn 0.15s ease',
      }}
    >
      <div style={{
        background: 'var(--card-bg)',
        border: '1.5px solid rgba(239,68,68,0.4)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
        padding: '1.75rem 2rem',
        maxWidth: 420, width: '100%',
        animation: 'dcmSlideUp 0.18s cubic-bezier(.34,1.4,.64,1)',
        display: 'flex', flexDirection: 'column', gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
          <div style={{
            flexShrink: 0, width: 40, height: 40, borderRadius: '50%',
            background: 'rgba(239,68,68,0.12)', border: '1.5px solid rgba(239,68,68,0.3)',
            display: 'grid', placeItems: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4h6v2"/>
            </svg>
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
              {title}
            </p>
            <div style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {body}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: '0.5rem 1.1rem',
              background: 'var(--surface-alt)',
              border: '1.5px solid var(--card-border)',
              borderRadius: 'var(--radius-pill)',
              fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: '0.8rem',
              color: 'var(--text-primary)', cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.5 : 1, transition: 'opacity 0.15s',
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            style={{
              padding: '0.5rem 1.1rem',
              background: loading ? 'rgba(239,68,68,0.5)' : '#ef4444',
              border: '1.5px solid #ef4444',
              borderRadius: 'var(--radius-pill)',
              fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem',
              color: '#fff', cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              transition: 'background 0.15s, opacity 0.15s',
            }}
          >
            {loading && (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'dcmSpin 0.7s linear infinite', flexShrink: 0 }}>
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
              </svg>
            )}
            {loading ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes dcmFadeIn   { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dcmSlideUp  { from { opacity: 0; transform: translateY(16px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes dcmSpin     { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}

// ── Challenge Delete Confirmation ─────────────────────────────────────────────
function ChallengeDeleteConfirmModal({ challenge, onConfirm, onCancel, loading }) {
  const submissionCount = challenge.submissionCount ?? 0;
  return (
    <DeleteConfirmModal
      title="Delete Challenge?"
      body={
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <span>
            You're about to permanently delete{' '}
            <strong style={{ color: 'var(--text-primary)' }}>"{challenge.name}"</strong>.
          </span>
          <div style={{
            background: 'rgba(239,68,68,0.07)',
            border: '1px solid rgba(239,68,68,0.22)',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem 0.9rem',
            display: 'flex', flexDirection: 'column', gap: '0.35rem',
          }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, color: '#ef4444' }}>
              This will permanently delete:
            </p>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <li style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>The challenge and all its settings</li>
              <li style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>All pending submissions in the review queue</li>
              <li style={{
                fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-secondary)',
                ...(submissionCount > 0 ? { fontWeight: 700, color: '#ef4444' } : {}),
              }}>
                {submissionCount > 0
                  ? `${submissionCount} approved student entr${submissionCount === 1 ? 'y' : 'ies'} from the campus feed`
                  : 'All approved student entries from the campus feed'}
              </li>
            </ul>
            <p style={{ margin: '0.2rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: '#ef4444' }}>
              This action cannot be undone.
            </p>
          </div>
        </div>
      }
      onConfirm={onConfirm}
      onCancel={onCancel}
      loading={loading}
    />
  );
}

// ── Edit Challenge Modal (inline, full version) ───────────────────────────────
const SDG_TAGS = [
  '#NoPoverty', '#ZeroHunger', '#GoodHealth', '#QualityEducation',
  '#GenderEquality', '#CleanWater', '#AffordableEnergy', '#DecentWork',
  '#Innovation', '#ReducedInequalities', '#SustainableCities', '#ResponsibleConsumption',
  '#ClimateAction', '#LifeBelowWater', '#LifeOnLand', '#PeaceAndJustice',
  '#Partnerships',
];

const CHALLENGE_TYPE_GROUPS = [
  { label: 'Action-Based Challenges',    types: ['Volunteer Tasks', 'Eco Habits', 'Donation Drives', 'Community Help', 'Skill Sharing'] },
  { label: 'Content-Based Challenges',   types: ['Before & After', 'Photo Challenge', 'Video Challenge'] },
  { label: 'Engagement & Social',        types: ['Debate / Opinion', 'Quiz Challenge'] },
  { label: 'Goal-Oriented Challenges',   types: ['Creative & Innovation', 'Design Challenge', 'Recycling DIY', 'Writing Challenge'] },
  { label: 'Educational Challenges',     types: ["Book / Article Reflection", "Explain Like I'm 5 (ELI5)"] },
];
const DIFFICULTY_OPTS = ['Easy', 'Medium', 'Hard'];
const FREQUENCY_OPTS  = ['1x', '3x', '5x', '7x'];

function getDaysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
function getFirstDayOfMonth(y, m) { return new Date(y, m, 1).getDay(); }
function formatDateDisp(d) { if (!d) return null; return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
function formatTimeDisp(d) { if (!d) return null; return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }); }

function generateTimeSlots() {
  const slots = [];
  for (let i = 0; i < 48; i++) {
    const totalMinutes = i * 30;
    const hour24 = Math.floor(totalMinutes / 60);
    const minute  = totalMinutes % 60;
    const ampm    = hour24 < 12 ? 'AM' : 'PM';
    const hour12  = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
    slots.push({ label: `${hour12}:${String(minute).padStart(2, '0')} ${ampm}`, hour24, minute });
  }
  return slots;
}
const TIME_SLOTS_CC = generateTimeSlots();

async function uploadCoverImageEdit(file, adminUid) {
  const form = new FormData();
  form.append('file', file);
  form.append('type', 'post_image');
  form.append('userId', adminUid ?? 'unknown');
  const res  = await fetch('/api/media/upload', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok || data.error) return { error: data.error ?? 'Image upload failed.' };
  return { url: data.url, publicId: data.publicId };
}

function EditCalendarPicker({ value, onChange, onClose, minDate, style: extraStyle }) {
  const today = new Date();
  const [viewYear,  setViewYear]  = useState(value ? value.getFullYear() : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(value ? value.getMonth()    : today.getMonth());
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, [onClose]);
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay    = getFirstDayOfMonth(viewYear, viewMonth);
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const DAYS   = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  const prevMonth = () => { if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y-1); } else setViewMonth(m => m-1); };
  const nextMonth = () => { if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y+1); } else setViewMonth(m => m+1); };
  const selectDay = (day) => {
    const base = value || new Date();
    onChange(new Date(viewYear, viewMonth, day, base.getHours(), base.getMinutes()));
    onClose();
  };
  return (
    <div ref={ref} style={{ background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 16px 48px rgba(0,0,0,0.35)', padding:'0.85rem', width:260, userSelect:'none', ...extraStyle }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'0.5rem' }}>
        <button onClick={prevMonth} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--brand-primary)', fontSize:'1.2rem', padding:'4px 10px' }}>‹</button>
        <span style={{ fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.85rem', color:'var(--text-primary)' }}>{MONTHS[viewMonth]} {viewYear}</span>
        <button onClick={nextMonth} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--brand-primary)', fontSize:'1.2rem', padding:'4px 10px' }}>›</button>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', marginBottom:'0.25rem' }}>
        {DAYS.map(d => <div key={d} style={{ display:'grid', placeItems:'center', fontFamily:'var(--font-body)', fontSize:'0.65rem', fontWeight:700, color:'var(--text-muted)', height:28 }}>{d}</div>)}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:'2px' }}>
        {Array.from({ length: firstDay }).map((_,i) => <div key={`e${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_,i) => {
          const day = i+1;
          const cellDate   = new Date(viewYear, viewMonth, day);
          const isDisabled = minDate && cellDate < new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
          const isSelected = value && value.getDate()===day && value.getMonth()===viewMonth && value.getFullYear()===viewYear;
          const isToday    = today.getDate()===day && today.getMonth()===viewMonth && today.getFullYear()===viewYear;
          return (
            <div key={day} style={{ display:'grid', placeItems:'center' }}>
              <div onClick={() => !isDisabled && selectDay(day)} style={{ width:34, height:34, borderRadius:'50%', display:'grid', placeItems:'center', fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight: isSelected?700:400, cursor: isDisabled?'not-allowed':'pointer', background: isSelected?'var(--brand-primary)':'transparent', color: isDisabled?'var(--card-border)': isSelected?'var(--text-inverse)': isToday?'var(--brand-primary)':'var(--text-primary)', border: isToday&&!isSelected?'1.5px solid var(--brand-primary)':'1.5px solid transparent', opacity: isDisabled?0.4:1 }}>{day}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EditTimePicker({ value, onChange, onClose, style: extraStyle }) {
  const ref = useRef(null);
  const listRef = useRef(null);
  const selectedIndex = value ? TIME_SLOTS_CC.findIndex(s => s.hour24===value.getHours() && s.minute===value.getMinutes()) : -1;
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, [onClose]);
  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) listRef.current.children[selectedIndex]?.scrollIntoView({ block:'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} style={{ background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 16px 48px rgba(0,0,0,0.35)', width:150, maxHeight:260, overflowY:'auto', scrollbarWidth:'none', userSelect:'none', ...extraStyle }}>
      <div ref={listRef}>
        {TIME_SLOTS_CC.map((slot, i) => {
          const isSel = i === selectedIndex;
          return (
            <button key={slot.label} onClick={() => { onChange(slot); onClose(); }} style={{ display:'block', width:'100%', padding:'0.55rem 0.85rem', background: isSel?'var(--brand-primary)':'transparent', border:'none', borderBottom:'1px solid rgba(0,0,0,0.06)', fontFamily:'var(--font-body)', fontWeight: isSel?700:500, fontSize:'0.85rem', color: isSel?'var(--text-inverse)':'var(--text-primary)', cursor:'pointer', textAlign:'left' }}>
              {slot.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EditSchedulePicker({ startDate, endDate, onStartChange, onEndChange }) {
  const [openPicker, setOpenPicker] = useState(null);
  const [pickerPos,  setPickerPos]  = useState({ top:0, left:0 });
  const btnRefs = { 'sd': useRef(null), 'st': useRef(null), 'ed': useRef(null), 'et': useRef(null) };
  const openAt = (key) => {
    const ref = btnRefs[key];
    if (ref?.current) { const rect = ref.current.getBoundingClientRect(); setPickerPos({ top: rect.bottom + 6, left: rect.left }); }
    setOpenPicker(prev => prev===key ? null : key);
  };
  const btnSty = (hasVal) => ({ display:'flex', alignItems:'center', justifyContent:'center', gap:'0.35rem', padding:'0.45rem 0.5rem', background: hasVal?'var(--brand-primary)':'var(--surface-alt)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-sm)', cursor:'pointer', fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color: hasVal?'var(--text-inverse)':'var(--text-muted)', whiteSpace:'nowrap', flex:1, minHeight:36 });
  const applySlot = (existing, slot) => { const b = existing ? new Date(existing) : new Date(); b.setHours(slot.hour24, slot.minute, 0, 0); return b; };
  return (
    <div style={{ border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', background:'var(--surface-alt)', padding:'0.65rem 0.75rem', display:'flex', flexDirection:'column', gap:'0.5rem' }}>
      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
        <div style={{ width:10, height:10, borderRadius:'50%', background:'var(--brand-primary)', flexShrink:0 }} />
        <span style={{ fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color:'var(--text-primary)', width:32, flexShrink:0 }}>Start</span>
        <div style={{ display:'flex', gap:'0.3rem', flex:1 }}>
          <button ref={btnRefs['sd']} style={btnSty(!!startDate)} onClick={() => openAt('sd')}>{startDate ? formatDateDisp(startDate) : 'Pick date'}</button>
          <button ref={btnRefs['st']} style={{ ...btnSty(!!startDate), maxWidth:72 }} onClick={() => openAt('st')}>{startDate ? formatTimeDisp(startDate) : 'Time'}</button>
        </div>
      </div>
      <div style={{ paddingLeft:'4px' }}><div style={{ width:0, height:10, borderLeft:'1.5px dashed var(--brand-primary)', opacity:0.4, marginLeft:'4px' }} /></div>
      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
        <div style={{ width:10, height:10, borderRadius:'50%', background:'transparent', border:'2px solid var(--brand-primary)', flexShrink:0 }} />
        <span style={{ fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color:'var(--text-primary)', width:32, flexShrink:0 }}>End</span>
        <div style={{ display:'flex', gap:'0.3rem', flex:1 }}>
          <button ref={btnRefs['ed']} style={btnSty(!!endDate)} onClick={() => openAt('ed')}>{endDate ? formatDateDisp(endDate) : 'Pick date'}</button>
          <button ref={btnRefs['et']} style={{ ...btnSty(!!endDate), maxWidth:72 }} onClick={() => openAt('et')}>{endDate ? formatTimeDisp(endDate) : 'Time'}</button>
        </div>
      </div>
      {openPicker === 'sd' && createPortal(<EditCalendarPicker value={startDate} onChange={d => { onStartChange(d); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position:'fixed', top:pickerPos.top, left:pickerPos.left, zIndex:2147483647 }} />, document.body)}
      {openPicker === 'st' && createPortal(<EditTimePicker value={startDate} onChange={slot => { onStartChange(applySlot(startDate, slot)); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position:'fixed', top:pickerPos.top, left:pickerPos.left, zIndex:2147483647 }} />, document.body)}
      {openPicker === 'ed' && createPortal(<EditCalendarPicker value={endDate} minDate={startDate} onChange={d => { onEndChange(d); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position:'fixed', top:pickerPos.top, left:pickerPos.left, zIndex:2147483647 }} />, document.body)}
      {openPicker === 'et' && createPortal(<EditTimePicker value={endDate} onChange={slot => { onEndChange(applySlot(endDate, slot)); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position:'fixed', top:pickerPos.top, left:pickerPos.left, zIndex:2147483647 }} />, document.body)}
    </div>
  );
}

function EditTypeDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, []);
  const selectedGroup = value ? CHALLENGE_TYPE_GROUPS.find(g => g.types.includes(value))?.label : null;
  return (
    <div ref={ref} style={{ position:'relative', flex:1 }}>
      <button onClick={() => setOpen(p=>!p)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.6rem 0.75rem', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight: value?700:500, fontSize:'0.82rem', color: value?'var(--text-primary)':'var(--text-muted)', minHeight:44, textAlign:'left' }}>
        <div style={{ display:'flex', flexDirection:'column', gap:'0.05rem', minWidth:0, marginRight:'0.35rem', overflow:'hidden' }}>
          {value ? (<><span style={{ fontSize:'0.82rem', fontWeight:700, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{value}</span>{selectedGroup && <span style={{ fontSize:'0.62rem', fontWeight:600, color:'var(--brand-primary)', textTransform:'uppercase', letterSpacing:'0.04em' }}>{selectedGroup}</span>}</>) : <span>Challenge Type</span>}
        </div>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, transform: open?'rotate(180deg)':'none', transition:'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      {open && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:9999, background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 8px 32px rgba(0,0,0,0.28)', overflow:'hidden', maxHeight:320, overflowY:'auto', scrollbarWidth:'thin' }}>
          {CHALLENGE_TYPE_GROUPS.map((group, gi) => (
            <div key={group.label}>
              {gi > 0 && <div style={{ height:1, background:'var(--brand-primary)', opacity:0.25 }} />}
              <div style={{ padding:'0.5rem 0.75rem 0.3rem', background:'var(--surface-alt)', display:'flex', alignItems:'center', gap:'0.4rem' }}>
                <span style={{ fontFamily:'var(--font-body)', fontWeight:800, fontSize:'0.62rem', color:'var(--brand-primary)', textTransform:'uppercase', letterSpacing:'0.06em' }}>{group.label}</span>
                <div style={{ flex:1, height:1, background:'var(--brand-primary)', opacity:0.2 }} />
              </div>
              {group.types.map(type => {
                const isSel = value === type;
                return (
                  <button key={type} onClick={() => { onChange(type); setOpen(false); }} style={{ display:'block', width:'100%', padding:'0.6rem 0.75rem 0.6rem 1.1rem', background: isSel?'rgba(var(--brand-primary-rgb,77,184,154),0.12)':'transparent', border:'none', borderBottom:'1px solid rgba(77,184,154,0.07)', fontFamily:'var(--font-body)', fontWeight: isSel?700:500, fontSize:'0.82rem', color: isSel?'var(--brand-primary)':'var(--text-primary)', cursor:'pointer', textAlign:'left', minHeight:40 }}>
                    {isSel && <span style={{ marginRight:'0.45rem', color:'var(--brand-primary)' }}>✓</span>}{type}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EditDropdown({ value, options, placeholder, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, []);
  return (
    <div ref={ref} style={{ position:'relative', flex:1 }}>
      <button onClick={() => setOpen(p=>!p)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.6rem 0.75rem', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight: value?700:500, fontSize:'0.82rem', color: value?'var(--text-primary)':'var(--text-muted)', minHeight:44 }}>
        <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginRight:'0.35rem' }}>{value || placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, transform: open?'rotate(180deg)':'none', transition:'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      {open && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:9999, background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 8px 24px rgba(0,0,0,0.22)', overflow:'hidden' }}>
          {options.map(opt => (
            <button key={opt} onClick={() => { onChange(opt); setOpen(false); }} style={{ display:'block', width:'100%', padding:'0.65rem 0.75rem', background: value===opt?'var(--surface-alt)':'transparent', border:'none', borderBottom:'1px solid var(--brand-primary)', fontFamily:'var(--font-body)', fontWeight: value===opt?700:500, fontSize:'0.82rem', color: value===opt?'var(--brand-primary)':'var(--text-primary)', cursor:'pointer', textAlign:'left', minHeight:44 }}>
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EditSDGChip({ tag, selected, onToggle }) {
  return (
    <button onClick={() => onToggle(tag)} style={{ display:'inline-flex', alignItems:'center', padding:'0.3rem 0.7rem', background: selected?'var(--brand-primary)':'transparent', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-pill)', cursor:'pointer', flexShrink:0, fontFamily:'var(--font-body)', fontSize:'0.7rem', fontWeight: selected?700:600, color: selected?'var(--text-inverse)':'var(--text-secondary)', opacity: selected?1:0.6, minHeight:34 }}>
      {tag}
    </button>
  );
}

function EditCoverImage({ image, onImageChange, onClear }) {
  const inputRef = useRef(null);
  const handleFile = (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    onImageChange({ url: URL.createObjectURL(file), file });
  };
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem' }}>
      <div onClick={() => !image && inputRef.current?.click()} style={{ position:'relative', width:'100%', aspectRatio:'4/3', borderRadius:'var(--radius-lg)', border:`2px ${image?'solid':'dashed'} var(--brand-primary)`, background: image?'#000':'var(--surface-alt)', overflow:'hidden', cursor: image?'default':'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <input ref={inputRef} type="file" accept="image/*" style={{ display:'none' }} onChange={handleFile} />
        {image ? (
          <>
            <img src={image.url} alt="cover" style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }} />
            <div style={{ position:'absolute', bottom:'0.5rem', left:'50%', transform:'translateX(-50%)', display:'flex', gap:'0.4rem' }}>
              <button onClick={e => { e.stopPropagation(); inputRef.current?.click(); }} style={{ padding:'0.35rem 0.75rem', background:'var(--brand-primary)', border:'none', borderRadius:'var(--radius-pill)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'var(--text-inverse)' }}>Replace</button>
              <button onClick={e => { e.stopPropagation(); onClear(); }} style={{ padding:'0.35rem 0.75rem', background:'rgba(239,68,68,0.9)', border:'none', borderRadius:'var(--radius-pill)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'#fff' }}>Remove</button>
            </div>
          </>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.5rem' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <span style={{ fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:600, color:'var(--text-muted)' }}>Click to add cover image</span>
          </div>
        )}
      </div>
    </div>
  );
}

function EditChallengeModal({ challenge, currentUser, onClose, onSaved }) {
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [showMissing, setShowMissing] = useState(false);
  const overlayRef = useRef(null);

  const [name, setName]               = useState(challenge.name        ?? '');
  const [type, setType]               = useState(challenge.type        ?? '');
  const [points, setPoints]           = useState(String(challenge.points ?? ''));
  const [description, setDescription] = useState(challenge.description  ?? '');
  const [instructions, setInstructions] = useState(challenge.instructions ?? '');
  const [frequency, setFrequency]     = useState(challenge.frequency    ?? '');
  const [difficulty, setDifficulty]   = useState(challenge.difficulty   ?? '');
  const [qrMode, setQrMode]           = useState(challenge.qrMode       ?? 'QR');
  const [selectedTags, setSelectedTags] = useState(new Set(challenge.tags ?? []));
  const [startDate, setStartDate]     = useState(challenge.startDate ? new Date(challenge.startDate) : null);
  const [endDate, setEndDate]         = useState(challenge.endDate   ? new Date(challenge.endDate)   : null);
  const [coverImage, setCoverImage]   = useState(
    challenge.coverImage?.url ? { url: challenge.coverImage.url, publicId: challenge.coverImage.publicId ?? null, file: null } : null
  );

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !saving) handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [saving]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    if (saving) return;
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose, saving]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };
  const toggleTag = (tag) => setSelectedTags(prev => { const n = new Set(prev); n.has(tag) ? n.delete(tag) : n.add(tag); return n; });

  const missingFields = [
    !name.trim()         && 'Challenge name',
    !type                && 'Challenge type',
    !points              && 'Points',
    !startDate           && 'Start date',
    !endDate             && 'End date',
    !description.trim()  && 'Description',
    !frequency           && 'Frequency',
    !difficulty          && 'Difficulty',
    !instructions.trim() && 'Instructions',
    selectedTags.size === 0 && 'At least one SDG hashtag',
  ].filter(Boolean);

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (missingFields.length > 0) { setShowMissing(true); return; }
    setSaving(true); setSaveError(null); setShowMissing(false);

    let resolvedCover = challenge.coverImage ?? null;
    if (coverImage?.file) {
      const uploaded = await uploadCoverImageEdit(coverImage.file, currentUser?.uid);
      if (uploaded.error) { setSaveError(`Image upload failed: ${uploaded.error}`); setSaving(false); return; }
      resolvedCover = { url: uploaded.url, publicId: uploaded.publicId };
      URL.revokeObjectURL(coverImage.url);
    } else if (!coverImage) {
      resolvedCover = null;
    }

    const oldPublicId = challenge.coverImage?.publicId ?? null;
    const details = {
      name: name.trim(), type, points: points ? parseInt(points, 10) : 0,
      startDate: startDate ? startDate.toISOString() : null,
      endDate:   endDate   ? endDate.toISOString()   : null,
      description: description.trim(), frequency, difficulty,
      instructions: instructions.trim(), tags: Array.from(selectedTags), qrMode, coverImage: resolvedCover,
    };

    const result = await updateChallengeDetails(challenge.id, currentUser, details, oldPublicId);
    setSaving(false);
    if (result.error) { setSaveError(result.error); }
    else { onSaved?.({ ...challenge, ...details }); setClosing(true); setTimeout(() => onClose?.(), 220); }
  }, [challenge, currentUser, name, type, points, startDate, endDate, description, frequency, difficulty, instructions, selectedTags, qrMode, coverImage, saving, missingFields, onClose, onSaved]);

  const inputSty = { width:'100%', boxSizing:'border-box', fontFamily:'var(--font-body)', fontSize:'0.85rem', color:'var(--text-primary)', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', padding:'0.6rem 0.75rem', outline:'none', minHeight:44 };
  const textSty  = { ...inputSty, resize:'none', lineHeight:1.5, scrollbarWidth:'none', fontStyle:'italic' };
  const labelSty = { margin:'0 0 0.3rem', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.05em', display:'block' };

  return createPortal(
    <div ref={overlayRef} onClick={handleOverlayClick} style={{ position:'fixed', inset:0, zIndex:99998, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:'1rem', animation: closing?'ecmFadeOut 0.22s ease forwards':'ecmFadeIn 0.22s ease forwards' }}>
      <div style={{ background:'var(--card-bg)', border:'2px solid var(--brand-primary)', borderRadius:'var(--radius-xl)', boxShadow:'var(--card-shadow-hover)', width:'100%', maxWidth:880, maxHeight:'92vh', display:'flex', flexDirection:'column', overflow:'hidden', animation: closing?'ecmSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards':'ecmSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards', position:'relative' }}>
        {saving && (
          <div style={{ position:'absolute', top:0, left:0, right:0, height:3, background:'var(--surface-alt)', zIndex:11 }}>
            <div style={{ height:'100%', width:'60%', background:'var(--brand-primary)', animation:'ecmPulse 1s ease-in-out infinite', borderRadius:'0 2px 2px 0' }} />
          </div>
        )}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'1.25rem 1.75rem', borderBottom:'1.5px solid var(--card-border, rgba(255,255,255,0.08))', flexShrink:0, gap:'0.75rem', flexWrap:'wrap' }}>
          <div style={{ display:'flex', alignItems:'center', gap:'0.65rem' }}>
            <div style={{ width:32, height:32, borderRadius:'50%', background:'rgba(99,102,241,0.12)', border:'1.5px solid rgba(99,102,241,0.4)', display:'grid', placeItems:'center', flexShrink:0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgba(99,102,241,1)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </div>
            <div>
              <h2 style={{ margin:0, fontFamily:'var(--font-display)', fontWeight:800, fontSize:'1.05rem', color:'var(--brand-primary)', letterSpacing:'-0.01em', lineHeight:1.2 }}>Edit Challenge</h2>
              <p style={{ margin:0, fontFamily:'var(--font-body)', fontSize:'0.65rem', color:'var(--text-muted)', fontWeight:600 }}>Changes will take effect immediately</p>
            </div>
          </div>
          <button onClick={handleClose} disabled={saving} style={{ width:32, height:32, borderRadius:'50%', background:'var(--surface-alt)', border:'1.5px solid var(--brand-primary)', display:'grid', placeItems:'center', cursor: saving?'not-allowed':'pointer', color:'var(--text-muted)', opacity: saving?0.4:1, flexShrink:0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'1.5rem 1.75rem', scrollbarWidth:'none' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1.5fr', gap:'1.5rem', alignItems:'start' }}>
            <div style={{ display:'flex', flexDirection:'column', gap:'0.85rem' }}>
              <EditCoverImage image={coverImage} onImageChange={img => setCoverImage(img)} onClear={() => setCoverImage(null)} />
              <div><label style={labelSty}>Instructions</label><textarea placeholder="How to participate…" value={instructions} onChange={e => setInstructions(e.target.value)} style={{ ...textSty, height:'130px' }} /></div>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:'0.9rem' }}>
              <input type="text" placeholder="Challenge Name" value={name} onChange={e => setName(e.target.value)} style={{ fontFamily:'var(--font-display)', fontSize:'clamp(1.2rem,2.5vw,1.6rem)', fontWeight:700, color:'var(--brand-primary)', background:'transparent', border:'none', borderBottom:'2px solid var(--brand-primary)', outline:'none', width:'100%', padding:'0.3rem 0', letterSpacing:'-0.01em', lineHeight:1.2, boxSizing:'border-box' }} />
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.65rem', alignItems:'start' }}>
                <EditTypeDropdown value={type} onChange={setType} />
                <input type="number" min={0} placeholder="Points allotted" value={points} onChange={e => setPoints(e.target.value.replace(/[^0-9]/g,''))} style={inputSty} />
              </div>
              <EditSchedulePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate} />
              <div><label style={labelSty}>Description</label><textarea placeholder="Description…" value={description} onChange={e => setDescription(e.target.value)} style={{ ...textSty, height:'90px' }} /></div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.65rem' }}>
                <EditDropdown value={frequency} options={FREQUENCY_OPTS} placeholder="Frequency" onChange={setFrequency} />
                <EditDropdown value={difficulty} options={DIFFICULTY_OPTS} placeholder="Difficulty" onChange={setDifficulty} />
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'0.65rem' }}>
                <label style={{ ...labelSty, marginBottom:0 }}>QR Mode</label>
                <div style={{ display:'inline-flex', alignItems:'center', borderRadius:'999px', border:'2px solid var(--brand-primary)', padding:'3px', background:'var(--card-bg)', gap:0 }}>
                  {['QR','No QR'].map(opt => (
                    <button key={opt} onClick={() => setQrMode(opt)} style={{ padding:'0.35rem 0.9rem', borderRadius:'999px', background: qrMode===opt?'var(--brand-primary)':'transparent', border:'none', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.78rem', color: qrMode===opt?'var(--text-inverse)':'var(--text-muted)', transition:'background 0.15s, color 0.15s', whiteSpace:'nowrap', minHeight:32 }}>{opt}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={labelSty}>SDG Hashtags</label>
                <div style={{ display:'flex', flexWrap:'wrap', gap:'0.35rem', background:'var(--surface-alt)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', padding:'0.6rem' }}>
                  {SDG_TAGS.map(tag => <EditSDGChip key={tag} tag={tag} selected={selectedTags.has(tag)} onToggle={toggleTag} />)}
                </div>
                {selectedTags.size > 0 && <button onClick={() => setSelectedTags(new Set())} style={{ marginTop:'0.3rem', background:'none', border:'none', cursor:'pointer', fontFamily:'var(--font-body)', fontSize:'0.68rem', fontWeight:600, color:'var(--text-muted)', padding:0 }}>Clear ({selectedTags.size})</button>}
              </div>
              {showMissing && missingFields.length > 0 && (
                <div style={{ padding:'0.65rem 0.85rem', background:'rgba(239,68,68,0.07)', border:'1.5px solid #ef4444', borderRadius:'var(--radius-md)' }}>
                  <p style={{ margin:'0 0 0.35rem', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.78rem', color:'#ef4444' }}>Complete all fields before saving:</p>
                  <ul style={{ margin:0, paddingLeft:'1.1rem', display:'flex', flexDirection:'column', gap:'0.18rem' }}>
                    {missingFields.map(f => <li key={f} style={{ fontFamily:'var(--font-body)', fontSize:'0.74rem', fontWeight:600, color:'#ef4444' }}>{f}</li>)}
                  </ul>
                </div>
              )}
              {saveError && <div style={{ padding:'0.55rem 0.85rem', background:'rgba(239,68,68,0.1)', border:'1.5px solid #ef4444', borderRadius:'var(--radius-md)', fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:600, color:'#ef4444' }}>{saveError}</div>}
              <div style={{ display:'flex', justifyContent:'flex-end', gap:'0.65rem', paddingTop:'0.25rem' }}>
                <button onClick={handleClose} disabled={saving} style={{ padding:'0.5rem 1.1rem', background:'var(--surface-alt)', border:'1.5px solid var(--card-border)', borderRadius:'var(--radius-pill)', fontFamily:'var(--font-body)', fontWeight:600, fontSize:'0.82rem', color:'var(--text-primary)', cursor: saving?'not-allowed':'pointer', opacity: saving?0.5:1 }}>Cancel</button>
                <button onClick={handleSave} disabled={saving} style={{ display:'flex', alignItems:'center', gap:'0.45rem', padding:'0.5rem 1.4rem', background: saving?'rgba(var(--brand-primary-rgb,77,184,154),0.7)':'var(--brand-primary)', border:'2px solid var(--brand-primary)', borderRadius:'var(--radius-pill)', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.82rem', color:'var(--text-inverse)', cursor: saving?'not-allowed':'pointer', opacity: saving?0.85:1 }}>
                  {saving && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation:'ecmSpin 0.7s linear infinite', flexShrink:0 }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes ecmFadeIn   { from { opacity:0; } to { opacity:1; } }
        @keyframes ecmFadeOut  { from { opacity:1; } to { opacity:0; } }
        @keyframes ecmSlideIn  { from { opacity:0; transform:scale(0.95) translateY(16px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes ecmSlideOut { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.95) translateY(10px); } }
        @keyframes ecmSpin     { to { transform:rotate(360deg); } }
        @keyframes ecmPulse    { 0%,100% { opacity:1; } 50% { opacity:0.5; } }
      `}</style>
    </div>,
    document.body
  );
}

// ── Welcome Card ──────────────────────────────────────────────────────────────
function CampusWelcomeCard({ campusId }) {
  const branchLabel = campusId?.startsWith('NU ') ? campusId : `NU ${campusId}`;
  return (
    <>
      <style>{`
        @keyframes welcomeFadeUp { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
        .campus-welcome-card { display:flex; align-items:center; gap:1.25rem; padding:1.5rem 2rem; background:var(--card-bg); border:1px solid var(--card-border); border-radius:var(--radius-lg); animation:welcomeFadeUp 0.4s cubic-bezier(.34,1.4,.64,1) both; position:relative; overflow:hidden; }
        .campus-welcome-card::before { content:''; position:absolute; inset:0; background:linear-gradient(135deg,rgba(var(--brand-primary-rgb,77,184,154),0.07) 0%,transparent 60%); pointer-events:none; }
        .campus-welcome-logo-wrap { flex-shrink:0; width:64px; height:64px; border-radius:50%; background:var(--surface-alt); border:2px solid var(--card-border); display:flex; align-items:center; justify-content:center; overflow:hidden; position:relative; }
        .campus-welcome-text { flex:1; min-width:0; }
        .campus-welcome-eyebrow { font-family:var(--font-body); font-size:0.72rem; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; color:var(--text-muted); margin:0 0 0.3rem; }
        .campus-welcome-title { font-family:var(--font-display); font-size:clamp(1.1rem,2.5vw,1.5rem); font-weight:800; color:var(--text-primary); margin:0 0 0.5rem; line-height:1.2; letter-spacing:0.01em; }
        .campus-welcome-body { font-family:var(--font-body); font-size:0.875rem; color:var(--text-secondary,var(--text-muted)); margin:0; line-height:1.6; max-width:52ch; }
        @media (max-width:540px) { .campus-welcome-card { flex-direction:column; align-items:flex-start; padding:1.25rem; } .campus-welcome-title { font-size:1.1rem; } }
      `}</style>
      <div className="campus-welcome-card">
        <div className="campus-welcome-logo-wrap">
          <Image src="/assets/logos/nu_logo.png" alt={`${branchLabel} logo`} fill style={{ objectFit:'contain', padding:'6px' }} priority />
        </div>
        <div className="campus-welcome-text">
          <p className="campus-welcome-eyebrow">Campus Contributions</p>
          <h2 className="campus-welcome-title">Welcome to {branchLabel}</h2>
          <p className="campus-welcome-body">
            This space highlights the meaningful strides our students are making
            toward the United Nations Sustainable Development Goals. Every
            submission you see here represents a real act of advocacy, creativity,
            or community impact — proudly owned by the {branchLabel} community.
          </p>
        </div>
      </div>
    </>
  );
}

// ── Challenge Settings Menu ───────────────────────────────────────────────────
function ChallengeSettingsMenu({ challenge, currentUser, onUpdated, onEditRequest }) {
  const [open,          setOpen]          = useState(false);
  const [menuPos,       setMenuPos]       = useState({ top: 0, right: 0 });
  const [loading,       setLoading]       = useState(null);
  const [menuError,     setMenuError]     = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const triggerRef = useRef(null);
  const menuRef    = useRef(null);

  const timeStatus = getChallengeTimeStatus(challenge);
  const status     = challenge.status ?? 'active';
  const isPaused   = status === 'paused';
  const isArchived = status === 'archived';
  const isUpcoming = timeStatus === 'upcoming';
  const isDraft    = status === 'draft';

  const openMenu = (e) => {
    e.stopPropagation();
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
    setOpen(p => !p);
    setMenuError(null);
  };

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (
        menuRef.current    && !menuRef.current.contains(e.target) &&
        triggerRef.current && !triggerRef.current.contains(e.target)
      ) { setOpen(false); setMenuError(null); }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = () => setOpen(false);
    window.addEventListener('scroll', h, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', h, { capture: true });
  }, [open]);

  const run = async (action, label) => {
    setLoading(label); setMenuError(null);
    let result;
    switch (action) {
      case 'pause':     result = await pauseChallenge(challenge.id, currentUser);     break;
      case 'resume':    result = await resumeChallenge(challenge.id, currentUser);    break;
      case 'archive':   result = await archiveChallenge(challenge.id, currentUser);   break;
      case 'unarchive': result = await unarchiveChallenge(challenge.id, currentUser); break;
      case 'delete':    result = await deleteChallenge(challenge.id, currentUser, challenge.coverImage?.publicId ?? null); break;
      default:          result = { error: 'Unknown action.' };
    }
    setLoading(null);
    if (result.error) { setMenuError(result.error); }
    else { setOpen(false); setConfirmDelete(false); onUpdated?.(challenge.id, action); }
  };

  const handleMenuClick = (action, label) => {
    if (action === 'delete') { setOpen(false); setConfirmDelete(true); }
    else if (action === 'edit') { setOpen(false); onEditRequest?.(); }
    else run(action, label);
  };

  const menuItems = [];
  if (isArchived) {
    menuItems.push(
      { action:'unarchive', label:'Unarchive', icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><polyline points="12 16 12 10 9 13"/><polyline points="12 10 15 13"/></svg>, color:'#22c55e', hover:'rgba(34,197,94,0.08)' },
      { action:'delete',    label:'Delete',    icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>, color:'#ef4444', hover:'rgba(239,68,68,0.08)' },
    );
  } else if (isDraft) {
    menuItems.push(
      { action:'edit',    label:'Edit Draft', icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>, color:'#a78bfa', hover:'rgba(167,139,250,0.08)' },
      { action:'delete',  label:'Delete',     icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>, color:'#ef4444', hover:'rgba(239,68,68,0.08)' },
    );
  } else if (isUpcoming) {
    menuItems.push(
      { action:'edit',    label:'Edit',    icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>, color:'rgba(99,102,241,1)', hover:'rgba(99,102,241,0.08)' },
      isPaused
        ? { action:'resume',  label:'Resume',  icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>, color:'#22c55e', hover:'rgba(34,197,94,0.08)' }
        : { action:'pause',   label:'Pause',   icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>, color:'#f59e0b', hover:'rgba(245,158,11,0.08)' },
      { action:'archive', label:'Archive', icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>, color:'#6b7280', hover:'rgba(107,114,128,0.08)' },
      { action:'delete',  label:'Delete',  icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>, color:'#ef4444', hover:'rgba(239,68,68,0.08)' },
    );
  } else {
    menuItems.push(
      isPaused
        ? { action:'resume',  label:'Resume',  icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>, color:'#22c55e', hover:'rgba(34,197,94,0.08)' }
        : { action:'pause',   label:'Pause',   icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>, color:'#f59e0b', hover:'rgba(245,158,11,0.08)' },
      { action:'archive', label:'Archive', icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>, color:'#6b7280', hover:'rgba(107,114,128,0.08)' },
      { action:'delete',  label:'Delete',  icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>, color:'#ef4444', hover:'rgba(239,68,68,0.08)' },
    );
  }

  const dropdownPortal = open && typeof document !== 'undefined' ? createPortal(
    <div
      ref={menuRef}
      onClick={e => e.stopPropagation()}
      style={{ position:'fixed', top:menuPos.top, right:menuPos.right, zIndex:2147483647, background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 8px 28px rgba(0,0,0,0.35)', minWidth:148, overflow:'hidden', animation:'chMenuIn 0.14s cubic-bezier(.34,1.4,.64,1)' }}
    >
      {menuItems.map((item, idx) => {
        const isRunning = loading === item.label;
        const isLast    = idx === menuItems.length - 1;
        return (
          <button key={item.action} onClick={() => handleMenuClick(item.action, item.label)} disabled={!!loading} style={{ display:'flex', alignItems:'center', gap:'0.5rem', width:'100%', padding:'0.6rem 0.85rem', background:'transparent', border:'none', borderBottom: !isLast?'1px solid rgba(255,255,255,0.06)':'none', fontFamily:'var(--font-body)', fontSize:'0.82rem', fontWeight:600, color: isRunning?'var(--text-muted)':item.color, cursor: loading?'not-allowed':'pointer', textAlign:'left', transition:'background 0.12s', opacity: loading&&!isRunning?0.45:1 }}
            onMouseEnter={e => { if (!loading) e.currentTarget.style.background = item.hover; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ display:'flex', alignItems:'center', flexShrink:0 }}>
              {isRunning ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation:'chSpin 0.7s linear infinite' }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg> : item.icon}
            </span>
            {isRunning ? `${item.label.replace(/e$/, '')}ing…` : item.label}
          </button>
        );
      })}
      {menuError && (
        <div style={{ padding:'0.45rem 0.85rem', background:'rgba(239,68,68,0.08)', borderTop:'1px solid rgba(239,68,68,0.2)', fontFamily:'var(--font-body)', fontSize:'0.7rem', fontWeight:600, color:'#ef4444', lineHeight:1.35 }}>
          {menuError}
        </div>
      )}
      <style>{`
        @keyframes chMenuIn { from { opacity:0; transform:scale(0.93) translateY(-4px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes chSpin   { to { transform:rotate(360deg); } }
      `}</style>
    </div>,
    document.body
  ) : null;

  return (
    <>
      {confirmDelete && (
        <ChallengeDeleteConfirmModal
          challenge={challenge}
          loading={loading === 'Delete'}
          onConfirm={() => run('delete', 'Delete')}
          onCancel={() => { setConfirmDelete(false); setMenuError(null); }}
        />
      )}
      <button
        ref={triggerRef}
        onClick={openMenu}
        aria-label="Challenge options"
        style={{ display:'grid', placeItems:'center', width:28, height:28, borderRadius:'50%', background: open?'rgba(0,0,0,0.55)':'rgba(0,0,0,0.35)', border:'1.5px solid rgba(255,255,255,0.25)', cursor:'pointer', color:'#fff', backdropFilter:'blur(4px)', transition:'background 0.15s' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.6"/>
          <circle cx="12" cy="12" r="1.6"/>
          <circle cx="12" cy="19" r="1.6"/>
        </svg>
      </button>
      {dropdownPortal}
    </>
  );
}

// ── Status badge config ───────────────────────────────────────────────────────
const STATUS_BADGE = {
  active:   { label: '● Active',    bg: 'rgba(34,197,94,0.9)'    },
  upcoming: { label: '◷ Upcoming',  bg: 'rgba(99,102,241,0.9)'   },
  ended:    { label: '○ Ended',     bg: 'rgba(107,114,128,0.85)' },
  paused:   { label: '‖ Paused',    bg: 'rgba(245,158,11,0.9)'   },
  archived: { label: '⬜ Archived', bg: 'rgba(107,114,128,0.85)' },
  draft:    { label: '✎ Draft',     bg: 'rgba(167,139,250,0.9)'  },
};

// ── Single Challenge Card ─────────────────────────────────────────────────────
function ChallengeCard({
  challenge, userCampus, campusId,
  onSubmit, currentUser, onChallengeUpdated,
  onCardClick,
}) {
  const [hovered,        setHovered]        = useState(false);
  const [localChallenge, setLocalChallenge] = useState(challenge);
  const [editOpen,       setEditOpen]       = useState(false);

  useEffect(() => { setLocalChallenge(challenge); }, [challenge]);

  const isSuperAdmin = isAdminEmail(currentUser?.email ?? '');

  const timeStatus = getChallengeTimeStatus(localChallenge);
  const isPaused   = timeStatus === 'paused';
  const isArchived = timeStatus === 'archived';
  const isDraft    = timeStatus === 'draft';
  const isActive   = timeStatus === 'active';

  const normalise = (s) => (s ?? '').trim().toLowerCase();
  const userIsOnThisCampus = normalise(userCampus) === normalise(campusId);

  const canSubmit = !isSuperAdmin && userIsOnThisCampus && isActive && !isPaused;

  const daysLeft  = getDaysLeft(localChallenge.endDate);
  const diffStyle = DIFFICULTY_COLOR[localChallenge.difficulty] || { bg: 'rgba(255,255,255,0.08)', text: 'var(--text-muted)' };
  const badge     = STATUS_BADGE[timeStatus] ?? STATUS_BADGE.active;

  const handleUpdated = useCallback((id, action) => {
    const statusMap = { pause: 'paused', resume: undefined, archive: 'archived', unarchive: undefined };
    if (action === 'delete') { onChallengeUpdated?.(id, action); return; }
    const newStatus = statusMap[action];
    setLocalChallenge(prev => ({ ...prev, status: newStatus }));
    onChallengeUpdated?.(id, action);
  }, [onChallengeUpdated]);

  const handleSaved = useCallback((updated) => {
    setLocalChallenge(updated);
    onChallengeUpdated?.(updated.id, 'edit', updated);
  }, [onChallengeUpdated]);

  const handleCardClick = (e) => {
    if (e.target.closest('[data-settings-menu]')) return;
    onCardClick?.(localChallenge);
  };

  return (
    <>
      {editOpen && (
        <EditChallengeModal
          challenge={localChallenge}
          currentUser={currentUser}
          onClose={() => setEditOpen(false)}
          onSaved={handleSaved}
        />
      )}

      <div
        onClick={handleCardClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{ position:'relative', borderRadius:'var(--radius-lg)', overflow:'hidden', border:`1.5px solid ${isDraft?'rgba(167,139,250,0.4)':'var(--card-border, rgba(255,255,255,0.08))'}`, background:'var(--card-bg)', cursor:'pointer', transition:'transform 0.18s cubic-bezier(.34,1.4,.64,1), box-shadow 0.18s', transform: hovered?'translateY(-3px)':'translateY(0)', boxShadow: hovered?'var(--card-shadow-hover, 0 12px 40px rgba(0,0,0,0.3))':'var(--card-shadow, 0 2px 8px rgba(0,0,0,0.12))', opacity: isArchived?0.65:1, display:'flex', flexDirection:'column', height:'100%' }}
      >
        {/* Cover image / hero */}
        <div style={{ position:'relative', width:'100%', aspectRatio:'16/9', background:'#0a1628', overflow:'hidden', flexShrink:0 }}>
          {localChallenge.coverImage?.url ? (
            <img src={localChallenge.coverImage.url} alt={localChallenge.name} style={{ width:'100%', height:'100%', objectFit:'cover', display:'block', filter: isDraft||isPaused||isArchived?'brightness(0.55) grayscale(25%)': hovered?'brightness(0.85)':'brightness(0.75)', transition:'filter 0.25s' }} />
          ) : (
            <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" style={{ width:'100%', height:'100%', display:'block' }}>
              <defs><linearGradient id={`cg-sky-${localChallenge.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1a3a5c"/><stop offset="100%" stopColor="#0f2035"/></linearGradient></defs>
              <rect width="320" height="180" fill={`url(#cg-sky-${localChallenge.id})`}/>
              <ellipse cx="60" cy="55" rx="45" ry="22" fill="rgba(255,255,255,0.04)"/>
              <ellipse cx="240" cy="38" rx="55" ry="18" fill="rgba(255,255,255,0.03)"/>
              <path d="M-5,110 Q80,70 160,95 Q240,120 325,80 L325,180 L-5,180 Z" fill="rgba(34,197,94,0.07)"/>
              <path d="M-5,130 Q90,90 170,115 Q250,140 325,100 L325,180 L-5,180 Z" fill="rgba(20,83,45,0.45)"/>
            </svg>
          )}
          <div style={{ position:'absolute', inset:0, background:'linear-gradient(to bottom, rgba(0,0,0,0.05) 40%, rgba(0,0,0,0.55) 100%)' }} />

          {/* Status badge */}
          <div style={{ position:'absolute', top:'0.55rem', left:'0.6rem', display:'flex', gap:'0.3rem', alignItems:'center' }}>
            <span style={{ fontFamily:'var(--font-body)', fontSize:'0.6rem', fontWeight:700, background:badge.bg, color:'#fff', padding:'0.18rem 0.55rem', borderRadius:'var(--radius-pill)', backdropFilter:'blur(4px)', letterSpacing:'0.04em' }}>{badge.label}</span>
            {localChallenge.difficulty && (
              <span style={{ fontFamily:'var(--font-body)', fontSize:'0.6rem', fontWeight:700, background:diffStyle.bg, color:diffStyle.text, padding:'0.18rem 0.55rem', borderRadius:'var(--radius-pill)', backdropFilter:'blur(4px)' }}>{localChallenge.difficulty}</span>
            )}
          </div>

          {/* Settings menu — super-admins only */}
          {isSuperAdmin && (
            <div data-settings-menu style={{ position:'absolute', top:'0.5rem', right:'0.5rem', zIndex:10 }}>
              <ChallengeSettingsMenu
                challenge={localChallenge}
                currentUser={currentUser}
                onUpdated={handleUpdated}
                onEditRequest={() => setEditOpen(true)}
              />
            </div>
          )}

          {/* Days left pill */}
          {daysLeft && !isArchived && !isDraft && (
            <div style={{ position:'absolute', bottom:'0.5rem', right:'0.6rem', fontFamily:'var(--font-body)', fontSize:'0.6rem', fontWeight:700, background:'rgba(0,0,0,0.6)', color:'#fff', padding:'0.15rem 0.5rem', borderRadius:'var(--radius-pill)', backdropFilter:'blur(4px)' }}>{daysLeft}</div>
          )}
        </div>

        {/* Card body */}
        <div style={{ padding:'0.75rem 0.9rem 0.85rem', display:'flex', flexDirection:'column', gap:'0.45rem', flex:1 }}>
          {localChallenge.type && (
            <p style={{ margin:0, fontFamily:'var(--font-body)', fontSize:'0.62rem', fontWeight:700, color:'var(--brand-primary)', textTransform:'uppercase', letterSpacing:'0.06em', lineHeight:1 }}>{localChallenge.type}</p>
          )}
          <h3 style={{ margin:0, fontFamily:'var(--font-display)', fontWeight:800, fontSize:'clamp(0.9rem, 1.6vw, 1.05rem)', color:'var(--text-primary)', lineHeight:1.25, letterSpacing:'-0.01em', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>
            {localChallenge.name || 'Untitled Challenge'}
          </h3>
          {localChallenge.description && (
            <p style={{ margin:0, fontFamily:'var(--font-body)', fontSize:'0.75rem', color:'var(--text-muted)', lineHeight:1.5, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{localChallenge.description}</p>
          )}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.4rem', marginTop:'auto', paddingTop:'0.35rem' }}>
            <div style={{ display:'flex', alignItems:'center', gap:'0.35rem' }}>
              {localChallenge.points != null && (
                <span style={{ fontFamily:'var(--font-body)', fontSize:'0.68rem', fontWeight:700, color:'var(--brand-primary)', background:'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border:'1px solid var(--brand-primary)', borderRadius:'var(--radius-pill)', padding:'0.15rem 0.55rem' }}>{localChallenge.points} CP</span>
              )}
              {localChallenge.frequency && (
                <span style={{ fontFamily:'var(--font-body)', fontSize:'0.62rem', fontWeight:600, color:'var(--text-muted)', background:'var(--surface-alt)', border:'1px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius:'var(--radius-pill)', padding:'0.15rem 0.5rem' }}>{localChallenge.frequency}</span>
              )}
            </div>
            <span style={{ fontFamily:'var(--font-body)', fontSize:'0.62rem', fontWeight:500, color:'var(--text-muted)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', maxWidth:100 }}>{formatDateRange(localChallenge.startDate, localChallenge.endDate)}</span>
          </div>

          {/* ── Submit Entry button ── */}
          {canSubmit && (
            <button
              onClick={(e) => { e.stopPropagation(); onSubmit?.(localChallenge); }}
              style={{
                marginTop: '0.4rem',
                width: '100%',
                padding: '0.5rem',
                background: 'var(--brand-primary)',
                border: '1.5px solid var(--brand-primary)',
                borderRadius: 'var(--radius-md)',
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontWeight: 700,
                fontSize: '0.82rem',
                color: 'var(--text-inverse)',
                transition: 'opacity 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              Submit Entry
            </button>
          )}
        </div>
      </div>
    </>
  );
}

// ── Campus Entry Detail Modal ─────────────────────────────────────────────────
function CampusEntryDetailModal({ entry, currentUser, onClose, onDeleted }) {
  const [closing,       setClosing]       = useState(false);
  const [activeImg,     setActiveImg]     = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const overlayRef = useRef(null);

  const isSuperAdmin = isAdminEmail(currentUser?.email ?? '');
  const postedAt     = useRelativeTime(entry.approvedAt ?? entry.createdAt ?? entry.submittedAtMs ?? null);

  // Collect all media: support both mediaItems[] (new shape) and mediaUrl (legacy)
  const mediaItems = entry.mediaItems?.length > 0
    ? entry.mediaItems
    : entry.mediaUrl
      ? [{ url: entry.mediaUrl, resourceType: 'image' }]
      : [];

  const authorName = entry.authorName
    ?? (entry.user
      ? `${entry.user.firstName ?? ''} ${entry.user.lastName ?? ''}`.trim() || 'Anonymous'
      : 'Anonymous');

  const authorPhoto = entry.authorPhoto ?? entry.user?.photoURL ?? null;

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose]);

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) handleClose();
  };

  // ── Delete with CP deduction ──────────────────────────────────────────────
  const handleDelete = async () => {
    setDeleting(true);
    try {
      // Snapshot the fields we need BEFORE deleting the document
      const entryId       = entry.id;
      const authorUid     = entry.user?.uid ?? null;
      const pointsAwarded = entry.pointsAwarded ?? 0;

      await deleteDoc(doc(db, 'challengeEntries', entryId));

      // Deduct CP only after the delete succeeds, and only if points were awarded
      if (authorUid && pointsAwarded > 0) {
        const result = await deductPoints(authorUid, 'CHALLENGE_SUBMISSION', pointsAwarded);
        if (!result.ok) {
          // Non-fatal: entry is already deleted — log and continue
          console.warn('[CampusEntryDetailModal] CP deduction failed:', result.error);
        }
      }

      onDeleted?.(entryId);
      handleClose();
    } catch (err) {
      console.error('[CampusEntryDetailModal] delete failed:', err);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const currentMedia = mediaItems[activeImg];
  const isVideo = currentMedia?.resourceType === 'video' || currentMedia?.mimeType?.startsWith('video/');

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {confirmDelete && (
        <DeleteConfirmModal
          title="Remove Entry?"
          body={
            <span>
              Remove this submission by{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{authorName}</strong>{' '}
              from the campus feed? Their contribution points will also be deducted. This cannot be undone.
            </span>
          }
          confirmLabel="Yes, Remove"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
          loading={deleting}
        />
      )}

      <div
        ref={overlayRef}
        onClick={handleOverlayClick}
        style={{
          position: 'fixed', inset: 0, zIndex: 99997,
          background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
          animation: closing ? 'cedmFadeOut 0.22s ease forwards' : 'cedmFadeIn 0.22s ease forwards',
        }}
      >
        <div
          style={{
            background: 'var(--card-bg)',
            border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
            borderRadius: 'var(--radius-xl)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.5)',
            width: '100%',
            maxWidth: 680,
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: closing
              ? 'cedmSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards'
              : 'cedmSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
          }}
        >
          {/* ── Header ── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0.9rem 1.1rem',
            borderBottom: '1px solid var(--card-border, rgba(255,255,255,0.07))',
            flexShrink: 0,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
              {/* Avatar */}
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                background: 'var(--surface-alt)',
                border: '2px solid var(--brand-primary)',
                overflow: 'hidden', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {authorPhoto ? (
                  <img src={authorPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                )}
              </div>

              <div style={{ minWidth: 0 }}>
                <p style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: '0.9rem', color: 'var(--text-primary)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {authorName}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {entry.challengeName && (
                    <span style={{
                      fontFamily: 'var(--font-body)', fontSize: '0.62rem', fontWeight: 700,
                      color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em',
                    }}>
                      {entry.challengeName}
                    </span>
                  )}
                  {postedAt && (
                    <>
                      {entry.challengeName && <span style={{ color: 'var(--text-muted)', fontSize: '0.6rem' }}>·</span>}
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                        {postedAt}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
              {/* Delete — admins only */}
              {isSuperAdmin && (
                <button
                  onClick={() => setConfirmDelete(true)}
                  title="Remove entry"
                  style={{
                    width: 30, height: 30, borderRadius: '50%',
                    background: 'transparent',
                    border: '1px solid rgba(239,68,68,0.35)',
                    cursor: 'pointer', display: 'grid', placeItems: 'center',
                    color: '#ef4444', transition: 'background 0.15s, opacity 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                  </svg>
                </button>
              )}

              {/* Close */}
              <button
                onClick={handleClose}
                style={{
                  width: 30, height: 30, borderRadius: '50%',
                  background: 'var(--surface-alt)',
                  border: '1.5px solid var(--card-border, rgba(255,255,255,0.1))',
                  cursor: 'pointer', display: 'grid', placeItems: 'center',
                  color: 'var(--text-muted)', transition: 'background 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--surface-alt)'}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>

          {/* ── Scrollable body ── */}
          <div style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'thin' }}>

            {/* Media viewer */}
            {mediaItems.length > 0 && (
              <div style={{ position: 'relative', width: '100%', background: '#000', flexShrink: 0 }}>
                {isVideo ? (
                  <video
                    key={currentMedia.url}
                    src={currentMedia.url}
                    controls
                    style={{ width: '100%', maxHeight: 420, display: 'block', objectFit: 'contain' }}
                  />
                ) : (
                  <img
                    src={currentMedia.url}
                    alt="Entry media"
                    style={{
                      width: '100%',
                      maxHeight: 480,
                      objectFit: 'contain',
                      display: 'block',
                    }}
                  />
                )}

                {/* Thumbnail strip */}
                {mediaItems.length > 1 && (
                  <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    padding: '0.5rem 0.75rem',
                    background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)',
                    display: 'flex', gap: '0.4rem', justifyContent: 'center',
                    overflowX: 'auto', scrollbarWidth: 'none',
                  }}>
                    {mediaItems.map((m, i) => {
                      const isVid = m.resourceType === 'video' || m.mimeType?.startsWith('video/');
                      return (
                        <button
                          key={i}
                          onClick={() => setActiveImg(i)}
                          style={{
                            flexShrink: 0,
                            width: 48, height: 48,
                            borderRadius: 'var(--radius-sm)',
                            border: `2px solid ${i === activeImg ? 'var(--brand-primary)' : 'rgba(255,255,255,0.25)'}`,
                            overflow: 'hidden', cursor: 'pointer', padding: 0,
                            background: '#111',
                            transition: 'border-color 0.15s',
                            position: 'relative',
                          }}
                        >
                          {isVid ? (
                            <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.07)' }}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="2" strokeLinecap="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                            </div>
                          ) : (
                            <img src={m.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Prev / Next arrows */}
                {mediaItems.length > 1 && (
                  <>
                    {activeImg > 0 && (
                      <button
                        onClick={() => setActiveImg(i => i - 1)}
                        style={{
                          position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)',
                          width: 32, height: 32, borderRadius: '50%',
                          background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.2)',
                          cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#fff',
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
                      </button>
                    )}
                    {activeImg < mediaItems.length - 1 && (
                      <button
                        onClick={() => setActiveImg(i => i + 1)}
                        style={{
                          position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)',
                          width: 32, height: 32, borderRadius: '50%',
                          background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.2)',
                          cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#fff',
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Caption & meta */}
            <div style={{ padding: '1rem 1.25rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {entry.caption ? (
                <p style={{
                  margin: 0,
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.9rem',
                  color: 'var(--text-primary)',
                  lineHeight: 1.7,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}>
                  {entry.caption}
                </p>
              ) : (
                <p style={{
                  margin: 0,
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.85rem',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                }}>
                  No caption provided.
                </p>
              )}

              {/* SDG tags */}
              {entry.tags?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                  {entry.tags.map(tag => (
                    <span
                      key={tag}
                      style={{
                        fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700,
                        color: 'var(--brand-primary)',
                        background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)',
                        border: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.3)',
                        borderRadius: 'var(--radius-pill)',
                        padding: '0.2rem 0.55rem',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Points awarded */}
              {entry.pointsAwarded != null && entry.pointsAwarded > 0 && (
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                  background: 'rgba(var(--brand-primary-rgb,77,184,154),0.08)',
                  border: '1px solid var(--brand-primary)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.5rem 0.8rem',
                  alignSelf: 'flex-start',
                }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                  </svg>
                  <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: 'var(--brand-primary)' }}>
                    {entry.pointsAwarded} CP awarded
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <style>{`
          @keyframes cedmFadeIn   { from { opacity: 0; } to { opacity: 1; } }
          @keyframes cedmFadeOut  { from { opacity: 1; } to { opacity: 0; } }
          @keyframes cedmSlideIn  { from { opacity: 0; transform: scale(0.95) translateY(18px); } to { opacity: 1; transform: scale(1) translateY(0); } }
          @keyframes cedmSlideOut { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(12px); } }
        `}</style>
      </div>
    </>,
    document.body
  );
}

// ── Campus Entry Card (approved submission) ───────────────────────────────────
function CampusEntryCard({ entry, currentUser, campusId }) {
  const [hovered,       setHovered]       = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const [deleted,       setDeleted]       = useState(false);
  const [detailOpen,    setDetailOpen]    = useState(false);

  const [localEntry, setLocalEntry] = useState(entry);

  const postedAt = useRelativeTime(localEntry.approvedAt ?? localEntry.createdAt ?? localEntry.submittedAtMs ?? null);

  const isSuperAdmin = isAdminEmail(currentUser?.email ?? '');

  // ── Delete with CP deduction ──────────────────────────────────────────────
  const handleDelete = async () => {
    setDeleting(true);
    try {
      // Snapshot the fields we need BEFORE any state change
      const entryId       = localEntry.id;
      const authorUid     = localEntry.user?.uid ?? null;
      const pointsAwarded = localEntry.pointsAwarded ?? 0;

      await deleteDoc(doc(db, 'challengeEntries', entryId));

      // Deduct CP only after the delete succeeds, and only if points were awarded
      if (authorUid && pointsAwarded > 0) {
        const result = await deductPoints(authorUid, 'CHALLENGE_SUBMISSION', pointsAwarded);
        if (!result.ok) {
          // Non-fatal: entry is already deleted — log and continue
          console.warn('[CampusEntryCard] CP deduction failed:', result.error);
        }
      }

      setDeleted(true);
    } catch (err) {
      console.error('[CampusEntryCard] delete failed:', err);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (deleted) return null;

  // Resolve the preview image
  const previewUrl = localEntry.mediaUrl
    ?? localEntry.mediaItems?.[0]?.url
    ?? null;

  const authorName = localEntry.authorName
    ?? (localEntry.user
      ? `${localEntry.user.firstName ?? ''} ${localEntry.user.lastName ?? ''}`.trim() || 'Anonymous'
      : 'Anonymous');

  const authorPhoto = localEntry.authorPhoto ?? localEntry.user?.photoURL ?? null;

  return (
    <>
      {confirmDelete && (
        <DeleteConfirmModal
          title="Remove Entry?"
          body={
            <span>
              Remove this submission by{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{authorName}</strong>{' '}
              from the campus feed? Their contribution points will also be deducted. This cannot be undone.
            </span>
          }
          confirmLabel="Yes, Remove"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
          loading={deleting}
        />
      )}

      {detailOpen && (
        <CampusEntryDetailModal
          entry={localEntry}
          currentUser={currentUser}
          onClose={() => setDetailOpen(false)}
          onDeleted={() => setDeleted(true)}
        />
      )}

      <div
        onClick={() => setDetailOpen(true)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          borderRadius: 'var(--radius-lg)', overflow: 'hidden',
          border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))',
          background: 'var(--card-bg)',
          transition: 'transform 0.15s, box-shadow 0.15s',
          transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
          boxShadow: hovered
            ? 'var(--card-shadow-hover, 0 12px 40px rgba(0,0,0,0.3))'
            : 'var(--card-shadow, 0 2px 8px rgba(0,0,0,0.12))',
          display: 'flex', flexDirection: 'column',
          position: 'relative', height: '100%',
          cursor: 'pointer',
        }}
      >
        {previewUrl && (
          <div style={{ width: '100%', aspectRatio: '4/3', overflow: 'hidden', background: '#000', flexShrink: 0 }}>
            <img
              src={previewUrl}
              alt="Entry"
              style={{
                width: '100%', height: '100%', objectFit: 'cover', display: 'block',
                transition: 'transform 0.25s',
                transform: hovered ? 'scale(1.03)' : 'scale(1)',
              }}
            />
          </div>
        )}

        <div style={{ padding: '0.75rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{
              width: 26, height: 26, borderRadius: '50%',
              background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)',
              overflow: 'hidden', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {authorPhoto ? (
                <img src={authorPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{
                margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700,
                fontSize: '0.75rem', color: 'var(--text-primary)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {authorName}
              </p>
              {postedAt && (
                <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                  {postedAt}
                </p>
              )}
            </div>

            {/* ── Delete button — super-admins only ── */}
            {isSuperAdmin && (
              <button
                onClick={(e) => { e.stopPropagation(); setConfirmDelete(true); }}
                title="Remove entry"
                style={{
                  flexShrink: 0, width: 24, height: 24, borderRadius: '50%',
                  background: 'transparent', border: '1px solid rgba(239,68,68,0.3)',
                  cursor: 'pointer', display: 'grid', placeItems: 'center',
                  color: '#ef4444', opacity: 0.7,
                  transition: 'opacity 0.15s, background 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; }}
                onMouseLeave={e => { e.currentTarget.style.opacity = '0.7'; e.currentTarget.style.background = 'transparent'; }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                </svg>
              </button>
            )}
          </div>

          {localEntry.challengeName && (
            <span style={{
              fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700,
              color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.05em',
            }}>
              {localEntry.challengeName}
            </span>
          )}

          {localEntry.caption && (
            <p style={{
              margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.78rem',
              color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.55,
              display: '-webkit-box', WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {localEntry.caption}
            </p>
          )}

          {localEntry.caption?.length > 120 && (
            <span style={{
              fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600,
              color: 'var(--brand-primary)', opacity: 0.8,
            }}>
              Tap to read more
            </span>
          )}

          {localEntry.tags?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.2rem' }}>
              {localEntry.tags.slice(0, 3).map(tag => (
                <span key={tag} style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 600,
                  color: 'var(--brand-primary)',
                  background: 'rgba(var(--brand-primary-rgb,77,184,154),0.08)',
                  border: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.25)',
                  borderRadius: 'var(--radius-pill)', padding: '0.1rem 0.4rem',
                }}>
                  {tag}
                </span>
              ))}
              {localEntry.tags.length > 3 && (
                <span style={{
                  fontFamily: 'var(--font-body)', fontSize: '0.58rem',
                  fontWeight: 600, color: 'var(--text-muted)', padding: '0.1rem 0.2rem',
                }}>
                  +{localEntry.tags.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ── Section Header ────────────────────────────────────────────────────────────
function SectionHeader({ icon, title, count, action }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'1rem' }}>
      <div style={{ width:32, height:32, borderRadius:'var(--radius-sm)', background:'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border:'1.5px solid var(--brand-primary)', display:'grid', placeItems:'center', flexShrink:0 }}>{icon}</div>
      <h3 style={{ margin:0, fontFamily:'var(--font-display)', fontWeight:800, fontSize:'1rem', color:'var(--text-primary)', letterSpacing:'-0.01em', flex:1 }}>
        {title}
        {count != null && <span style={{ marginLeft:'0.45rem', fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:600, color:'var(--text-muted)' }}>({count})</span>}
      </h3>
      {action}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyState({ icon, title, body }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'3rem 1rem', gap:'0.6rem', opacity:0.5 }}>
      {icon}
      <p style={{ margin:0, fontFamily:'var(--font-display)', fontWeight:700, fontSize:'0.9rem', color:'var(--text-primary)', textAlign:'center' }}>{title}</p>
      {body && <p style={{ margin:0, fontFamily:'var(--font-body)', fontSize:'0.78rem', color:'var(--text-muted)', textAlign:'center', maxWidth:'28ch', lineHeight:1.5 }}>{body}</p>}
    </div>
  );
}

// ── Horizontal Scroll Carousel ────────────────────────────────────────────────
function HorizontalCarousel({ children, cardWidth = 'clamp(240px, 72vw, 300px)' }) {
  return (
    <div
      className="cc-hscroll"
      style={{
        overflowX: 'auto',
        WebkitOverflowScrolling: 'touch',
        scrollbarWidth: 'none',
        msOverflowStyle: 'none',
        margin: '0 -1rem',
        padding: '0 1rem 0.75rem',
      }}
    >
      <div style={{ display: 'flex', gap: '1rem', width: 'max-content' }}>
        {Array.isArray(children)
          ? children.map((child, i) => (
              <div key={i} style={{ width: cardWidth, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
                {child}
              </div>
            ))
          : <div style={{ width: cardWidth, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>{children}</div>
        }
      </div>
    </div>
  );
}

// ── Main Campus Container ─────────────────────────────────────────────────────
export default function CampusContainer({
  campusId,
  challenges = [],
  onChallengeUpdated,
  onPublishDraft,
  showDrafts = false,
}) {
  const currentUser  = useCurrentUser();
  const isSuperAdmin = isAdminEmail(currentUser?.email ?? '');

  const userCampus =
    currentUser?.campusId ??
    currentUser?.campus   ??
    currentUser?.campusID ??
    null;

  const [entries,        setEntries]        = useState([]);
  const [entriesLoading, setEntriesLoading] = useState(true);

  useEffect(() => {
    if (!campusId) return;
    setEntriesLoading(true);

    const unsub = subscribeToCampusEntries(
      campusId,
      ({ entries: incoming }) => {
        setEntries(Array.isArray(incoming) ? incoming : []);
        setEntriesLoading(false);
      },
      (err) => {
        console.error('[CampusContainer] entries error:', err);
        setEntriesLoading(false);
      }
    );
    return () => unsub?.();
  }, [campusId]);

  const [localChallenges, setLocalChallenges] = useState(challenges);
  useEffect(() => { setLocalChallenges(challenges); }, [challenges]);

  const handleChallengeUpdated = useCallback((id, action, updatedData) => {
    if (action === 'delete') {
      setLocalChallenges(prev => prev.filter(c => c.id !== id));
    } else if (action === 'edit' && updatedData) {
      setLocalChallenges(prev => prev.map(c => c.id === id ? { ...c, ...updatedData } : c));
    } else if (action === 'publish_draft') {
      setLocalChallenges(prev => prev.map(c => c.id === id ? { ...c, status: undefined } : c));
    } else {
      const statusMap = { pause:'paused', resume:undefined, archive:'archived', unarchive:undefined };
      if (action in statusMap) {
        setLocalChallenges(prev => prev.map(c => c.id === id ? { ...c, status: statusMap[action] } : c));
      }
    }
    onChallengeUpdated?.(id, action, updatedData);
  }, [onChallengeUpdated]);

  const [submitTarget,     setSubmitTarget]     = useState(null);
  const [detailsChallenge, setDetailsChallenge] = useState(null);

  // ── Auto-open challenge from ?challenge= URL param (QR code deep-link) ──
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const challengeId = new URLSearchParams(window.location.search).get('challenge');
    if (!challengeId || localChallenges.length === 0) return;
    const target = localChallenges.find(c => c.id === challengeId);
    if (target) {
      setDetailsChallenge(target);
      const url = new URL(window.location.href);
      url.searchParams.delete('challenge');
      window.history.replaceState({}, '', url.toString());
    }
  }, [localChallenges]);

  const visibleChallenges = localChallenges.filter(c => {
    const ts = getChallengeTimeStatus(c);
    if (ts === 'draft')    return isSuperAdmin && showDrafts;
    if (ts === 'archived') return isSuperAdmin;
    if (ts === 'ended')    return isSuperAdmin;
    return true;
  });

  const activeChallengeIds = new Set(
    localChallenges
      .filter(c => getChallengeTimeStatus(c) === 'active')
      .map(c => c.id)
  );

  const visibleEntries = isSuperAdmin
    ? entries
    : entries.filter(e => activeChallengeIds.has(e.challengeId));

  const statusOrder = { active:0, upcoming:1, paused:2, ended:3, archived:4, draft:5 };
  const sortedChallenges = [...visibleChallenges].sort((a, b) => {
    const sa = statusOrder[getChallengeTimeStatus(a)] ?? 99;
    const sb = statusOrder[getChallengeTimeStatus(b)] ?? 99;
    return sa - sb;
  });

  const draftChallenges = sortedChallenges.filter(c => getChallengeTimeStatus(c) === 'draft');
  const liveChallenges  = sortedChallenges.filter(c => getChallengeTimeStatus(c) !== 'draft');

  const handlePublishDraftFromModal = useCallback(async (challengeId) => {
    const result = await onPublishDraft?.(challengeId);
    if (!result?.error) handleChallengeUpdated(challengeId, 'publish_draft');
    return result;
  }, [onPublishDraft, handleChallengeUpdated]);

  return (
    <>
      {/* Global carousel scrollbar-hide rule */}
      <style>{`
        .cc-hscroll::-webkit-scrollbar { display: none; }
        @keyframes ccFeedSpin { to { transform: rotate(360deg); } }
      `}</style>

      {submitTarget && (
        <EntryChallengeModal
          challenge={submitTarget}
          campusId={campusId}
          currentUser={currentUser}
          onClose={() => setSubmitTarget(null)}
        />
      )}

      {detailsChallenge && (
        <ChallengeDetailsModal
          challenge={detailsChallenge}
          campusId={campusId}
          currentUser={currentUser}
          userCampus={userCampus}
          onClose={() => setDetailsChallenge(null)}
          onSubmit={(c) => { setDetailsChallenge(null); setSubmitTarget(c); }}
          onPublishDraft={handlePublishDraftFromModal}
          onChallengeUpdated={(id, action, data) => {
            handleChallengeUpdated(id, action, data);
            if (action === 'publish_draft') setDetailsChallenge(prev => prev ? { ...prev, status: undefined } : prev);
          }}
        />
      )}

      <div style={{ display:'flex', flexDirection:'column', gap:'2.5rem' }}>
        <CampusWelcomeCard campusId={campusId} />

        {/* Draft Challenges — horizontal carousel */}
        {isSuperAdmin && showDrafts && draftChallenges.length > 0 && (
          <section>
            <SectionHeader
              icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>}
              title="Draft Challenges"
              count={draftChallenges.length}
            />
            <HorizontalCarousel>
              {draftChallenges.map(c => (
                <ChallengeCard key={c.id} challenge={c} campusId={campusId} userCampus={userCampus} currentUser={currentUser} onSubmit={setSubmitTarget} onChallengeUpdated={handleChallengeUpdated} onCardClick={setDetailsChallenge} />
              ))}
            </HorizontalCarousel>
          </section>
        )}

        {/* Live Challenges — horizontal carousel */}
        <section>
          <SectionHeader
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>}
            title="Campus Challenges"
            count={liveChallenges.length}
          />
          {liveChallenges.length === 0 ? (
            <EmptyState icon={<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M8 15s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>} title="No challenges yet" body="Check back soon — new challenges will appear here." />
          ) : (
            <HorizontalCarousel>
              {liveChallenges.map(c => (
                <ChallengeCard key={c.id} challenge={c} campusId={campusId} userCampus={userCampus} currentUser={currentUser} onSubmit={setSubmitTarget} onChallengeUpdated={handleChallengeUpdated} onCardClick={setDetailsChallenge} />
              ))}
            </HorizontalCarousel>
          )}
        </section>

        {/* Campus Feed — horizontal carousel */}
        <section>
          <SectionHeader
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>}
            title="Campus Feed"
            count={visibleEntries.length > 0 ? visibleEntries.length : undefined}
          />

          {entriesLoading ? (
            <div style={{ display:'flex', justifyContent:'center', padding:'3rem 0' }}>
              <div style={{ width:28, height:28, border:'3px solid var(--card-border)', borderTopColor:'var(--brand-primary)', borderRadius:'50%', animation:'ccFeedSpin 0.75s linear infinite' }} />
            </div>
          ) : visibleEntries.length === 0 ? (
            <EmptyState icon={<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>} title="No entries yet" body="Approved student submissions will appear here." />
          ) : (
            <HorizontalCarousel cardWidth="clamp(220px, 68vw, 280px)">
              {visibleEntries.map(entry => (
                <CampusEntryCard key={entry.id} entry={entry} campusId={campusId} currentUser={currentUser} />
              ))}
            </HorizontalCarousel>
          )}
        </section>
      </div>
    </>
  );
}