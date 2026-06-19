'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

// ── 17 SDG Hashtags ───────────────────────────────────────────────────────────
const SDG_TAGS = [
  '#NoPoverty', '#ZeroHunger', '#GoodHealth', '#QualityEducation',
  '#GenderEquality', '#CleanWater', '#AffordableEnergy', '#DecentWork',
  '#Innovation', '#ReducedInequalities', '#SustainableCities', '#ResponsibleConsumption',
  '#ClimateAction', '#LifeBelowWater', '#LifeOnLand', '#PeaceAndJustice',
  '#Partnerships',
];

// ── Grouped challenge types ───────────────────────────────────────────────────
const CHALLENGE_TYPE_GROUPS = [
  {
    label: 'Action-Based Challenges',
    types: ['Volunteer Tasks', 'Eco Habits', 'Donation Drives', 'Community Help', 'Skill Sharing'],
  },
  {
    label: 'Content-Based Challenges',
    types: ['Before & After', 'Photo Challenge', 'Video Challenge'],
  },
  {
    label: 'Engagement & Social Challenges',
    types: ['Debate / Opinion', 'Quiz Challenge'],
  },
  {
    label: 'Goal-Oriented Challenges',
    types: ['Creative & Innovation', 'Design Challenge', 'Recycling DIY', 'Writing Challenge'],
  },
  {
    label: 'Educational Challenges',
    types: ['Book / Article Reflection', "Explain Like I'm 5 (ELI5)"],
  },
];

const ALL_CHALLENGE_TYPES = CHALLENGE_TYPE_GROUPS.flatMap(g => g.types);
const DIFFICULTY_OPTS = ['Easy', 'Medium', 'Hard'];
const FREQUENCY_OPTS  = ['1x', '3x', '5x', '7x'];

// ── Field tooltip definitions ─────────────────────────────────────────────────
const FIELD_TOOLTIPS = {
  challengeName: {
    title: 'Challenge Name',
    body: 'Give your challenge a clear, catchy title that instantly communicates what participants will be doing.',
  },
  challengeType: {
    title: 'Challenge Type',
    body: 'Categorises the format of the challenge — e.g. Photo Challenge, Volunteer Task, or Quiz. Helps students know what kind of participation is expected.',
  },
  points: {
    title: 'Points Allotted',
    body: 'The number of Contribution Points (CP) a student earns upon successful completion of this challenge. Higher points signal greater effort or impact.',
  },
  schedule: {
    title: 'Schedule',
    body: 'Set the start and end date/time for the challenge window. Students can only submit entries while the challenge is active.',
  },
  description: {
    title: 'Description',
    body: 'Describe the challenge — its concept, purpose, and why students should care. Think of this as your pitch: what is it, and why does it matter?',
  },
  frequency: {
    title: 'Participation Frequency',
    body: 'How many times each student can submit an entry for this challenge over its entire duration — not per week. For example, a 3-day challenge set to "3x" means each student can post up to 3 times total.',
  },
  difficulty: {
    title: 'Difficulty',
    body: 'Indicates the effort level required — Easy, Medium, or Hard. This helps students self-select and sets expectations for the depth of participation.',
  },
  instructions: {
    title: 'Instructions',
    body: 'Step-by-step guide on how students can participate and what is required to complete the challenge. Be specific: list required materials, formats, or proof of completion.',
  },
  sdgTags: {
    title: 'SDG Hashtags',
    body: 'Select the UN Sustainable Development Goals that best align with this challenge. These tags help categorise impact and connect student actions to global goals.',
  },
  qrMode: {
    title: 'QR Code Mode',
    body: 'When set to "QR", a unique QR code is generated for this challenge. Scanning it redirects students directly to the challenge and auto-opens the submission modal with requirements pre-loaded — perfect for physical events and bulletin boards.',
  },
  coverImage: {
    title: 'Cover Image',
    body: 'A banner image displayed on the challenge card and detail view. Use a clear, relevant image that visually represents what the challenge is about.',
  },
};

function generateTimeSlots() {
  const slots = [];
  for (let i = 0; i < 48; i++) {
    const totalMinutes = i * 30;
    const hour24 = Math.floor(totalMinutes / 60);
    const minute  = totalMinutes % 60;
    const ampm    = hour24 < 12 ? 'AM' : 'PM';
    const hour12  = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
    const label   = `${hour12}:${String(minute).padStart(2, '0')} ${ampm}`;
    slots.push({ label, hour24, minute });
  }
  return slots;
}
const TIME_SLOTS = generateTimeSlots();

function formatDateDisplay(date) {
  if (!date) return null;
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
function formatTimeDisplay(date) {
  if (!date) return null;
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}
function getDaysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }
function getFirstDayOfMonth(year, month) { return new Date(year, month, 1).getDay(); }

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    setIsMobile(mq.matches);
    const h = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return isMobile;
}

async function uploadCoverImage(file, adminUid) {
  const form = new FormData();
  form.append('file',   file);
  form.append('type',   'post_image');
  form.append('userId', adminUid);
  const res  = await fetch('/api/media/upload', { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok || data.error) return { error: data.error ?? 'Image upload failed.' };
  return { url: data.url, publicId: data.publicId };
}

// ── Tooltip "?" Helper ────────────────────────────────────────────────────────
function FieldTooltip({ fieldKey }) {
  const [visible, setVisible] = useState(false);
  const [pos,     setPos]     = useState({ top: 0, left: 0, placement: 'below' });
  const btnRef   = useRef(null);
  const cardRef  = useRef(null);
  const timerRef = useRef(null);

  const tip = FIELD_TOOLTIPS[fieldKey];
  if (!tip) return null;

  const show = () => {
    clearTimeout(timerRef.current);
    if (btnRef.current) {
      const rect  = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const placement  = spaceBelow < 120 ? 'above' : 'below';
      const left = Math.min(
        Math.max(8, rect.left - 10),
        window.innerWidth - 230
      );
      const top = placement === 'below' ? rect.bottom + 6 : rect.top - 6;
      setPos({ top, left, placement });
    }
    setVisible(true);
  };

  const hide = () => {
    timerRef.current = setTimeout(() => setVisible(false), 120);
  };

  const cancelHide = () => clearTimeout(timerRef.current);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  // Hover style helpers applied via onMouseEnter/Leave (no Capture variants)
  const handleBtnMouseEnter = (e) => {
    show();
    e.currentTarget.style.borderColor = 'var(--brand-primary)';
    e.currentTarget.style.color = 'var(--brand-primary)';
  };
  const handleBtnMouseLeave = (e) => {
    hide();
    e.currentTarget.style.borderColor = 'var(--text-muted)';
    e.currentTarget.style.color = 'var(--text-muted)';
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onMouseEnter={handleBtnMouseEnter}
        onMouseLeave={handleBtnMouseLeave}
        onFocus={show}
        onBlur={hide}
        onClick={e => { e.stopPropagation(); setVisible(v => !v); }}
        aria-label={`Help: ${tip.title}`}
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 16, height: 16, borderRadius: '50%',
          background: 'transparent',
          border: '1.5px solid var(--text-muted)',
          cursor: 'pointer', flexShrink: 0,
          fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.55rem',
          color: 'var(--text-muted)',
          lineHeight: 1,
          transition: 'border-color 0.15s, color 0.15s, background 0.15s',
          WebkitTapHighlightColor: 'transparent',
          padding: 0,
        }}
      >
        ?
      </button>

      {visible && createPortal(
        <div
          ref={cardRef}
          onMouseEnter={cancelHide}
          onMouseLeave={hide}
          style={{
            position: 'fixed',
            top: pos.placement === 'above' ? undefined : pos.top,
            bottom: pos.placement === 'above' ? window.innerHeight - pos.top : undefined,
            left: pos.left,
            zIndex: 2147483647,
            width: 220,
            background: 'var(--card-bg)',
            border: '1.5px solid var(--brand-primary)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
            padding: '0.65rem 0.8rem',
            animation: 'ftFadeIn 0.12s ease',
            pointerEvents: 'auto',
          }}
        >
          <p style={{ margin: '0 0 0.25rem', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.72rem', color: 'var(--brand-primary)' }}>
            {tip.title}
          </p>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.55 }}>
            {tip.body}
          </p>
          <style>{`@keyframes ftFadeIn { from { opacity:0; transform:translateY(4px); } to { opacity:1; transform:translateY(0); } }`}</style>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Section label with optional tooltip ──────────────────────────────────────
function FieldLabel({ children, fieldKey, style: extra }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', ...extra }}>
      <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {children}
      </p>
      {fieldKey && <FieldTooltip fieldKey={fieldKey} />}
    </div>
  );
}

// ── Mini Calendar Picker ──────────────────────────────────────────────────────
function CalendarPicker({ value, onChange, onClose, minDate, style: extraStyle }) {
  const today = new Date();
  const [viewYear,  setViewYear]  = useState(value ? value.getFullYear()  : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(value ? value.getMonth()     : today.getMonth());
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('touchstart', h);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('touchstart', h);
    };
  }, [onClose]);

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay    = getFirstDayOfMonth(viewYear, viewMonth);
  const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const DAY_NAMES   = ['Su','Mo','Tu','We','Th','Fr','Sa'];

  const prevMonth = () => { if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); } else setViewMonth(m => m - 1); };
  const nextMonth = () => { if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); } else setViewMonth(m => m + 1); };

  const selectDay = (day) => {
    const existing = value || new Date();
    onChange(new Date(viewYear, viewMonth, day, existing.getHours(), existing.getMinutes()));
    onClose();
  };

  const cellStyle = (day) => {
    const isSelected = value && value.getDate() === day && value.getMonth() === viewMonth && value.getFullYear() === viewYear;
    const cellDate   = new Date(viewYear, viewMonth, day);
    const isDisabled = minDate && cellDate < new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
    const isToday    = today.getDate() === day && today.getMonth() === viewMonth && today.getFullYear() === viewYear;
    return {
      width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center',
      fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: isSelected ? 700 : 400,
      cursor: isDisabled ? 'not-allowed' : 'pointer',
      background: isSelected ? 'var(--brand-primary)' : 'transparent',
      color: isDisabled ? 'var(--card-border)' : isSelected ? 'var(--text-inverse)' : isToday ? 'var(--brand-primary)' : 'var(--text-primary)',
      border: isToday && !isSelected ? '1.5px solid var(--brand-primary)' : '1.5px solid transparent',
      opacity: isDisabled ? 0.4 : 1,
      transition: 'background 0.12s',
      WebkitTapHighlightColor: 'transparent',
    };
  };

  return (
    <div ref={ref} style={{
      background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
      borderRadius: 'var(--radius-md)', boxShadow: '0 16px 48px rgba(0,0,0,0.35)',
      padding: '0.85rem', width: 260, userSelect: 'none', ...extraStyle,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
        <button onClick={prevMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-primary)', fontSize: '1.2rem', lineHeight: 1, padding: '4px 10px', WebkitTapHighlightColor: 'transparent' }}>‹</button>
        <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
        <button onClick={nextMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-primary)', fontSize: '1.2rem', lineHeight: 1, padding: '4px 10px', WebkitTapHighlightColor: 'transparent' }}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '0.25rem' }}>
        {DAY_NAMES.map(d => (
          <div key={d} style={{ display: 'grid', placeItems: 'center', fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', height: 28 }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
        {Array.from({ length: firstDay }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day        = i + 1;
          const cellDate   = new Date(viewYear, viewMonth, day);
          const isDisabled = minDate && cellDate < new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
          return (
            <div key={day} style={{ display: 'grid', placeItems: 'center' }}>
              <div
                style={cellStyle(day)}
                onClick={() => !isDisabled && selectDay(day)}
                onMouseEnter={e => { if (!isDisabled) e.currentTarget.style.background = 'var(--surface-alt)'; }}
                onMouseLeave={e => {
                  const isSel = value && value.getDate() === day && value.getMonth() === viewMonth;
                  e.currentTarget.style.background = isSel ? 'var(--brand-primary)' : 'transparent';
                }}
              >{day}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Time Slot Dropdown ────────────────────────────────────────────────────────
function TimePicker({ value, onChange, onClose, style: extraStyle }) {
  const ref           = useRef(null);
  const listRef       = useRef(null);
  const selectedIndex = value
    ? TIME_SLOTS.findIndex(s => s.hour24 === value.getHours() && s.minute === value.getMinutes())
    : -1;

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('touchstart', h);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('touchstart', h);
    };
  }, [onClose]);

  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const item = listRef.current.children[selectedIndex];
      if (item) item.scrollIntoView({ block: 'center' });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} style={{
      background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
      borderRadius: 'var(--radius-md)', boxShadow: '0 16px 48px rgba(0,0,0,0.35)',
      width: 150, maxHeight: 260, overflowY: 'auto', scrollbarWidth: 'none', userSelect: 'none',
      ...extraStyle,
    }}>
      <div ref={listRef}>
        {TIME_SLOTS.map((slot, i) => {
          const isSelected = i === selectedIndex;
          return (
            <button key={slot.label} onClick={() => { onChange(slot); onClose(); }} style={{
              display: 'block', width: '100%', padding: '0.55rem 0.85rem',
              background: isSelected ? 'var(--brand-primary)' : 'transparent',
              border: 'none', borderBottom: '1px solid rgba(var(--brand-primary-rgb, 0,0,0), 0.08)',
              fontFamily: 'var(--font-body)', fontWeight: isSelected ? 700 : 500, fontSize: '0.85rem',
              color: isSelected ? 'var(--text-inverse)' : 'var(--text-primary)',
              cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s',
              WebkitTapHighlightColor: 'transparent',
            }}
              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--surface-alt)'; }}
              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
            >{slot.label}</button>
          );
        })}
      </div>
    </div>
  );
}

// ── Schedule Picker Block ─────────────────────────────────────────────────────
function SchedulePicker({ startDate, endDate, onStartChange, onEndChange }) {
  const [openPicker, setOpenPicker] = useState(null);
  const [pickerPos,  setPickerPos]  = useState({ top: 0, left: 0 });
  const isMobile = useIsMobile();

  const btnRefs = {
    'start-date': useRef(null),
    'start-time': useRef(null),
    'end-date':   useRef(null),
    'end-time':   useRef(null),
  };

  const openAt = (key) => {
    const ref = btnRefs[key];
    if (ref?.current) {
      const rect = ref.current.getBoundingClientRect();
      const left = isMobile ? Math.max(8, Math.min(rect.left, window.innerWidth - 276)) : rect.left;
      setPickerPos({ top: rect.bottom + 6, left });
    }
    setOpenPicker(prev => prev === key ? null : key);
  };

  const btnStyle = (hasVal) => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    gap: '0.35rem', padding: '0.45rem 0.5rem',
    background: hasVal ? 'var(--brand-primary)' : 'var(--surface-alt)',
    border: '1.5px solid var(--brand-primary)',
    borderRadius: 'var(--radius-sm)', cursor: 'pointer',
    fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700,
    color: hasVal ? 'var(--text-inverse)' : 'var(--text-muted)',
    whiteSpace: 'nowrap', minWidth: 0, flex: 1,
    minHeight: 36,
    WebkitTapHighlightColor: 'transparent',
  });

  const applyTimeSlot = (existingDate, slot) => {
    const base = existingDate ? new Date(existingDate) : new Date();
    base.setHours(slot.hour24, slot.minute, 0, 0);
    return base;
  };

  return (
    <div style={{
      border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
      background: 'var(--surface-alt)', padding: '0.65rem 0.75rem',
      display: 'flex', flexDirection: 'column', gap: '0.5rem',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--brand-primary)', border: '2px solid var(--brand-primary)', flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)', width: 32, flexShrink: 0 }}>Start</span>
        <div style={{ display: 'flex', gap: '0.3rem', flex: 1 }}>
          <button ref={btnRefs['start-date']} style={btnStyle(!!startDate)} onClick={() => openAt('start-date')}>
            {startDate ? formatDateDisplay(startDate) : 'Pick date'}
          </button>
          <button ref={btnRefs['start-time']} style={{ ...btnStyle(!!startDate), maxWidth: 72 }} onClick={() => openAt('start-time')}>
            {startDate ? formatTimeDisplay(startDate) : 'Time'}
          </button>
        </div>
      </div>
      <div style={{ paddingLeft: '4px' }}>
        <div style={{ width: 0, height: 10, borderLeft: '1.5px dashed var(--brand-primary)', opacity: 0.4, marginLeft: '4px' }} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'transparent', border: '2px solid var(--brand-primary)', flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)', width: 32, flexShrink: 0 }}>End</span>
        <div style={{ display: 'flex', gap: '0.3rem', flex: 1 }}>
          <button ref={btnRefs['end-date']} style={btnStyle(!!endDate)} onClick={() => openAt('end-date')}>
            {endDate ? formatDateDisplay(endDate) : 'Pick date'}
          </button>
          <button ref={btnRefs['end-time']} style={{ ...btnStyle(!!endDate), maxWidth: 72 }} onClick={() => openAt('end-time')}>
            {endDate ? formatTimeDisplay(endDate) : 'Time'}
          </button>
        </div>
      </div>

      {openPicker === 'start-date' && createPortal(
        <CalendarPicker value={startDate} onChange={(d) => { onStartChange(d); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position: 'fixed', top: pickerPos.top, left: pickerPos.left, zIndex: 2147483647 }} />,
        document.body
      )}
      {openPicker === 'start-time' && createPortal(
        <TimePicker value={startDate} onChange={(slot) => { onStartChange(applyTimeSlot(startDate, slot)); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position: 'fixed', top: pickerPos.top, left: pickerPos.left, zIndex: 2147483647 }} />,
        document.body
      )}
      {openPicker === 'end-date' && createPortal(
        <CalendarPicker value={endDate} minDate={startDate} onChange={(d) => { onEndChange(d); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position: 'fixed', top: pickerPos.top, left: pickerPos.left, zIndex: 2147483647 }} />,
        document.body
      )}
      {openPicker === 'end-time' && createPortal(
        <TimePicker value={endDate} onChange={(slot) => { onEndChange(applyTimeSlot(endDate, slot)); setOpenPicker(null); }} onClose={() => setOpenPicker(null)} style={{ position: 'fixed', top: pickerPos.top, left: pickerPos.left, zIndex: 2147483647 }} />,
        document.body
      )}
    </div>
  );
}

// ── Grouped Challenge Type Dropdown ──────────────────────────────────────────
function ChallengeTypeDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('touchstart', h);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('touchstart', h);
    };
  }, []);

  const selectedGroup = value
    ? CHALLENGE_TYPE_GROUPS.find(g => g.types.includes(value))?.label
    : null;

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1 }}>
      <button
        onClick={() => setOpen(p => !p)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0.6rem 0.75rem', background: 'var(--card-bg)',
          border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', cursor: 'pointer',
          fontFamily: 'var(--font-body)', fontWeight: value ? 700 : 500, fontSize: '0.82rem',
          color: value ? 'var(--text-primary)' : 'var(--text-muted)',
          minHeight: 44,
          WebkitTapHighlightColor: 'transparent',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.05rem', minWidth: 0, marginRight: '0.35rem', overflow: 'hidden' }}>
          {value ? (
            <>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {value}
              </span>
              {selectedGroup && (
                <span style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.04em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedGroup}
                </span>
              )}
            </>
          ) : (
            <span>Challenge Type</span>
          )}
        </div>
        <svg
          width="14" height="14" viewBox="0 0 24 24" fill="none"
          stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round"
          strokeLinejoin="round"
          style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 9999,
          background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
          borderRadius: 'var(--radius-md)', boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          overflow: 'hidden', maxHeight: 340, overflowY: 'auto', scrollbarWidth: 'thin',
          scrollbarColor: 'var(--card-border) transparent',
        }}>
          {CHALLENGE_TYPE_GROUPS.map((group, gi) => (
            <div key={group.label}>
              {gi > 0 && (
                <div style={{ height: 1, background: 'var(--brand-primary)', opacity: 0.25, margin: '0' }} />
              )}
              <div style={{
                padding: '0.5rem 0.75rem 0.3rem',
                background: 'var(--surface-alt)',
                display: 'flex', alignItems: 'center', gap: '0.4rem',
              }}>
                <span style={{
                  fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.62rem',
                  color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.06em',
                  lineHeight: 1,
                }}>
                  {group.label}
                </span>
                <div style={{ flex: 1, height: 1, background: 'var(--brand-primary)', opacity: 0.2 }} />
              </div>

              {group.types.map((type, ti) => {
                const isSelected = value === type;
                const isLast     = ti === group.types.length - 1;
                return (
                  <button
                    key={type}
                    onClick={() => { onChange(type); setOpen(false); }}
                    style={{
                      display: 'block', width: '100%',
                      padding: '0.6rem 0.75rem 0.6rem 1.1rem',
                      background: isSelected ? 'rgba(var(--brand-primary-rgb,77,184,154),0.12)' : 'transparent',
                      border: 'none',
                      borderBottom: isLast ? 'none' : '1px solid rgba(var(--brand-primary-rgb,77,184,154),0.07)',
                      fontFamily: 'var(--font-body)', fontWeight: isSelected ? 700 : 500,
                      fontSize: '0.82rem',
                      color: isSelected ? 'var(--brand-primary)' : 'var(--text-primary)',
                      cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s',
                      minHeight: 40,
                      WebkitTapHighlightColor: 'transparent',
                    }}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--surface-alt)'; }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                  >
                    {isSelected && (
                      <span style={{ marginRight: '0.45rem', color: 'var(--brand-primary)' }}>✓</span>
                    )}
                    {type}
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

// ── Generic Custom Dropdown ───────────────────────────────────────────────────
function Dropdown({ value, options, placeholder, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('touchstart', h);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('touchstart', h);
    };
  }, []);

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1 }}>
      <button onClick={() => setOpen(p => !p)} style={{
        width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0.6rem 0.75rem', background: 'var(--card-bg)',
        border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', cursor: 'pointer',
        fontFamily: 'var(--font-body)', fontWeight: value ? 700 : 500, fontSize: '0.82rem',
        color: value ? 'var(--text-primary)' : 'var(--text-muted)',
        minHeight: 44,
        WebkitTapHighlightColor: 'transparent',
      }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.35rem' }}>{value || placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 9999,
          background: 'var(--card-bg)', border: '1.5px solid var(--brand-primary)',
          borderRadius: 'var(--radius-md)', boxShadow: '0 8px 24px rgba(0,0,0,0.22)', overflow: 'hidden',
        }}>
          {options.map(opt => (
            <button key={opt} onClick={() => { onChange(opt); setOpen(false); }} style={{
              display: 'block', width: '100%', padding: '0.65rem 0.75rem',
              background: value === opt ? 'var(--surface-alt)' : 'transparent',
              border: 'none', borderBottom: '1px solid var(--brand-primary)',
              fontFamily: 'var(--font-body)', fontWeight: value === opt ? 700 : 500, fontSize: '0.82rem',
              color: value === opt ? 'var(--brand-primary)' : 'var(--text-primary)',
              cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s',
              minHeight: 44, WebkitTapHighlightColor: 'transparent',
            }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-alt)'}
              onMouseLeave={e => e.currentTarget.style.background = value === opt ? 'var(--surface-alt)' : 'transparent'}
            >{opt}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Pinch-Zoom Image Frame ────────────────────────────────────────────────────
function PhotoFrameCard({ image, onImageChange, onClear }) {
  const inputRef     = useRef(null);
  const containerRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [scale,   setScale]   = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const dragging  = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });
  const lastDist  = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    onImageChange({ url, file });
    setScale(1); setOffsetX(0); setOffsetY(0);
  };

  const onMouseDown = (e) => { if (!image) return; e.preventDefault(); dragging.current = true; lastMouse.current = { x: e.clientX, y: e.clientY }; };
  const onMouseMove = (e) => {
    if (!dragging.current) return;
    setOffsetX(x => x + e.clientX - lastMouse.current.x);
    setOffsetY(y => y + e.clientY - lastMouse.current.y);
    lastMouse.current = { x: e.clientX, y: e.clientY };
  };
  const onMouseUp = () => { dragging.current = false; };

  const onWheel = (e) => {
    if (!image) return;
    e.preventDefault();
    setScale(s => Math.min(5, Math.max(0.5, s + (e.deltaY > 0 ? -0.08 : 0.08))));
  };

  const getTouchDist = (t) => Math.sqrt((t[0].clientX - t[1].clientX) ** 2 + (t[0].clientY - t[1].clientY) ** 2);
  const onTouchStart = (e) => {
    if (!image) return;
    if (e.touches.length === 2) lastDist.current = getTouchDist(e.touches);
    else lastMouse.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchMove = (e) => {
    if (!image) return;
    e.preventDefault();
    if (e.touches.length === 2 && lastDist.current !== null) {
      const dist = getTouchDist(e.touches);
      setScale(s => Math.min(5, Math.max(0.5, s * (dist / lastDist.current))));
      lastDist.current = dist;
    } else if (e.touches.length === 1) {
      setOffsetX(x => x + e.touches[0].clientX - lastMouse.current.x);
      setOffsetY(y => y + e.touches[0].clientY - lastMouse.current.y);
      lastMouse.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };
  const onTouchEnd = () => { lastDist.current = null; };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('touchmove', onTouchMove); };
  }, [image]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetTransform = () => { setScale(1); setOffsetX(0); setOffsetY(0); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <div
        ref={containerRef}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => { setHovered(false); dragging.current = false; }}
        onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        onClick={() => !image && inputRef.current?.click()}
        style={{
          position: 'relative', width: '100%', aspectRatio: '4 / 3',
          borderRadius: 'var(--radius-lg)',
          border: `2px ${image ? 'solid' : 'dashed'} var(--brand-primary)`,
          background: image ? '#000' : hovered ? 'var(--surface-alt)' : 'var(--background-subtle)',
          overflow: 'hidden',
          cursor: image ? (dragging.current ? 'grabbing' : 'grab') : 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'background 0.18s', flexShrink: 0, userSelect: 'none', touchAction: 'none',
        }}
      >
        <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
        {image ? (
          <>
            <img src={image.url} alt="Challenge" draggable={false} style={{
              position: 'absolute', width: '100%', height: '100%', objectFit: 'contain',
              transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})`,
              transformOrigin: 'center center', pointerEvents: 'none',
            }} />
            <div style={{
              position: 'absolute', inset: 0,
              background: hovered ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0)',
              transition: 'background 0.18s', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem',
            }}>
              {hovered && <div style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 600, color: 'rgba(255,255,255,0.9)', background: 'rgba(0,0,0,0.5)', borderRadius: 'var(--radius-pill)', padding: '0.18rem 0.6rem', letterSpacing: '0.03em' }}>Drag to reposition · Scroll to zoom</div>}
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }} style={{ padding: '0.4rem 0.85rem', background: 'var(--brand-primary)', border: 'none', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: 'var(--text-inverse)', WebkitTapHighlightColor: 'transparent' }}>Replace</button>
                <button onClick={(e) => { e.stopPropagation(); onClear(); resetTransform(); }} style={{ padding: '0.4rem 0.85rem', background: 'rgba(239,68,68,0.9)', border: 'none', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.72rem', color: '#fff', WebkitTapHighlightColor: 'transparent' }}>Remove</button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: hovered ? 'var(--brand-primary)' : 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', display: 'grid', placeItems: 'center', transition: 'background 0.18s' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={hovered ? 'var(--text-inverse)' : 'var(--brand-primary)'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'stroke 0.18s' }}>
                <rect x="3" y="3" width="18" height="18" rx="3" ry="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
              </svg>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.85rem', color: hovered ? 'var(--brand-primary)' : 'var(--text-primary)' }}>Add cover image</p>
              <p style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>Drag · Scroll to zoom · Pinch on touch</p>
            </div>
          </div>
        )}
      </div>
      {image && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <button onClick={() => setScale(s => Math.max(0.5, +(s - 0.15).toFixed(2)))} style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', cursor: 'pointer', display: 'grid', placeItems: 'center', color: 'var(--text-primary)', fontSize: '1rem', lineHeight: 1, flexShrink: 0, WebkitTapHighlightColor: 'transparent' }}>−</button>
          <input type="range" min={50} max={500} step={1} value={Math.round(scale * 100)} onChange={e => setScale(parseInt(e.target.value) / 100)} style={{ flex: 1, accentColor: 'var(--brand-primary)', cursor: 'pointer', height: 4 }} />
          <button onClick={() => setScale(s => Math.min(5, +(s + 0.15).toFixed(2)))} style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', cursor: 'pointer', display: 'grid', placeItems: 'center', color: 'var(--text-primary)', fontSize: '1rem', lineHeight: 1, flexShrink: 0, WebkitTapHighlightColor: 'transparent' }}>+</button>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', width: 36, textAlign: 'right', flexShrink: 0 }}>{Math.round(scale * 100)}%</span>
          <button onClick={resetTransform} style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.63rem', fontWeight: 600, color: 'var(--text-muted)', padding: '0 0.2rem', flexShrink: 0, textDecoration: 'underline', WebkitTapHighlightColor: 'transparent' }} onMouseEnter={e => e.currentTarget.style.color = 'var(--brand-primary)'} onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}>Reset</button>
        </div>
      )}
    </div>
  );
}

// ── Pill QR Toggle ────────────────────────────────────────────────────────────
function QRToggle({ value, onChange }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', borderRadius: '999px', border: '2px solid var(--brand-primary)', padding: '3px', background: 'var(--card-bg)', flexShrink: 0, gap: 0 }}>
      {['QR', 'No QR'].map(opt => (
        <button key={opt} onClick={() => onChange(opt)} style={{
          padding: '0.4rem 1rem', borderRadius: '999px',
          background: value === opt ? 'var(--brand-primary)' : 'transparent',
          border: 'none', cursor: 'pointer',
          fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem',
          color: value === opt ? 'var(--text-inverse)' : 'var(--text-muted)',
          transition: 'background 0.18s, color 0.18s', whiteSpace: 'nowrap',
          minHeight: 36, WebkitTapHighlightColor: 'transparent',
        }}>{opt}</button>
      ))}
    </div>
  );
}

// ── SDG Chip ──────────────────────────────────────────────────────────────────
function SDGChip({ tag, selected, onToggle }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button onClick={() => onToggle(tag)} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} style={{
      display: 'inline-flex', alignItems: 'center', padding: '0.3rem 0.7rem',
      background: selected ? 'var(--brand-primary)' : hovered ? 'var(--surface-alt)' : 'var(--background-subtle)',
      border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', flexShrink: 0,
      fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: selected ? 700 : 600,
      color: selected ? 'var(--text-inverse)' : hovered ? 'var(--brand-primary)' : 'var(--text-secondary)',
      transition: 'background 0.13s, color 0.13s, opacity 0.13s',
      opacity: selected || hovered ? 1 : 0.55,
      minHeight: 34, WebkitTapHighlightColor: 'transparent',
    }}>{tag}</button>
  );
}

// ── Publish status labels ─────────────────────────────────────────────────────
const PUBLISH_STAGES = {
  idle:        { label: 'Publish',          pct: 0   },
  uploading:   { label: 'Uploading image…', pct: 40  },
  saving:      { label: 'Saving…',          pct: 80  },
  done:        { label: 'Published!',       pct: 100 },
};

const DRAFT_STAGES = {
  idle:      { label: 'Save as Draft', pct: 0   },
  uploading: { label: 'Uploading…',    pct: 40  },
  saving:    { label: 'Saving draft…', pct: 80  },
  done:      { label: 'Draft saved!',  pct: 100 },
};

// ── Field completion checklist ────────────────────────────────────────────────
function getMissingFields({ coverImage, challengeName, challengeType, points, startDate, endDate, description, frequency, difficulty, instructions, selectedTags }) {
  return {
    coverImage:    !coverImage,
    challengeName: !challengeName.trim(),
    challengeType: !challengeType,
    points:        !points,
    startDate:     !startDate,
    endDate:       !endDate,
    description:   !description.trim(),
    frequency:     !frequency,
    difficulty:    !difficulty,
    instructions:  !instructions.trim(),
    sdgTags:       selectedTags.size === 0,
  };
}

const FIELD_LABELS = {
  coverImage:    'Cover image',
  challengeName: 'Challenge name',
  challengeType: 'Challenge type',
  points:        'Points',
  startDate:     'Start date',
  endDate:       'End date',
  description:   'Description',
  frequency:     'Frequency',
  difficulty:    'Difficulty',
  instructions:  'Instructions',
  sdgTags:       'At least one SDG hashtag',
};

// ── Shared challenge builder ──────────────────────────────────────────────────
function buildChallenge({ challengeName, challengeType, points, startDate, endDate, description, frequency, difficulty, instructions, selectedTags, qrMode, coverImage, status }) {
  return {
    id:              `challenge_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name:            challengeName.trim(),
    type:            challengeType,
    points:          points ? parseInt(points, 10) : 0,
    startDate:       startDate ? startDate.toISOString() : null,
    endDate:         endDate   ? endDate.toISOString()   : null,
    description:     description.trim(),
    frequency,
    difficulty,
    instructions:    instructions.trim(),
    tags:            Array.from(selectedTags),
    qrMode,
    coverImage,
    publishedAt:     status === 'draft' ? null : Date.now(),
    submissionCount: 0,
    scope:           'all',
    status,
  };
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function NewChallengeModal({ onClose, onPublish, onSaveDraft, adminUid }) {
  const hasPublishHandler   = typeof onPublish   === 'function';
  const hasDraftHandler     = typeof onSaveDraft === 'function';
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!hasPublishHandler) {
      console.warn(
        '[NewChallengeModal] The `onPublish` prop is missing or not a function.\n' +
        'This modal must be rendered from page.js with onPublish={handlePublish}.\n' +
        'Do NOT render <NewChallengeModal> inside child components like SummaryCardsComponent.\n' +
        'The Publish button will be disabled until a valid handler is provided.'
      );
    }
  }, [hasPublishHandler]);

  const [closing,        setClosing]        = useState(false);
  const [publishStage,   setPublishStage]   = useState('idle');
  const [draftStage,     setDraftStage]     = useState('idle');
  const [publishError,   setPublishError]   = useState(null);
  const [challengeName,  setChallengeName]  = useState('');
  const [challengeType,  setChallengeType]  = useState('');
  const [points,         setPoints]         = useState('');
  const [startDate,      setStartDate]      = useState(null);
  const [endDate,        setEndDate]        = useState(null);
  const [description,    setDescription]    = useState('');
  const [frequency,      setFrequency]      = useState('');
  const [difficulty,     setDifficulty]     = useState('');
  const [instructions,   setInstructions]   = useState('');
  const [selectedTags,   setSelectedTags]   = useState(new Set());
  const [qrMode,         setQrMode]         = useState('QR');
  const [coverImage,     setCoverImage]     = useState(null);
  const [showChecklist,  setShowChecklist]  = useState(false);

  const sdgRef      = useRef(null);
  const overlayRef  = useRef(null);
  const [sdgHeight, setSdgHeight] = useState(null);

  const isPublishing = publishStage !== 'idle' && publishStage !== 'done';
  const isDrafting   = draftStage   !== 'idle' && draftStage   !== 'done';
  const isBusy       = isPublishing || isDrafting;

  const missingFields = getMissingFields({
    coverImage, challengeName, challengeType, points,
    startDate, endDate, description, frequency, difficulty,
    instructions, selectedTags,
  });
  const missingKeys   = Object.keys(missingFields).filter(k => missingFields[k]);
  const allFieldsDone = missingKeys.length === 0;

  useEffect(() => {
    if (!sdgRef.current) return;
    const ro = new ResizeObserver(() => setSdgHeight(sdgRef.current?.offsetHeight ?? null));
    ro.observe(sdgRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !isBusy) handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [isBusy]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    if (isBusy) return;
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose, isBusy]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };
  const toggleTag = (tag) => setSelectedTags(prev => { const n = new Set(prev); n.has(tag) ? n.delete(tag) : n.add(tag); return n; });
  const clearCoverImage = () => {
    if (coverImage?.url?.startsWith('blob:')) URL.revokeObjectURL(coverImage.url);
    setCoverImage(null);
  };

  // ── Upload helper ─────────────────────────────────────────────────────────
  const resolveImage = async (setStageFn) => {
    if (!coverImage?.file) return { resolved: null };
    setStageFn('uploading');
    const uid          = adminUid ?? 'unknown';
    const uploadResult = await uploadCoverImage(coverImage.file, uid);
    if (uploadResult.error) return { error: `Image upload failed: ${uploadResult.error}` };
    URL.revokeObjectURL(coverImage.url);
    return { resolved: { url: uploadResult.url, publicId: uploadResult.publicId } };
  };

  // ── Publish ───────────────────────────────────────────────────────────────
  const handlePublish = useCallback(async () => {
    if (isBusy) return;
    if (!allFieldsDone) { setShowChecklist(true); return; }
    if (!hasPublishHandler) {
      setPublishError('Configuration error: onPublish handler is not connected.');
      return;
    }
    setPublishError(null);
    setShowChecklist(false);

    const { resolved: resolvedCover, error: imgErr } = await resolveImage(setPublishStage);
    if (imgErr) { setPublishError(imgErr); setPublishStage('idle'); return; }

    setPublishStage('saving');
    const newChallenge = buildChallenge({
      challengeName, challengeType, points, startDate, endDate,
      description, frequency, difficulty, instructions, selectedTags,
      qrMode, coverImage: resolvedCover, status: undefined,
    });

    try {
      const result = await onPublish(newChallenge);
      if (result?.error) throw new Error(result.error);
      setPublishStage('done');
      setTimeout(() => { setClosing(true); setTimeout(() => onClose?.(), 220); }, 600);
    } catch (err) {
      console.error('[NewChallengeModal] publish failed:', err);
      setPublishError(err.message || 'Failed to save challenge. Please try again.');
      setPublishStage('idle');
    }
  }, [
    challengeName, challengeType, points, startDate, endDate,
    description, frequency, difficulty, instructions, selectedTags,
    qrMode, coverImage, onPublish, onClose, adminUid, isBusy,
    hasPublishHandler, allFieldsDone,
  ]);

  // ── Save as Draft ─────────────────────────────────────────────────────────
  const handleSaveDraft = useCallback(async () => {
    if (isBusy) return;
    if (!challengeName.trim()) {
      setPublishError('Please enter a challenge name before saving as draft.');
      return;
    }
    setPublishError(null);
    setShowChecklist(false);

    const { resolved: resolvedCover, error: imgErr } = await resolveImage(setDraftStage);
    if (imgErr) { setPublishError(imgErr); setDraftStage('idle'); return; }

    setDraftStage('saving');
    const draftChallenge = buildChallenge({
      challengeName, challengeType, points, startDate, endDate,
      description, frequency, difficulty, instructions, selectedTags,
      qrMode, coverImage: resolvedCover, status: 'draft',
    });

    try {
      if (hasDraftHandler) {
        const result = await onSaveDraft(draftChallenge);
        if (result?.error) throw new Error(result.error);
      } else if (hasPublishHandler) {
        const result = await onPublish(draftChallenge);
        if (result?.error) throw new Error(result.error);
      } else {
        throw new Error('No handler configured for saving drafts.');
      }
      setDraftStage('done');
      setTimeout(() => { setClosing(true); setTimeout(() => onClose?.(), 220); }, 700);
    } catch (err) {
      console.error('[NewChallengeModal] draft save failed:', err);
      setPublishError(err.message || 'Failed to save draft. Please try again.');
      setDraftStage('idle');
    }
  }, [
    challengeName, challengeType, points, startDate, endDate,
    description, frequency, difficulty, instructions, selectedTags,
    qrMode, coverImage, onPublish, onSaveDraft, onClose, adminUid,
    isBusy, hasPublishHandler, hasDraftHandler,
  ]);

  const publishSt = PUBLISH_STAGES[publishStage] ?? PUBLISH_STAGES.idle;
  const draftSt   = DRAFT_STAGES[draftStage]     ?? DRAFT_STAGES.idle;
  const canPublish = allFieldsDone && !isBusy && hasPublishHandler;

  const textareaBase = {
    width: '100%', boxSizing: 'border-box',
    fontFamily: 'var(--font-body)', fontSize: '0.85rem',
    color: 'var(--text-primary)', background: 'var(--card-bg)',
    border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
    padding: '0.65rem 0.8rem', outline: 'none', resize: 'none',
    lineHeight: 1.5, scrollbarWidth: 'none', overflowY: 'auto',
    WebkitAppearance: 'none',
  };

  const inputStyle = {
    width: '100%', boxSizing: 'border-box',
    fontFamily: 'var(--font-body)', fontSize: '0.9rem',
    color: 'var(--text-primary)', background: 'var(--card-bg)',
    border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
    padding: '0.6rem 0.75rem', outline: 'none',
    minHeight: 44, WebkitAppearance: 'none',
  };

  const modalStyle = isMobile ? {
    background: 'var(--card-bg)', border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
    boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: '100%',
    height: '95dvh', maxHeight: '95dvh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    position: 'relative',
    animation: closing ? 'ncSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'ncMobileSlideIn 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards',
  } : {
    background: 'var(--card-bg)', border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl)', boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: 1000, maxHeight: '94vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    animation: closing ? 'ncSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'ncSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
    position: 'relative',
  };

  const overlayStyle = {
    position: 'fixed', inset: 0, zIndex: 9998,
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
    display: 'flex',
    alignItems: isMobile ? 'flex-end' : 'center',
    justifyContent: 'center',
    padding: isMobile ? 0 : '1rem',
    animation: closing ? 'ncFadeOut 0.22s ease forwards' : 'ncFadeIn 0.22s ease forwards',
  };

  return createPortal(
    <div ref={overlayRef} onClick={handleOverlayClick} style={overlayStyle}>
      <div style={modalStyle}>

        {/* Progress bar */}
        {isBusy && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'var(--surface-alt)', zIndex: 11 }}>
            <div style={{ height: '100%', width: `${isPublishing ? publishSt.pct : draftSt.pct}%`, background: isDrafting ? '#a78bfa' : 'var(--brand-primary)', transition: 'width 0.4s ease', borderRadius: '0 2px 2px 0' }} />
          </div>
        )}

        {/* Mobile drag handle */}
        {isMobile && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '0.65rem', paddingBottom: '0.1rem', flexShrink: 0 }}>
            <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--card-border)' }} />
          </div>
        )}

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: isMobile ? '0.75rem 1rem 0.5rem' : '1.25rem 1.75rem 0',
          flexShrink: 0,
        }}>
          <h2 style={{
            margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: isMobile ? '1.05rem' : '1.15rem', color: 'var(--brand-primary)',
            letterSpacing: '-0.01em',
          }}>
            New Challenge
          </h2>
          <button
            onClick={handleClose}
            disabled={isBusy}
            style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)',
              display: 'grid', placeItems: 'center', cursor: isBusy ? 'not-allowed' : 'pointer',
              color: 'var(--text-muted)', transition: 'background 0.15s, color 0.15s',
              opacity: isBusy ? 0.4 : 1, flexShrink: 0,
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '0.75rem 1rem 1rem' : '1.25rem 1.75rem 1.75rem', scrollbarWidth: 'none' }}>

          {/* ── DESKTOP: two-column grid ── */}
          {!isMobile && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.45fr', gap: '1.5rem', alignItems: 'start' }}>
              {/* LEFT */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="coverImage">Cover Image</FieldLabel>
                  <PhotoFrameCard image={coverImage} onImageChange={setCoverImage} onClear={clearCoverImage} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="instructions">Instructions</FieldLabel>
                  <textarea
                    placeholder="Explain how to Participate..."
                    value={instructions} onChange={e => setInstructions(e.target.value)}
                    style={{ ...textareaBase, fontStyle: 'italic', height: sdgHeight ? `${sdgHeight}px` : '160px', minHeight: '100px' }}
                  />
                </div>
              </div>

              {/* RIGHT */}
              <DesktopRightColumn
                challengeName={challengeName} setChallengeName={setChallengeName}
                challengeType={challengeType} setChallengeType={setChallengeType}
                points={points} setPoints={setPoints}
                startDate={startDate} setStartDate={setStartDate}
                endDate={endDate} setEndDate={setEndDate}
                description={description} setDescription={setDescription}
                frequency={frequency} setFrequency={setFrequency}
                difficulty={difficulty} setDifficulty={setDifficulty}
                selectedTags={selectedTags} toggleTag={toggleTag} setSelectedTags={setSelectedTags}
                sdgRef={sdgRef}
                hasPublishHandler={hasPublishHandler}
                showChecklist={showChecklist} allFieldsDone={allFieldsDone}
                missingKeys={missingKeys} missingFields={missingFields}
                publishError={publishError}
                qrMode={qrMode} setQrMode={setQrMode}
                canPublish={canPublish} isBusy={isBusy} isPublishing={isPublishing} isDrafting={isDrafting}
                handlePublish={handlePublish} handleSaveDraft={handleSaveDraft}
                publishSt={publishSt} draftSt={draftSt}
                textareaBase={textareaBase} inputStyle={inputStyle}
              />
            </div>
          )}

          {/* ── MOBILE: single column ── */}
          {isMobile && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>

              {/* Challenge name */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <FieldLabel fieldKey="challengeName">Challenge Name</FieldLabel>
                <input
                  type="text" placeholder="Challenge Name"
                  value={challengeName} onChange={e => setChallengeName(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 700, color: 'var(--brand-primary)', background: 'transparent', border: 'none', borderBottom: '2px solid var(--brand-primary)', borderRadius: 0, padding: '0.3rem 0', letterSpacing: '-0.01em', lineHeight: 1.2, minHeight: 0 }}
                />
              </div>

              {/* Cover image */}
              <div>
                <FieldLabel fieldKey="coverImage" style={{ marginBottom: '0.4rem' }}>Cover Image</FieldLabel>
                <PhotoFrameCard image={coverImage} onImageChange={setCoverImage} onClear={clearCoverImage} />
              </div>

              {/* Type + Points */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="challengeType">Type</FieldLabel>
                  <ChallengeTypeDropdown value={challengeType} onChange={setChallengeType} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="points">Points</FieldLabel>
                  <input type="number" min={0} placeholder="Points" value={points} onChange={e => setPoints(e.target.value.replace(/[^0-9]/g, ''))} style={inputStyle} />
                </div>
              </div>

              {/* Schedule */}
              <div>
                <FieldLabel fieldKey="schedule" style={{ marginBottom: '0.4rem' }}>Schedule</FieldLabel>
                <SchedulePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate} />
              </div>

              {/* Description */}
              <div>
                <FieldLabel fieldKey="description" style={{ marginBottom: '0.4rem' }}>Description</FieldLabel>
                <textarea placeholder="Description..." value={description} onChange={e => setDescription(e.target.value)} style={{ ...textareaBase, fontStyle: 'italic', height: '90px' }} />
              </div>

              {/* Instructions */}
              <div>
                <FieldLabel fieldKey="instructions" style={{ marginBottom: '0.4rem' }}>Instructions</FieldLabel>
                <textarea placeholder="Explain how to Participate..." value={instructions} onChange={e => setInstructions(e.target.value)} style={{ ...textareaBase, fontStyle: 'italic', height: '90px' }} />
              </div>

              {/* Frequency + Difficulty */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="frequency">Frequency</FieldLabel>
                  <Dropdown value={frequency} options={FREQUENCY_OPTS} placeholder="Frequency" onChange={setFrequency} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="difficulty">Difficulty</FieldLabel>
                  <Dropdown value={difficulty} options={DIFFICULTY_OPTS} placeholder="Difficulty" onChange={setDifficulty} />
                </div>
              </div>

              {/* SDG Tags */}
              <div ref={sdgRef}>
                <FieldLabel fieldKey="sdgTags" style={{ marginBottom: '0.45rem' }}>SDG Hashtags</FieldLabel>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.65rem' }}>
                  {SDG_TAGS.map(tag => <SDGChip key={tag} tag={tag} selected={selectedTags.has(tag)} onToggle={toggleTag} />)}
                </div>
                {selectedTags.size > 0 && (
                  <button onClick={() => setSelectedTags(new Set())} style={{ marginTop: '0.3rem', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', padding: 0, minHeight: 36, WebkitTapHighlightColor: 'transparent' }}>
                    Clear selection ({selectedTags.size})
                  </button>
                )}
              </div>

              {/* Warnings / errors */}
              {!hasPublishHandler && (
                <div style={{ padding: '0.55rem 0.85rem', background: 'rgba(234,179,8,0.1)', border: '1.5px solid #ca8a04', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 600, color: '#ca8a04', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                  onPublish prop is missing.
                </div>
              )}

              {showChecklist && !allFieldsDone && (
                <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(239,68,68,0.07)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                    </svg>
                    <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.8rem', color: '#ef4444' }}>
                      Complete all fields before publishing:
                    </span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {missingKeys.map(key => (
                      <li key={key} style={{ fontFamily: 'var(--font-body)', fontSize: '0.76rem', fontWeight: 600, color: '#ef4444' }}>
                        {FIELD_LABELS[key]}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {publishError && (
                <div style={{ padding: '0.55rem 0.85rem', background: 'rgba(239,68,68,0.1)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.8rem', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  {publishError}
                </div>
              )}

              <div style={{ height: '0.5rem' }} />
            </div>
          )}
        </div>

        {/* ── Sticky footer (mobile) ── */}
        {isMobile && (
          <div style={{
            display: 'flex', flexDirection: 'column', gap: '0.5rem',
            padding: '0.85rem 1rem',
            borderTop: '1.5px solid var(--card-border)',
            background: 'var(--card-bg)', flexShrink: 0,
          }}>
            {/* Row 1: QR toggle + progress counter */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <FieldTooltip fieldKey="qrMode" />
                <QRToggle value={qrMode} onChange={setQrMode} />
              </div>
              {!allFieldsDone && (
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {Object.keys(missingFields).length - missingKeys.length}/{Object.keys(missingFields).length}
                </span>
              )}
            </div>

            {/* Row 2: Draft + Publish buttons */}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {/* Save as Draft */}
              <button
                onClick={handleSaveDraft}
                disabled={isBusy || !challengeName.trim()}
                style={{
                  flex: 1, padding: '0.55rem 0.75rem',
                  background: isDrafting ? 'rgba(167,139,250,0.15)' : 'transparent',
                  border: `1.5px solid ${!challengeName.trim() ? 'var(--card-border)' : '#a78bfa'}`,
                  borderRadius: 'var(--radius-md)', cursor: (isBusy || !challengeName.trim()) ? 'not-allowed' : 'pointer',
                  fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.82rem',
                  color: !challengeName.trim() ? 'var(--text-muted)' : '#a78bfa',
                  opacity: isBusy ? 0.7 : !challengeName.trim() ? 0.45 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem',
                  minHeight: 44,
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                {isDrafting ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'ncDraftSpin 0.7s linear infinite', flexShrink: 0 }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                )}
                {draftSt.label}
              </button>

              {/* Publish */}
              <button
                onClick={handlePublish}
                disabled={isBusy}
                style={{
                  flex: 1, padding: '0.55rem 0.75rem',
                  background: canPublish ? 'var(--brand-primary)' : 'var(--surface-alt)',
                  border: `2px solid ${canPublish ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.1))'}`,
                  borderRadius: 'var(--radius-md)', cursor: isBusy ? 'not-allowed' : 'pointer',
                  fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem',
                  color: canPublish ? 'var(--text-inverse)' : 'var(--text-muted)',
                  opacity: isBusy ? 0.8 : 1,
                  minHeight: 44,
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                {publishSt.label}
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes ncFadeIn         { from { opacity: 0; } to { opacity: 1; } }
        @keyframes ncFadeOut        { from { opacity: 1; } to { opacity: 0; } }
        @keyframes ncSlideIn        { from { opacity: 0; transform: scale(0.95) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes ncMobileSlideIn  { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes ncSlideOut       { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
        @keyframes ncDraftSpin      { to { transform: rotate(360deg); } }
        textarea::placeholder { color: var(--text-muted); font-style: italic; }
        input::placeholder    { color: var(--text-muted); }
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        input[type=number] { -moz-appearance: textfield; }
        * { -webkit-overflow-scrolling: touch; }
      `}</style>
    </div>,
    document.body
  );
}

// ── Desktop right column ──────────────────────────────────────────────────────
function DesktopRightColumn({
  challengeName, setChallengeName,
  challengeType, setChallengeType,
  points, setPoints,
  startDate, setStartDate, endDate, setEndDate,
  description, setDescription,
  frequency, setFrequency, difficulty, setDifficulty,
  selectedTags, toggleTag, setSelectedTags,
  sdgRef, hasPublishHandler,
  showChecklist, allFieldsDone, missingKeys, missingFields,
  publishError, qrMode, setQrMode,
  canPublish, isBusy, isPublishing, isDrafting,
  handlePublish, handleSaveDraft,
  publishSt, draftSt,
  textareaBase, inputStyle,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>

      {/* Challenge name */}
      <div style={{ paddingBottom: '0.15rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
          <FieldTooltip fieldKey="challengeName" />
        </div>
        <input
          type="text" placeholder="Challenge Name"
          value={challengeName} onChange={e => setChallengeName(e.target.value)}
          style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.4rem, 3vw, 2rem)', fontWeight: 700, color: 'var(--brand-primary)', background: 'transparent', border: 'none', borderBottom: '2px solid var(--brand-primary)', outline: 'none', width: '100%', padding: '0.3rem 0', letterSpacing: '-0.01em', lineHeight: 1.2 }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {/* Type */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <FieldLabel fieldKey="challengeType">Challenge Type</FieldLabel>
            <ChallengeTypeDropdown value={challengeType} onChange={setChallengeType} />
          </div>
          {/* Points */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <FieldLabel fieldKey="points">Points Allotted</FieldLabel>
            <input type="number" min={0} placeholder="e.g. 50" value={points} onChange={e => setPoints(e.target.value.replace(/[^0-9]/g, ''))} style={inputStyle} />
          </div>
        </div>
        {/* Schedule */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <FieldLabel fieldKey="schedule">Schedule</FieldLabel>
          <SchedulePicker startDate={startDate} endDate={endDate} onStartChange={setStartDate} onEndChange={setEndDate} />
        </div>
      </div>

      {/* Description */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        <FieldLabel fieldKey="description">Description</FieldLabel>
        <textarea placeholder="Description..." value={description} onChange={e => setDescription(e.target.value)} style={{ ...textareaBase, fontStyle: 'italic', height: '110px' }} />
      </div>

      {/* Frequency + Difficulty */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <FieldLabel fieldKey="frequency">Frequency</FieldLabel>
          <Dropdown value={frequency} options={FREQUENCY_OPTS} placeholder="Frequency" onChange={setFrequency} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <FieldLabel fieldKey="difficulty">Difficulty</FieldLabel>
          <Dropdown value={difficulty} options={DIFFICULTY_OPTS} placeholder="Difficulty" onChange={setDifficulty} />
        </div>
      </div>

      {/* SDG Tags */}
      <div ref={sdgRef}>
        <FieldLabel fieldKey="sdgTags" style={{ marginBottom: '0.45rem' }}>SDG Hashtags</FieldLabel>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)', padding: '0.6rem' }}>
          {SDG_TAGS.map(tag => <SDGChip key={tag} tag={tag} selected={selectedTags.has(tag)} onToggle={toggleTag} />)}
        </div>
        {selectedTags.size > 0 && (
          <button onClick={() => setSelectedTags(new Set())} style={{ marginTop: '0.3rem', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', padding: 0 }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--brand-primary)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
          >Clear selection ({selectedTags.size})</button>
        )}
      </div>

      {/* Warning: missing handler */}
      {!hasPublishHandler && (
        <div style={{ padding: '0.55rem 0.85rem', background: 'rgba(234,179,8,0.1)', border: '1.5px solid #ca8a04', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 600, color: '#ca8a04', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          Misconfigured: <code style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>onPublish</code> prop is missing.
        </div>
      )}

      {/* Validation checklist */}
      {showChecklist && !allFieldsDone && (
        <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(239,68,68,0.07)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: '#ef4444' }}>
              Please complete all fields before publishing:
            </span>
          </div>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {missingKeys.map(key => (
              <li key={key} style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', fontWeight: 600, color: '#ef4444' }}>
                {FIELD_LABELS[key]}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Publish error */}
      {publishError && (
        <div style={{ padding: '0.55rem 0.85rem', background: 'rgba(239,68,68,0.1)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {publishError}
        </div>
      )}

      {/* Action row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.65rem', paddingTop: '0.25rem', flexWrap: 'wrap' }}>

        {/* QR toggle with tooltip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <FieldTooltip fieldKey="qrMode" />
          <QRToggle value={qrMode} onChange={setQrMode} />
        </div>

        {/* Field progress counter */}
        {!allFieldsDone && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            {Object.keys(missingFields).length - missingKeys.length}/{Object.keys(missingFields).length} fields
          </div>
        )}

        {/* Save as Draft */}
        <button
          onClick={handleSaveDraft}
          disabled={isBusy || !challengeName.trim()}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.5rem 1.15rem',
            background: isDrafting ? 'rgba(167,139,250,0.12)' : 'transparent',
            border: `1.5px solid ${!challengeName.trim() ? 'var(--card-border)' : '#a78bfa'}`,
            borderRadius: 'var(--radius-md)',
            cursor: (isBusy || !challengeName.trim()) ? 'not-allowed' : 'pointer',
            fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem',
            color: !challengeName.trim() ? 'var(--text-muted)' : '#a78bfa',
            opacity: isBusy ? 0.7 : !challengeName.trim() ? 0.45 : 1,
            transition: 'background 0.15s, border-color 0.15s, opacity 0.15s',
            WebkitTapHighlightColor: 'transparent',
          }}
          title={!challengeName.trim() ? 'Enter a challenge name to save as draft' : 'Save this challenge as a draft (not visible to students yet)'}
          onMouseEnter={e => { if (!isBusy && challengeName.trim()) e.currentTarget.style.background = 'rgba(167,139,250,0.1)'; }}
          onMouseLeave={e => { if (!isDrafting) e.currentTarget.style.background = 'transparent'; }}
        >
          {isDrafting ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'ncDraftSpin 0.7s linear infinite', flexShrink: 0 }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          )}
          {draftSt.label}
        </button>

        {/* Publish */}
        <button
          onClick={handlePublish}
          disabled={isBusy}
          title={
            !hasPublishHandler
              ? 'onPublish prop is not connected — render this modal from page.js'
              : !allFieldsDone
                ? `${missingKeys.length} required field${missingKeys.length > 1 ? 's' : ''} missing`
                : undefined
          }
          style={{
            display: 'flex', alignItems: 'center', gap: '0.45rem',
            padding: '0.55rem 1.5rem',
            background: canPublish ? 'var(--brand-primary)' : 'var(--surface-alt)',
            border: `2px solid ${canPublish ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.1))'}`,
            borderRadius: 'var(--radius-md)', cursor: isBusy ? 'not-allowed' : 'pointer',
            fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem',
            color: canPublish ? 'var(--text-inverse)' : 'var(--text-muted)',
            letterSpacing: '0.02em', boxShadow: canPublish ? 'var(--card-shadow)' : 'none',
            transition: 'background 0.15s, transform 0.15s, box-shadow 0.15s, opacity 0.15s',
            opacity: isBusy ? 0.8 : 1, minWidth: 120,
            WebkitTapHighlightColor: 'transparent',
          }}
          onMouseEnter={e => { if (canPublish) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; } }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = canPublish ? 'var(--card-shadow)' : 'none'; }}
        >
          {publishSt.label}
        </button>
      </div>
    </div>
  );
}