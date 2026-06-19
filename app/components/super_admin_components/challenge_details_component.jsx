'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  pauseChallenge,
  resumeChallenge,
  archiveChallenge,
  unarchiveChallenge,
  deleteChallenge,
  updateChallengeDetails,
} from '@/app/utils/challenge_settings';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatDateRange(start, end) {
  if (!start && !end) return 'No dates set';
  const opts = { month: 'long', day: 'numeric', year: 'numeric' };
  const s = start ? new Date(start).toLocaleDateString('en-US', opts) : '?';
  const e = end   ? new Date(end).toLocaleDateString('en-US', opts)   : '?';
  return `${s} – ${e}`;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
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

const STATUS_META = {
  active:   { label: 'Active',    color: '#22c55e',            bg: 'rgba(34,197,94,0.12)',    dot: '●' },
  upcoming: { label: 'Upcoming',  color: 'rgba(99,102,241,1)', bg: 'rgba(99,102,241,0.12)',   dot: '◷' },
  ended:    { label: 'Ended',     color: '#6b7280',            bg: 'rgba(107,114,128,0.12)',  dot: '○' },
  paused:   { label: 'Paused',    color: '#f59e0b',            bg: 'rgba(245,158,11,0.12)',   dot: '‖' },
  archived: { label: 'Archived',  color: '#6b7280',            bg: 'rgba(107,114,128,0.12)',  dot: '⬜' },
  draft:    { label: 'Draft',     color: '#a78bfa',            bg: 'rgba(167,139,250,0.12)',  dot: '✎' },
};

const DIFFICULTY_COLOR = {
  Easy:   { bg: 'rgba(34,197,94,0.15)',  text: '#22c55e', border: 'rgba(34,197,94,0.3)'  },
  Medium: { bg: 'rgba(251,191,36,0.15)', text: '#f59e0b', border: 'rgba(251,191,36,0.3)' },
  Hard:   { bg: 'rgba(239,68,68,0.15)',  text: '#ef4444', border: 'rgba(239,68,68,0.3)'  },
};

// ── QR Code Display ───────────────────────────────────────────────────────────
function QRCodeDisplay({ url, size = 180 }) {
  const [qrSrc, setQrSrc] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!url) return;
    const encoded = encodeURIComponent(url);
    const src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encoded}&bgcolor=ffffff&color=000000&margin=2&format=svg`;
    setQrSrc(src);
  }, [url, size]);

  if (!url) return (
    <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)', border: '1.5px dashed var(--card-border)' }}>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>No URL</span>
    </div>
  );

  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      {qrSrc && !error ? (
        <img src={qrSrc} alt="QR Code" width={size} height={size} onError={() => setError(true)} style={{ borderRadius: 'var(--radius-md)', display: 'block', background: '#fff' }} />
      ) : error ? (
        <div style={{ width: size, height: size, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)', gap: '0.35rem' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', color: 'var(--text-muted)' }}>QR unavailable</span>
        </div>
      ) : (
        <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ width: 20, height: 20, border: '2.5px solid var(--card-border)', borderTopColor: 'var(--brand-primary)', borderRadius: '50%', animation: 'cdSpin 0.7s linear infinite' }} />
        </div>
      )}
    </div>
  );
}

// ── Info Row ──────────────────────────────────────────────────────────────────
function InfoRow({ icon, label, value, valueStyle }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
      <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 'var(--radius-sm)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.2)', display: 'grid', placeItems: 'center' }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</p>
        <p style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 500, lineHeight: 1.5, ...valueStyle }}>{value}</p>
      </div>
    </div>
  );
}

// ── Publish Draft Confirm ─────────────────────────────────────────────────────
function PublishDraftConfirm({ challenge, onConfirm, onCancel, loading }) {
  const handleBackdrop = (e) => { if (e.target === e.currentTarget) onCancel(); };
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onCancel]);

  return createPortal(
    <div onClick={handleBackdrop} style={{ position: 'fixed', inset: 0, zIndex: 2147483647, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', animation: 'cdFadeIn 0.15s ease' }}>
      <div style={{ background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-lg)', boxShadow: '0 24px 64px rgba(0,0,0,0.4)', padding: '1.75rem 2rem', maxWidth: 400, width: '100%', animation: 'cdSlideUp 0.18s cubic-bezier(.34,1.4,.64,1)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
          <div style={{ flexShrink: 0, width: 40, height: 40, borderRadius: '50%', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.12)', border: '1.5px solid var(--brand-primary)', display: 'grid', placeItems: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 19-7z"/>
            </svg>
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>Publish Draft?</p>
            <p style={{ margin: '0.3rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              "<strong style={{ color: 'var(--text-primary)' }}>{challenge.name}</strong>" will go live in the campus containers and become visible to students.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
          <button onClick={onCancel} disabled={loading} style={{ padding: '0.5rem 1.1rem', background: 'var(--surface-alt)', border: '1.5px solid var(--card-border)', borderRadius: 'var(--radius-pill)', fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.5 : 1 }}>Cancel</button>
          <button onClick={onConfirm} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1.25rem', background: loading ? 'rgba(var(--brand-primary-rgb,77,184,154),0.6)' : 'var(--brand-primary)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-inverse)', cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'cdSpin 0.7s linear infinite' }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>}
            {loading ? 'Publishing…' : 'Yes, Publish'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ── Edit Challenge Modal (self-contained) ─────────────────────────────────────
const SDG_TAGS = [
  '#NoPoverty','#ZeroHunger','#GoodHealth','#QualityEducation',
  '#GenderEquality','#CleanWater','#AffordableEnergy','#DecentWork',
  '#Innovation','#ReducedInequalities','#SustainableCities','#ResponsibleConsumption',
  '#ClimateAction','#LifeBelowWater','#LifeOnLand','#PeaceAndJustice','#Partnerships',
];
const CHALLENGE_TYPE_GROUPS = [
  { label: 'Action-Based Challenges',   types: ['Volunteer Tasks','Eco Habits','Donation Drives','Community Help','Skill Sharing'] },
  { label: 'Content-Based Challenges',  types: ['Before & After','Photo Challenge','Video Challenge'] },
  { label: 'Engagement & Social',       types: ['Debate / Opinion','Quiz Challenge'] },
  { label: 'Goal-Oriented Challenges',  types: ['Creative & Innovation','Design Challenge','Recycling DIY','Writing Challenge'] },
  { label: 'Educational Challenges',    types: ["Book / Article Reflection","Explain Like I'm 5 (ELI5)"] },
];
const DIFFICULTY_OPTS = ['Easy','Medium','Hard'];
const FREQUENCY_OPTS  = ['1x','3x','5x','7x'];

function getDaysInMonth(y,m){ return new Date(y,m+1,0).getDate(); }
function getFirstDayOfMonth(y,m){ return new Date(y,m,1).getDay(); }
function formatDateDisp(d){ if(!d) return null; return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}); }
function formatTimeDisp(d){ if(!d) return null; return d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}); }

function generateTimeSlots() {
  const slots = [];
  for (let i=0;i<48;i++){
    const total=i*30, h24=Math.floor(total/60), min=total%60;
    const ampm=h24<12?'AM':'PM', h12=h24===0?12:h24>12?h24-12:h24;
    slots.push({ label:`${h12}:${String(min).padStart(2,'0')} ${ampm}`, hour24:h24, minute:min });
  }
  return slots;
}
const TIME_SLOTS = generateTimeSlots();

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
  const prevM = () => { if (viewMonth===0){setViewMonth(11);setViewYear(y=>y-1);}else setViewMonth(m=>m-1); };
  const nextM = () => { if (viewMonth===11){setViewMonth(0);setViewYear(y=>y+1);}else setViewMonth(m=>m+1); };
  const selectDay = (day) => {
    const base = value || new Date();
    onChange(new Date(viewYear, viewMonth, day, base.getHours(), base.getMinutes()));
    onClose();
  };
  return (
    <div ref={ref} style={{ background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 16px 48px rgba(0,0,0,0.35)', padding:'0.85rem', width:260, userSelect:'none', ...extraStyle }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'0.5rem' }}>
        <button onClick={prevM} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--brand-primary)', fontSize:'1.2rem', padding:'4px 10px' }}>‹</button>
        <span style={{ fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.85rem', color:'var(--text-primary)' }}>{MONTHS[viewMonth]} {viewYear}</span>
        <button onClick={nextM} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--brand-primary)', fontSize:'1.2rem', padding:'4px 10px' }}>›</button>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', marginBottom:'0.25rem' }}>
        {DAYS.map(d=><div key={d} style={{ display:'grid', placeItems:'center', fontFamily:'var(--font-body)', fontSize:'0.65rem', fontWeight:700, color:'var(--text-muted)', height:28 }}>{d}</div>)}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:'2px' }}>
        {Array.from({length:firstDay}).map((_,i)=><div key={`e${i}`}/>)}
        {Array.from({length:daysInMonth}).map((_,i)=>{
          const day=i+1;
          const cellDate=new Date(viewYear,viewMonth,day);
          const isDisabled=minDate&&cellDate<new Date(minDate.getFullYear(),minDate.getMonth(),minDate.getDate());
          const isSelected=value&&value.getDate()===day&&value.getMonth()===viewMonth&&value.getFullYear()===viewYear;
          const isToday=today.getDate()===day&&today.getMonth()===viewMonth&&today.getFullYear()===viewYear;
          return (
            <div key={day} style={{ display:'grid', placeItems:'center' }}>
              <div onClick={()=>!isDisabled&&selectDay(day)} style={{ width:34, height:34, borderRadius:'50%', display:'grid', placeItems:'center', fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:isSelected?700:400, cursor:isDisabled?'not-allowed':'pointer', background:isSelected?'var(--brand-primary)':'transparent', color:isDisabled?'var(--card-border)':isSelected?'var(--text-inverse)':isToday?'var(--brand-primary)':'var(--text-primary)', border:isToday&&!isSelected?'1.5px solid var(--brand-primary)':'1.5px solid transparent', opacity:isDisabled?0.4:1 }}>{day}</div>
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
  const selectedIndex = value ? TIME_SLOTS.findIndex(s=>s.hour24===value.getHours()&&s.minute===value.getMinutes()) : -1;
  useEffect(() => {
    const h = (e) => { if (ref.current&&!ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, [onClose]);
  useEffect(() => {
    if (listRef.current&&selectedIndex>=0) listRef.current.children[selectedIndex]?.scrollIntoView({block:'center'});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} style={{ background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 16px 48px rgba(0,0,0,0.35)', width:150, maxHeight:260, overflowY:'auto', scrollbarWidth:'none', userSelect:'none', ...extraStyle }}>
      <div ref={listRef}>
        {TIME_SLOTS.map((slot,i)=>{
          const isSel=i===selectedIndex;
          return (
            <button key={slot.label} onClick={()=>{onChange(slot);onClose();}} style={{ display:'block', width:'100%', padding:'0.55rem 0.85rem', background:isSel?'var(--brand-primary)':'transparent', border:'none', borderBottom:'1px solid rgba(0,0,0,0.06)', fontFamily:'var(--font-body)', fontWeight:isSel?700:500, fontSize:'0.85rem', color:isSel?'var(--text-inverse)':'var(--text-primary)', cursor:'pointer', textAlign:'left' }}>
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
  const [pickerPos,  setPickerPos]  = useState({top:0,left:0});
  const btnRefs = { sd:useRef(null), st:useRef(null), ed:useRef(null), et:useRef(null) };
  const openAt = (key) => {
    const ref = btnRefs[key];
    if (ref?.current){ const r=ref.current.getBoundingClientRect(); setPickerPos({top:r.bottom+6,left:r.left}); }
    setOpenPicker(prev=>prev===key?null:key);
  };
  const btnSty = (hasVal) => ({ display:'flex', alignItems:'center', justifyContent:'center', gap:'0.35rem', padding:'0.45rem 0.5rem', background:hasVal?'var(--brand-primary)':'var(--surface-alt)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-sm)', cursor:'pointer', fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color:hasVal?'var(--text-inverse)':'var(--text-muted)', whiteSpace:'nowrap', flex:1, minHeight:36 });
  const applySlot = (existing, slot) => { const b=existing?new Date(existing):new Date(); b.setHours(slot.hour24,slot.minute,0,0); return b; };
  return (
    <div style={{ border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', background:'var(--surface-alt)', padding:'0.65rem 0.75rem', display:'flex', flexDirection:'column', gap:'0.5rem' }}>
      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
        <div style={{ width:10, height:10, borderRadius:'50%', background:'var(--brand-primary)', flexShrink:0 }}/>
        <span style={{ fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color:'var(--text-primary)', width:32, flexShrink:0 }}>Start</span>
        <div style={{ display:'flex', gap:'0.3rem', flex:1 }}>
          <button ref={btnRefs.sd} style={btnSty(!!startDate)} onClick={()=>openAt('sd')}>{startDate?formatDateDisp(startDate):'Pick date'}</button>
          <button ref={btnRefs.st} style={{...btnSty(!!startDate),maxWidth:72}} onClick={()=>openAt('st')}>{startDate?formatTimeDisp(startDate):'Time'}</button>
        </div>
      </div>
      <div style={{ paddingLeft:'4px' }}><div style={{ width:0, height:10, borderLeft:'1.5px dashed var(--brand-primary)', opacity:0.4, marginLeft:'4px' }}/></div>
      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
        <div style={{ width:10, height:10, borderRadius:'50%', background:'transparent', border:'2px solid var(--brand-primary)', flexShrink:0 }}/>
        <span style={{ fontFamily:'var(--font-body)', fontSize:'0.72rem', fontWeight:700, color:'var(--text-primary)', width:32, flexShrink:0 }}>End</span>
        <div style={{ display:'flex', gap:'0.3rem', flex:1 }}>
          <button ref={btnRefs.ed} style={btnSty(!!endDate)} onClick={()=>openAt('ed')}>{endDate?formatDateDisp(endDate):'Pick date'}</button>
          <button ref={btnRefs.et} style={{...btnSty(!!endDate),maxWidth:72}} onClick={()=>openAt('et')}>{endDate?formatTimeDisp(endDate):'Time'}</button>
        </div>
      </div>
      {openPicker==='sd'&&createPortal(<EditCalendarPicker value={startDate} onChange={d=>{onStartChange(d);setOpenPicker(null);}} onClose={()=>setOpenPicker(null)} style={{position:'fixed',top:pickerPos.top,left:pickerPos.left,zIndex:2147483647}}/>,document.body)}
      {openPicker==='st'&&createPortal(<EditTimePicker value={startDate} onChange={slot=>{onStartChange(applySlot(startDate,slot));setOpenPicker(null);}} onClose={()=>setOpenPicker(null)} style={{position:'fixed',top:pickerPos.top,left:pickerPos.left,zIndex:2147483647}}/>,document.body)}
      {openPicker==='ed'&&createPortal(<EditCalendarPicker value={endDate} minDate={startDate} onChange={d=>{onEndChange(d);setOpenPicker(null);}} onClose={()=>setOpenPicker(null)} style={{position:'fixed',top:pickerPos.top,left:pickerPos.left,zIndex:2147483647}}/>,document.body)}
      {openPicker==='et'&&createPortal(<EditTimePicker value={endDate} onChange={slot=>{onEndChange(applySlot(endDate,slot));setOpenPicker(null);}} onClose={()=>setOpenPicker(null)} style={{position:'fixed',top:pickerPos.top,left:pickerPos.left,zIndex:2147483647}}/>,document.body)}
    </div>
  );
}

function EditTypeDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current&&!ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, []);
  const selectedGroup = value ? CHALLENGE_TYPE_GROUPS.find(g=>g.types.includes(value))?.label : null;
  return (
    <div ref={ref} style={{ position:'relative', flex:1 }}>
      <button onClick={()=>setOpen(p=>!p)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.6rem 0.75rem', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:value?700:500, fontSize:'0.82rem', color:value?'var(--text-primary)':'var(--text-muted)', minHeight:44, textAlign:'left' }}>
        <div style={{ display:'flex', flexDirection:'column', gap:'0.05rem', minWidth:0, marginRight:'0.35rem', overflow:'hidden' }}>
          {value?(<><span style={{ fontSize:'0.82rem', fontWeight:700, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{value}</span>{selectedGroup&&<span style={{ fontSize:'0.62rem', fontWeight:600, color:'var(--brand-primary)', textTransform:'uppercase', letterSpacing:'0.04em' }}>{selectedGroup}</span>}</>):<span>Challenge Type</span>}
        </div>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, transform:open?'rotate(180deg)':'none', transition:'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      {open&&(
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:9999, background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 8px 32px rgba(0,0,0,0.28)', overflow:'hidden', maxHeight:320, overflowY:'auto', scrollbarWidth:'thin' }}>
          {CHALLENGE_TYPE_GROUPS.map((group,gi)=>(
            <div key={group.label}>
              {gi>0&&<div style={{ height:1, background:'var(--brand-primary)', opacity:0.25 }}/>}
              <div style={{ padding:'0.5rem 0.75rem 0.3rem', background:'var(--surface-alt)', display:'flex', alignItems:'center', gap:'0.4rem' }}>
                <span style={{ fontFamily:'var(--font-body)', fontWeight:800, fontSize:'0.62rem', color:'var(--brand-primary)', textTransform:'uppercase', letterSpacing:'0.06em' }}>{group.label}</span>
                <div style={{ flex:1, height:1, background:'var(--brand-primary)', opacity:0.2 }}/>
              </div>
              {group.types.map(type=>{
                const isSel=value===type;
                return (
                  <button key={type} onClick={()=>{onChange(type);setOpen(false);}} style={{ display:'block', width:'100%', padding:'0.6rem 0.75rem 0.6rem 1.1rem', background:isSel?'rgba(var(--brand-primary-rgb,77,184,154),0.12)':'transparent', border:'none', borderBottom:'1px solid rgba(77,184,154,0.07)', fontFamily:'var(--font-body)', fontWeight:isSel?700:500, fontSize:'0.82rem', color:isSel?'var(--brand-primary)':'var(--text-primary)', cursor:'pointer', textAlign:'left', minHeight:40 }}>
                    {isSel&&<span style={{ marginRight:'0.45rem', color:'var(--brand-primary)' }}>✓</span>}{type}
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
    const h = (e) => { if (ref.current&&!ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, []);
  return (
    <div ref={ref} style={{ position:'relative', flex:1 }}>
      <button onClick={()=>setOpen(p=>!p)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.6rem 0.75rem', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:value?700:500, fontSize:'0.82rem', color:value?'var(--text-primary)':'var(--text-muted)', minHeight:44 }}>
        <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginRight:'0.35rem' }}>{value||placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0, transform:open?'rotate(180deg)':'none', transition:'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      {open&&(
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:9999, background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', boxShadow:'0 8px 24px rgba(0,0,0,0.22)', overflow:'hidden' }}>
          {options.map(opt=>(
            <button key={opt} onClick={()=>{onChange(opt);setOpen(false);}} style={{ display:'block', width:'100%', padding:'0.65rem 0.75rem', background:value===opt?'var(--surface-alt)':'transparent', border:'none', borderBottom:'1px solid var(--brand-primary)', fontFamily:'var(--font-body)', fontWeight:value===opt?700:500, fontSize:'0.82rem', color:value===opt?'var(--brand-primary)':'var(--text-primary)', cursor:'pointer', textAlign:'left', minHeight:44 }}>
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
    <button onClick={()=>onToggle(tag)} style={{ display:'inline-flex', alignItems:'center', padding:'0.3rem 0.7rem', background:selected?'var(--brand-primary)':'transparent', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-pill)', cursor:'pointer', flexShrink:0, fontFamily:'var(--font-body)', fontSize:'0.7rem', fontWeight:selected?700:600, color:selected?'var(--text-inverse)':'var(--text-secondary)', opacity:selected?1:0.6, minHeight:34 }}>
      {tag}
    </button>
  );
}

function EditCoverImage({ image, onImageChange, onClear }) {
  const inputRef = useRef(null);
  const handleFile = (e) => {
    const file=e.target.files?.[0]; e.target.value='';
    if(!file||!file.type.startsWith('image/')) return;
    onImageChange({url:URL.createObjectURL(file),file});
  };
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem' }}>
      <div onClick={()=>!image&&inputRef.current?.click()} style={{ position:'relative', width:'100%', aspectRatio:'4/3', borderRadius:'var(--radius-lg)', border:`2px ${image?'solid':'dashed'} var(--brand-primary)`, background:image?'#000':'var(--surface-alt)', overflow:'hidden', cursor:image?'default':'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <input ref={inputRef} type="file" accept="image/*" style={{ display:'none' }} onChange={handleFile}/>
        {image?(
          <>
            <img src={image.url} alt="cover" style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }}/>
            <div style={{ position:'absolute', bottom:'0.5rem', left:'50%', transform:'translateX(-50%)', display:'flex', gap:'0.4rem' }}>
              <button onClick={e=>{e.stopPropagation();inputRef.current?.click();}} style={{ padding:'0.35rem 0.75rem', background:'var(--brand-primary)', border:'none', borderRadius:'var(--radius-pill)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'var(--text-inverse)' }}>Replace</button>
              <button onClick={e=>{e.stopPropagation();onClear();}} style={{ padding:'0.35rem 0.75rem', background:'rgba(239,68,68,0.9)', border:'none', borderRadius:'var(--radius-pill)', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'#fff' }}>Remove</button>
            </div>
          </>
        ):(
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.5rem' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <span style={{ fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:600, color:'var(--text-muted)' }}>Click to add cover image</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Draft Edit Modal ──────────────────────────────────────────────────────────
function DraftEditModal({ challenge, currentUser, onClose, onSaved }) {
  const [closing,  setClosing]  = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [saveErr,  setSaveErr]  = useState(null);
  const [showMiss, setShowMiss] = useState(false);
  const overlayRef = useRef(null);

  const [name,         setName]         = useState(challenge.name        ?? '');
  const [type,         setType]         = useState(challenge.type        ?? '');
  const [points,       setPoints]       = useState(String(challenge.points ?? ''));
  const [description,  setDescription]  = useState(challenge.description  ?? '');
  const [instructions, setInstructions] = useState(challenge.instructions ?? '');
  const [frequency,    setFrequency]    = useState(challenge.frequency    ?? '');
  const [difficulty,   setDifficulty]   = useState(challenge.difficulty   ?? '');
  const [qrMode,       setQrMode]       = useState(challenge.qrMode       ?? 'QR');
  const [selectedTags, setSelectedTags] = useState(new Set(challenge.tags ?? []));
  const [startDate,    setStartDate]    = useState(challenge.startDate ? new Date(challenge.startDate) : null);
  const [endDate,      setEndDate]      = useState(challenge.endDate   ? new Date(challenge.endDate)   : null);
  const [coverImage,   setCoverImage]   = useState(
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

  const handleOverlay = (e) => { if (e.target === overlayRef.current) handleClose(); };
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
    if (missingFields.length > 0) { setShowMiss(true); return; }
    setSaving(true); setSaveErr(null); setShowMiss(false);

    let resolvedCover = challenge.coverImage ?? null;
    if (coverImage?.file) {
      const uploaded = await uploadCoverImageEdit(coverImage.file, currentUser?.uid);
      if (uploaded.error) { setSaveErr(`Image upload failed: ${uploaded.error}`); setSaving(false); return; }
      resolvedCover = { url: uploaded.url, publicId: uploaded.publicId };
      URL.revokeObjectURL(coverImage.url);
    } else if (!coverImage) {
      resolvedCover = null;
    }

    const oldPublicId = challenge.coverImage?.publicId ?? null;
    const details = {
      name: name.trim(), type,
      points: points ? parseInt(points, 10) : 0,
      startDate: startDate ? startDate.toISOString() : null,
      endDate:   endDate   ? endDate.toISOString()   : null,
      description: description.trim(), frequency, difficulty,
      instructions: instructions.trim(),
      tags: Array.from(selectedTags),
      qrMode,
      coverImage: resolvedCover,
    };

    const result = await updateChallengeDetails(challenge.id, currentUser, details, oldPublicId);
    setSaving(false);
    if (result.error) { setSaveErr(result.error); }
    else {
      onSaved?.({ ...challenge, ...details });
      setClosing(true);
      setTimeout(() => onClose?.(), 220);
    }
  }, [challenge, currentUser, name, type, points, startDate, endDate, description, frequency, difficulty, instructions, selectedTags, qrMode, coverImage, saving, missingFields, onClose, onSaved]);

  const inputSty = { width:'100%', boxSizing:'border-box', fontFamily:'var(--font-body)', fontSize:'0.85rem', color:'var(--text-primary)', background:'var(--card-bg)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', padding:'0.6rem 0.75rem', outline:'none', minHeight:44 };
  const textSty  = { ...inputSty, resize:'none', lineHeight:1.5, scrollbarWidth:'none', fontStyle:'italic' };
  const labelSty = { margin:'0 0 0.3rem', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.72rem', color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.05em', display:'block' };

  return createPortal(
    <div ref={overlayRef} onClick={handleOverlay} style={{ position:'fixed', inset:0, zIndex:2147483646, background:'rgba(0,0,0,0.65)', backdropFilter:'blur(8px)', display:'flex', alignItems:'center', justifyContent:'center', padding:'1rem', animation:closing?'demFadeOut 0.22s ease forwards':'demFadeIn 0.22s ease forwards' }}>
      <div style={{ background:'var(--card-bg)', border:'2px solid rgba(167,139,250,0.8)', borderRadius:'var(--radius-xl)', boxShadow:'var(--card-shadow-hover)', width:'100%', maxWidth:900, maxHeight:'92vh', display:'flex', flexDirection:'column', overflow:'hidden', animation:closing?'demSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards':'demSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards', position:'relative' }}>
        {saving&&(
          <div style={{ position:'absolute', top:0, left:0, right:0, height:3, background:'var(--surface-alt)', zIndex:11 }}>
            <div style={{ height:'100%', width:'60%', background:'rgba(167,139,250,0.9)', animation:'demPulse 1s ease-in-out infinite', borderRadius:'0 2px 2px 0' }}/>
          </div>
        )}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'1.1rem 1.5rem', borderBottom:'1.5px solid rgba(167,139,250,0.2)', flexShrink:0, gap:'0.75rem', flexWrap:'wrap' }}>
          <div style={{ display:'flex', alignItems:'center', gap:'0.65rem' }}>
            <div style={{ width:32, height:32, borderRadius:'50%', background:'rgba(167,139,250,0.12)', border:'1.5px solid rgba(167,139,250,0.5)', display:'grid', placeItems:'center', flexShrink:0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </div>
            <div>
              <h2 style={{ margin:0, fontFamily:'var(--font-display)', fontWeight:800, fontSize:'1.05rem', color:'#a78bfa', letterSpacing:'-0.01em', lineHeight:1.2 }}>Edit Draft</h2>
              <p style={{ margin:0, fontFamily:'var(--font-body)', fontSize:'0.65rem', color:'var(--text-muted)', fontWeight:600 }}>Editing draft — not visible to students until published</p>
            </div>
          </div>
          <button onClick={handleClose} disabled={saving} style={{ width:32, height:32, borderRadius:'50%', background:'var(--surface-alt)', border:'1.5px solid rgba(167,139,250,0.5)', display:'grid', placeItems:'center', cursor:saving?'not-allowed':'pointer', color:'var(--text-muted)', opacity:saving?0.4:1, flexShrink:0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'1.5rem 1.75rem', scrollbarWidth:'none' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1.5fr', gap:'1.5rem', alignItems:'start' }}>
            <div style={{ display:'flex', flexDirection:'column', gap:'0.85rem' }}>
              <EditCoverImage image={coverImage} onImageChange={img=>setCoverImage(img)} onClear={()=>setCoverImage(null)}/>
              <div><label style={labelSty}>Instructions</label><textarea placeholder="How to participate…" value={instructions} onChange={e=>setInstructions(e.target.value)} style={{...textSty,height:'130px'}}/></div>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:'0.9rem' }}>
              <input type="text" placeholder="Challenge Name" value={name} onChange={e=>setName(e.target.value)} style={{ fontFamily:'var(--font-display)', fontSize:'clamp(1.2rem,2.5vw,1.6rem)', fontWeight:700, color:'#a78bfa', background:'transparent', border:'none', borderBottom:'2px solid rgba(167,139,250,0.7)', outline:'none', width:'100%', padding:'0.3rem 0', letterSpacing:'-0.01em', lineHeight:1.2, boxSizing:'border-box' }}/>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.65rem', alignItems:'start' }}>
                <EditTypeDropdown value={type} onChange={setType}/>
                <input type="number" min={0} placeholder="Points allotted" value={points} onChange={e=>setPoints(e.target.value.replace(/[^0-9]/g,''))} onWheel={e=>e.currentTarget.blur()} style={{...inputSty,MozAppearance:'textfield',WebkitAppearance:'none',appearance:'textfield'}}/>
              </div>
              <EditSchedulePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate}/>
              <div><label style={labelSty}>Description</label><textarea placeholder="Description…" value={description} onChange={e=>setDescription(e.target.value)} style={{...textSty,height:'90px'}}/></div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.65rem' }}>
                <EditDropdown value={frequency} options={FREQUENCY_OPTS} placeholder="Frequency" onChange={setFrequency}/>
                <EditDropdown value={difficulty} options={DIFFICULTY_OPTS} placeholder="Difficulty" onChange={setDifficulty}/>
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'0.65rem' }}>
                <label style={{...labelSty,marginBottom:0}}>QR Mode</label>
                <div style={{ display:'inline-flex', alignItems:'center', borderRadius:'999px', border:'2px solid var(--brand-primary)', padding:'3px', background:'var(--card-bg)', gap:0 }}>
                  {['QR','No QR'].map(opt=>(
                    <button key={opt} onClick={()=>setQrMode(opt)} style={{ padding:'0.35rem 0.9rem', borderRadius:'999px', background:qrMode===opt?'var(--brand-primary)':'transparent', border:'none', cursor:'pointer', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.78rem', color:qrMode===opt?'var(--text-inverse)':'var(--text-muted)', transition:'background 0.15s, color 0.15s', whiteSpace:'nowrap', minHeight:32 }}>{opt}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={labelSty}>SDG Hashtags</label>
                <div style={{ display:'flex', flexWrap:'wrap', gap:'0.35rem', background:'var(--surface-alt)', border:'1.5px solid var(--brand-primary)', borderRadius:'var(--radius-md)', padding:'0.6rem' }}>
                  {SDG_TAGS.map(tag=><EditSDGChip key={tag} tag={tag} selected={selectedTags.has(tag)} onToggle={toggleTag}/>)}
                </div>
                {selectedTags.size>0&&<button onClick={()=>setSelectedTags(new Set())} style={{ marginTop:'0.3rem', background:'none', border:'none', cursor:'pointer', fontFamily:'var(--font-body)', fontSize:'0.68rem', fontWeight:600, color:'var(--text-muted)', padding:0 }}>Clear ({selectedTags.size})</button>}
              </div>
              {showMiss&&missingFields.length>0&&(
                <div style={{ padding:'0.65rem 0.85rem', background:'rgba(239,68,68,0.07)', border:'1.5px solid #ef4444', borderRadius:'var(--radius-md)' }}>
                  <p style={{ margin:'0 0 0.35rem', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.78rem', color:'#ef4444' }}>Complete all fields before saving:</p>
                  <ul style={{ margin:0, paddingLeft:'1.1rem', display:'flex', flexDirection:'column', gap:'0.18rem' }}>
                    {missingFields.map(f=><li key={f} style={{ fontFamily:'var(--font-body)', fontSize:'0.74rem', fontWeight:600, color:'#ef4444' }}>{f}</li>)}
                  </ul>
                </div>
              )}
              {saveErr&&<div style={{ padding:'0.55rem 0.85rem', background:'rgba(239,68,68,0.1)', border:'1.5px solid #ef4444', borderRadius:'var(--radius-md)', fontFamily:'var(--font-body)', fontSize:'0.78rem', fontWeight:600, color:'#ef4444' }}>{saveErr}</div>}
              <div style={{ display:'flex', justifyContent:'flex-end', gap:'0.65rem', paddingTop:'0.25rem' }}>
                <button onClick={handleClose} disabled={saving} style={{ padding:'0.5rem 1.1rem', background:'var(--surface-alt)', border:'1.5px solid var(--card-border)', borderRadius:'var(--radius-pill)', fontFamily:'var(--font-body)', fontWeight:600, fontSize:'0.82rem', color:'var(--text-primary)', cursor:saving?'not-allowed':'pointer', opacity:saving?0.5:1 }}>Cancel</button>
                <button onClick={handleSave} disabled={saving} style={{ display:'flex', alignItems:'center', gap:'0.45rem', padding:'0.5rem 1.4rem', background:saving?'rgba(167,139,250,0.6)':'rgba(167,139,250,0.9)', border:'2px solid rgba(167,139,250,0.8)', borderRadius:'var(--radius-pill)', fontFamily:'var(--font-body)', fontWeight:700, fontSize:'0.82rem', color:'#fff', cursor:saving?'not-allowed':'pointer', opacity:saving?0.85:1 }}>
                  {saving&&<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation:'demSpin 0.7s linear infinite', flexShrink:0 }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>}
                  {saving?'Saving…':'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes demFadeIn   { from { opacity:0; } to { opacity:1; } }
        @keyframes demFadeOut  { from { opacity:1; } to { opacity:0; } }
        @keyframes demSlideIn  { from { opacity:0; transform:scale(0.95) translateY(16px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes demSlideOut { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.95) translateY(10px); } }
        @keyframes demSpin     { to { transform:rotate(360deg); } }
        @keyframes demPulse    { 0%,100% { opacity:1; } 50% { opacity:0.5; } }
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        input[type=number] { -moz-appearance: textfield; }
      `}</style>
    </div>,
    document.body
  );
}

// ── Main Challenge Details Modal ──────────────────────────────────────────────
export default function ChallengeDetailsModal({
  challenge: initialChallenge,
  onClose,
  currentUser,
  campusId,
  onSubmit,
  userCampus,
  onPublishDraft,
  onChallengeUpdated,
}) {
  const [challenge,       setChallenge]       = useState(initialChallenge);
  const [closing,         setClosing]         = useState(false);
  const [activeTab,       setActiveTab]       = useState('overview');
  const [showPublishConf, setShowPublishConf] = useState(false);
  const [publishing,      setPublishing]      = useState(false);
  const [publishError,    setPublishError]    = useState(null);
  const [editDraftOpen,   setEditDraftOpen]   = useState(false);
  const overlayRef = useRef(null);

  useEffect(() => { setChallenge(initialChallenge); }, [initialChallenge]);

  const timeStatus = getChallengeTimeStatus(challenge);
  const statusMeta = STATUS_META[timeStatus] ?? STATUS_META.active;
  const diffStyle  = DIFFICULTY_COLOR[challenge.difficulty] ?? { bg: 'rgba(255,255,255,0.06)', text: 'var(--text-muted)', border: 'var(--card-border)' };
  const isDraft    = timeStatus === 'draft';
  const isArchived = timeStatus === 'archived';
  const isPaused   = timeStatus === 'paused';
  const isActive   = timeStatus === 'active';
  const isAdmin    = !!currentUser;

  const canSubmit = !isAdmin && userCampus === campusId && isActive && !isPaused;

  // ── QR URL ────────────────────────────────────────────────────────────────
  // Points to the dedicated /campus/[campusId] route with ?challenge=[id].
  // Scanning this takes the user directly to the campus page and auto-opens
  // the challenge details modal (handled by the useEffect in CampusContainer
  // that reads the ?challenge= search param).
  const challengeUrl = (() => {
    if (typeof window === 'undefined') return '';
    const origin    = window.location.origin;
    const safeCampus = encodeURIComponent(campusId ?? '');
    const safeId     = encodeURIComponent(challenge.id);
    return `${origin}/campus/${safeCampus}?challenge=${safeId}`;
  })();

  const showQR = challenge.qrMode !== 'No QR';

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !editDraftOpen) handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [editDraftOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };

  const handlePublishDraft = async () => {
    setPublishing(true);
    setPublishError(null);
    try {
      const result = await onPublishDraft?.(challenge.id);
      if (result?.error) throw new Error(result.error);
      setChallenge(prev => ({ ...prev, status: undefined }));
      onChallengeUpdated?.(challenge.id, 'publish_draft', { ...challenge, status: undefined });
      setShowPublishConf(false);
    } catch (err) {
      setPublishError(err.message || 'Failed to publish. Please try again.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDraftSaved = useCallback((updatedChallenge) => {
    setChallenge(updatedChallenge);
    onChallengeUpdated?.(updatedChallenge.id, 'edit', updatedChallenge);
  }, [onChallengeUpdated]);

  const handleDownloadQR = () => {
    if (!showQR || !challengeUrl) return;
    const encoded = encodeURIComponent(challengeUrl);
    const url = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encoded}&bgcolor=ffffff&color=000000&margin=4&format=png`;
    const a = document.createElement('a');
    a.href = url; a.download = `qr-${challenge.id}.png`; a.target = '_blank'; a.click();
  };

  const handleCopyUrl = () => { navigator.clipboard.writeText(challengeUrl).catch(() => {}); };

  const tabStyle = (tab) => ({
    padding: '0.45rem 1rem',
    background: activeTab === tab ? 'var(--brand-primary)' : 'transparent',
    border: 'none',
    borderRadius: 'var(--radius-pill)',
    fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem',
    color: activeTab === tab ? 'var(--text-inverse)' : 'var(--text-muted)',
    cursor: 'pointer', transition: 'background 0.15s, color 0.15s',
    whiteSpace: 'nowrap', WebkitTapHighlightColor: 'transparent',
  });

  const submitLabel = (() => {
    if (isAdmin)    return null;
    if (isPaused)   return 'Paused';
    if (isArchived) return 'Archived';
    if (isDraft)    return 'Draft';
    if (timeStatus === 'ended')    return 'Challenge Ended';
    if (timeStatus === 'upcoming') return 'Not Started Yet';
    if (canSubmit)                 return 'Submit Entry';
    return 'View Only';
  })();

  return createPortal(
    <>
      {showPublishConf && (
        <PublishDraftConfirm
          challenge={challenge}
          onConfirm={handlePublishDraft}
          onCancel={() => { setShowPublishConf(false); setPublishError(null); }}
          loading={publishing}
        />
      )}

      {editDraftOpen && (
        <DraftEditModal
          challenge={challenge}
          currentUser={currentUser}
          onClose={() => setEditDraftOpen(false)}
          onSaved={handleDraftSaved}
        />
      )}

      <div
        ref={overlayRef}
        onClick={handleOverlayClick}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
          animation: closing ? 'cdFadeOut 0.22s ease forwards' : 'cdFadeIn 0.22s ease forwards',
        }}
      >
        <div style={{
          background: 'var(--card-bg)',
          border: '2px solid var(--brand-primary)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.45)',
          width: '100%', maxWidth: 780, maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          animation: closing
            ? 'cdSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards'
            : 'cdSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
          position: 'relative',
        }}>

          {/* Draft banner */}
          {isDraft && (
            <div style={{ background: 'rgba(167,139,250,0.12)', borderBottom: '1.5px solid rgba(167,139,250,0.3)', padding: '0.55rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem', flexWrap: 'wrap', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: '#a78bfa' }}>Draft — not visible to students.</span>
              </div>
              {isAdmin && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                  <button onClick={() => setEditDraftOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.32rem 0.85rem', background: 'rgba(167,139,250,0.15)', border: '1.5px solid rgba(167,139,250,0.6)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: '#a78bfa', WebkitTapHighlightColor: 'transparent', transition: 'background 0.15s' }} onMouseEnter={e=>e.currentTarget.style.background='rgba(167,139,250,0.25)'} onMouseLeave={e=>e.currentTarget.style.background='rgba(167,139,250,0.15)'}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    Edit Details
                  </button>
                  <button onClick={() => setShowPublishConf(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.32rem 0.85rem', background: 'var(--brand-primary)', border: 'none', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--text-inverse)', WebkitTapHighlightColor: 'transparent' }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 19-7z"/></svg>
                    Publish Draft
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Cover hero */}
          <div style={{ width: '100%', height: 200, background: '#000', position: 'relative', overflow: 'hidden', flexShrink: 0 }}>
            {challenge.coverImage?.url ? (
              <img src={challenge.coverImage.url} alt={challenge.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: isDraft || isPaused || isArchived ? 'brightness(0.65) grayscale(20%)' : 'brightness(0.75)' }} />
            ) : (
              <svg viewBox="0 0 780 200" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }}>
                <defs>
                  <linearGradient id="cdSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1a3a5c"/><stop offset="100%" stopColor="#0f2035"/></linearGradient>
                  <linearGradient id="cdHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1a5c3a"/><stop offset="100%" stopColor="#0f3520"/></linearGradient>
                </defs>
                <rect width="780" height="200" fill="url(#cdSky)"/>
                <ellipse cx="150" cy="60" rx="60" ry="30" fill="rgba(255,255,255,0.04)"/>
                <ellipse cx="500" cy="40" rx="80" ry="25" fill="rgba(255,255,255,0.03)"/>
                <path d="M-10,130 Q195,75 390,110 Q585,145 790,95 L790,200 L-10,200 Z" fill="rgba(34,197,94,0.08)"/>
                <path d="M-10,155 Q200,100 420,135 Q610,160 790,120 L790,200 L-10,200 Z" fill="url(#cdHill)" opacity="0.5"/>
              </svg>
            )}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.6) 100%)' }} />
            <div style={{ position: 'absolute', top: '0.75rem', left: '0.85rem', display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: statusMeta.color, background: statusMeta.bg, border: `1px solid ${statusMeta.color}`, borderRadius: 'var(--radius-pill)', padding: '0.2rem 0.6rem', backdropFilter: 'blur(6px)', letterSpacing: '0.04em' }}>{statusMeta.dot} {statusMeta.label}</span>
              {challenge.difficulty && (<span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: diffStyle.text, background: diffStyle.bg, border: `1px solid ${diffStyle.border}`, borderRadius: 'var(--radius-pill)', padding: '0.2rem 0.6rem', backdropFilter: 'blur(6px)' }}>{challenge.difficulty}</span>)}
            </div>
            <button onClick={handleClose} style={{ position: 'absolute', top: '0.75rem', right: '0.85rem', width: 34, height: 34, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', border: '1.5px solid rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center', cursor: 'pointer', color: '#fff', backdropFilter: 'blur(4px)', WebkitTapHighlightColor: 'transparent' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
            <div style={{ position: 'absolute', bottom: '0.85rem', left: '0.85rem', right: '0.85rem' }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(1.1rem, 3vw, 1.6rem)', color: '#fff', lineHeight: 1.2, letterSpacing: '-0.01em', textShadow: '0 2px 12px rgba(0,0,0,0.5)' }}>{challenge.name || 'Untitled Challenge'}</h2>
              {challenge.type && (<p style={{ margin: '0.2rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>{challenge.type}</p>)}
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: '0.25rem', padding: '0.65rem 1.25rem', borderBottom: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', background: 'var(--card-bg)', flexShrink: 0 }}>
            <button style={tabStyle('overview')}      onClick={() => setActiveTab('overview')}>Overview</button>
            <button style={tabStyle('instructions')}  onClick={() => setActiveTab('instructions')}>Instructions</button>
            {showQR && <button style={tabStyle('qr')} onClick={() => setActiveTab('qr')}>QR Code</button>}
          </div>

          {/* Body */}
          <div style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'none' }}>

            {activeTab === 'overview' && (
              <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.65rem' }}>
                  {[
                    { label: 'Points',      value: challenge.points ? `${challenge.points} CP` : '—', color: 'var(--brand-primary)' },
                    { label: 'Frequency',   value: challenge.frequency || '—',                        color: 'var(--text-primary)' },
                    { label: 'Submissions', value: `${challenge.submissionCount ?? 0}`,                color: 'var(--text-primary)' },
                    { label: 'QR Mode',     value: challenge.qrMode || 'QR',                           color: 'var(--text-primary)' },
                  ].map(stat => (
                    <div key={stat.label} style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-md)', padding: '0.7rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{stat.label}</p>
                      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem', color: stat.color, lineHeight: 1 }}>{stat.value}</p>
                    </div>
                  ))}
                </div>
                {challenge.description && (
                  <div style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-md)', padding: '0.9rem 1rem' }}>
                    <p style={{ margin: '0 0 0.35rem', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>About this Challenge</p>
                    <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.65, fontStyle: 'italic' }}>{challenge.description}</p>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>} label="Schedule" value={formatDateRange(challenge.startDate, challenge.endDate)} />
                  <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>} label="Start" value={formatDateTime(challenge.startDate)} />
                  <InfoRow icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>} label="End"   value={formatDateTime(challenge.endDate)} />
                </div>
                {challenge.tags?.length > 0 && (
                  <div>
                    <p style={{ margin: '0 0 0.45rem', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>SDG Alignment</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {challenge.tags.map(tag => (<span key={tag} style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', padding: '0.2rem 0.6rem' }}>{tag}</span>))}
                    </div>
                  </div>
                )}
                {isPaused && (<div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 0.85rem', background: 'rgba(245,158,11,0.08)', border: '1.5px solid rgba(245,158,11,0.35)', borderRadius: 'var(--radius-md)' }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg><span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, color: '#f59e0b' }}>Submissions are currently paused.</span></div>)}
                {isArchived && (<div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 0.85rem', background: 'rgba(107,114,128,0.08)', border: '1.5px solid rgba(107,114,128,0.3)', borderRadius: 'var(--radius-md)' }}><span style={{ fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 700, color: '#6b7280' }}>⬜ This challenge has been archived.</span></div>)}
                {publishError && (<div style={{ padding: '0.55rem 0.85rem', background: 'rgba(239,68,68,0.1)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 600, color: '#ef4444' }}>{publishError}</div>)}
              </div>
            )}

            {activeTab === 'instructions' && (
              <div style={{ padding: '1.25rem 1.5rem' }}>
                {challenge.instructions ? (
                  <div style={{ background: 'var(--surface-alt)', border: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', borderRadius: 'var(--radius-lg)', padding: '1.25rem 1.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.85rem' }}>
                      <div style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'rgba(var(--brand-primary-rgb,77,184,154),0.1)', border: '1px solid var(--brand-primary)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.2" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      </div>
                      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem', color: 'var(--brand-primary)' }}>How to Participate</p>
                    </div>
                    <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.75, whiteSpace: 'pre-wrap', fontStyle: 'italic' }}>{challenge.instructions}</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3rem 1rem', opacity: 0.5, gap: '0.5rem' }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>No instructions provided.</p>
                  </div>
                )}
              </div>
            )}

            {/* ── QR tab ── */}
            {activeTab === 'qr' && showQR && (
              <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
                <div style={{ textAlign: 'center', maxWidth: 420 }}>
                  <p style={{ margin: '0 0 0.25rem', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>Challenge QR Code</p>
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Scanning this QR code opens the campus page and auto-launches this challenge's details modal — no login redirect loops.
                  </p>
                </div>
                <div style={{ padding: '1.25rem', background: '#fff', borderRadius: 'var(--radius-lg)', border: '2px solid var(--brand-primary)', boxShadow: '0 8px 32px rgba(0,0,0,0.2)', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.65rem' }}>
                  <QRCodeDisplay url={challengeUrl} size={200} />
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 600, color: '#6b7280', maxWidth: 200, textAlign: 'center', wordBreak: 'break-all', lineHeight: 1.4 }}>{challengeUrl}</p>
                </div>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button onClick={handleDownloadQR} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1.1rem', background: 'var(--brand-primary)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: 'var(--text-inverse)', WebkitTapHighlightColor: 'transparent' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    Download QR
                  </button>
                  <button onClick={handleCopyUrl} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1.1rem', background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: 'var(--text-primary)', WebkitTapHighlightColor: 'transparent' }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    Copy Link
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div style={{ borderTop: '1.5px solid var(--card-border, rgba(255,255,255,0.08))', padding: '0.85rem 1.5rem', background: 'var(--card-bg)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexShrink: 0, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {isDraft && isAdmin ? (
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button onClick={() => setEditDraftOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 1rem', background: 'rgba(167,139,250,0.12)', border: '1.5px solid rgba(167,139,250,0.6)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: '#a78bfa', WebkitTapHighlightColor: 'transparent' }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    Edit Details
                  </button>
                  <button onClick={() => setShowPublishConf(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 1rem', background: 'var(--brand-primary)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-inverse)', WebkitTapHighlightColor: 'transparent' }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 19-7z"/></svg>
                    Publish Draft
                  </button>
                </div>
              ) : (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {challenge.submissionCount ?? 0} submission{challenge.submissionCount !== 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {isAdmin ? (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--surface-alt)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-pill)', padding: '0.3rem 0.75rem' }}>View Only (Admin)</span>
              ) : submitLabel ? (
                <button onClick={() => canSubmit && onSubmit?.(challenge)} disabled={!canSubmit} style={{ padding: '0.5rem 1.25rem', background: canSubmit ? 'var(--brand-primary)' : 'var(--surface-alt)', border: `1.5px solid ${canSubmit ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.1))'}`, borderRadius: 'var(--radius-pill)', cursor: canSubmit ? 'pointer' : 'not-allowed', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem', color: canSubmit ? 'var(--text-inverse)' : 'var(--text-muted)', opacity: canSubmit ? 1 : 0.7, WebkitTapHighlightColor: 'transparent' }}>{submitLabel}</button>
              ) : null}
              <button onClick={handleClose} style={{ padding: '0.5rem 1rem', background: 'transparent', border: '1.5px solid var(--card-border, rgba(255,255,255,0.15))', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--text-muted)', WebkitTapHighlightColor: 'transparent' }}>Close</button>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes cdFadeIn   { from { opacity: 0; } to { opacity: 1; } }
        @keyframes cdFadeOut  { from { opacity: 1; } to { opacity: 0; } }
        @keyframes cdSlideIn  { from { opacity: 0; transform: scale(0.95) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes cdSlideOut { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
        @keyframes cdSlideUp  { from { opacity: 0; transform: translateY(12px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes cdSpin     { to { transform: rotate(360deg); } }
      `}</style>
    </>,
    document.body
  );
}