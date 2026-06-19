'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

// ── College Department Options ────────────────────────────────────────────────
const COLLEGE_DEPTS = ['CCIT', 'COE', 'COAH', 'COA', 'CBA', 'CTHM', 'CEAS'];

// ── Field tooltip definitions ─────────────────────────────────────────────────
const FIELD_TOOLTIPS = {
  profilePicture: {
    title: 'Profile Picture',
    body: 'Upload a profile photo for this campus admin. This image will be shown on their account card and anywhere their profile is displayed.',
  },
  firstName: {
    title: 'First Name',
    body: "The admin's given name. Used for display and identification across the platform.",
  },
  lastName: {
    title: 'Last Name',
    body: "The admin's family name. Combined with the first name to form their full display name.",
  },
  password: {
    title: 'Password',
    body: 'Set the initial login password for this admin account. The admin can change this after their first login. Use a strong, unique password.',
  },
  collegeDept: {
    title: 'College Department',
    body: "The college or department this admin is affiliated with. This helps scope their responsibilities and permissions on the platform.",
  },
  facultyId: {
    title: 'Faculty ID',
    body: "The admin's official faculty ID number. This serves as their unique institutional identifier.",
  },
  contactNumbers: {
    title: 'Contact Numbers',
    body: 'Primary and secondary contact numbers for this admin. Used for verification and emergency communications.',
  },
  alternativeEmails: {
    title: 'Alternative Emails',
    body: 'Backup email addresses for this admin. Used for account recovery and important notifications if the primary email is unavailable.',
  },
};

// ── Missing fields checker ────────────────────────────────────────────────────
function getMissingFields({ firstName, lastName, password, collegeDept, facultyId, contact1, email1 }) {
  return {
    firstName:   !firstName.trim(),
    lastName:    !lastName.trim(),
    password:    !password.trim(),
    collegeDept: !collegeDept,
    facultyId:   !facultyId.trim(),
    contact1:    !contact1.trim(),
    email1:      !email1.trim(),
  };
}

const FIELD_LABELS = {
  firstName:   'First name',
  lastName:    'Last name',
  password:    'Password',
  collegeDept: 'College department',
  facultyId:   'Faculty ID',
  contact1:    'Contact #1',
  email1:      'Email #1',
};

// ── Tooltip Component ─────────────────────────────────────────────────────────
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
      const rect       = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const placement  = spaceBelow < 120 ? 'above' : 'below';
      const left = Math.min(Math.max(8, rect.left - 10), window.innerWidth - 230);
      const top  = placement === 'below' ? rect.bottom + 6 : rect.top - 6;
      setPos({ top, left, placement });
    }
    setVisible(true);
  };

  const hide        = () => { timerRef.current = setTimeout(() => setVisible(false), 120); };
  const cancelHide  = () => clearTimeout(timerRef.current);

  useEffect(() => () => clearTimeout(timerRef.current), []);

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
          color: 'var(--text-muted)', lineHeight: 1,
          transition: 'border-color 0.15s, color 0.15s',
          WebkitTapHighlightColor: 'transparent', padding: 0,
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
            left: pos.left, zIndex: 2147483647, width: 220,
            background: 'var(--card-bg)',
            border: '1.5px solid var(--brand-primary)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
            padding: '0.65rem 0.8rem',
            animation: 'camFadeIn 0.12s ease',
            pointerEvents: 'auto',
          }}
        >
          <p style={{ margin: '0 0 0.25rem', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.72rem', color: 'var(--brand-primary)' }}>{tip.title}</p>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'var(--text-secondary, var(--text-muted))', lineHeight: 1.55 }}>{tip.body}</p>
          <style>{`@keyframes camFadeIn { from { opacity:0; transform:translateY(4px); } to { opacity:1; transform:translateY(0); } }`}</style>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Field Label ───────────────────────────────────────────────────────────────
function FieldLabel({ children, fieldKey, style: extra }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', ...extra }}>
      <p style={{
        margin: 0, fontFamily: 'var(--font-body)', fontWeight: 700,
        fontSize: '0.8rem', color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.05em',
      }}>
        {children}
      </p>
      {fieldKey && <FieldTooltip fieldKey={fieldKey} />}
    </div>
  );
}

// ── Dropdown ──────────────────────────────────────────────────────────────────
function Dropdown({ value, options, placeholder, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('touchstart', h);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('touchstart', h); };
  }, []);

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
          minHeight: 44, WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '0.35rem' }}>{value || placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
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
              onMouseLeave={e => { e.currentTarget.style.background = value === opt ? 'var(--surface-alt)' : 'transparent'; }}
            >{opt}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Profile Picture Upload ────────────────────────────────────────────────────
function ProfilePictureUpload({ image, onImageChange, onClear }) {
  const inputRef  = useRef(null);
  const [hovered, setHovered] = useState(false);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    onImageChange({ url, file });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
      <div
        onClick={() => inputRef.current?.click()}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: 110, height: 110, borderRadius: '50%',
          border: `2.5px ${image ? 'solid' : 'dashed'} var(--brand-primary)`,
          background: image ? '#000' : hovered ? 'var(--surface-alt)' : 'var(--background-subtle)',
          overflow: 'hidden', cursor: 'pointer', position: 'relative',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'background 0.18s, border-color 0.18s',
          flexShrink: 0,
          boxShadow: image ? '0 4px 20px rgba(0,0,0,0.3)' : 'none',
        }}
      >
        <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
        {image ? (
          <>
            <img src={image.url} alt="Profile" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
            {hovered && (
              <div style={{
                position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '0.25rem',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700, color: '#fff', letterSpacing: '0.04em' }}>CHANGE</span>
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={hovered ? 'var(--brand-primary)' : 'var(--text-muted)'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'stroke 0.18s' }}>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.58rem', fontWeight: 700, color: hovered ? 'var(--brand-primary)' : 'var(--text-muted)', letterSpacing: '0.04em', textTransform: 'uppercase', transition: 'color 0.18s' }}>Upload</span>
          </div>
        )}
      </div>
      {image ? (
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button onClick={() => inputRef.current?.click()} style={{
            padding: '0.3rem 0.75rem', background: 'var(--brand-primary)', border: 'none',
            borderRadius: 'var(--radius-pill)', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.68rem',
            color: 'var(--text-inverse)', WebkitTapHighlightColor: 'transparent',
          }}>Replace</button>
          <button onClick={() => { if (image?.url?.startsWith('blob:')) URL.revokeObjectURL(image.url); onClear(); }} style={{
            padding: '0.3rem 0.75rem', background: 'rgba(239,68,68,0.15)', border: '1.5px solid #ef4444',
            borderRadius: 'var(--radius-pill)', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.68rem',
            color: '#ef4444', WebkitTapHighlightColor: 'transparent',
          }}>Remove</button>
        </div>
      ) : (
        <p style={{
          margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem',
          color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.5,
        }}>
          Click to upload a profile photo<br />
          <span style={{ opacity: 0.6 }}>PNG, JPG, WEBP</span>
        </p>
      )}
    </div>
  );
}

// ── Password Input ────────────────────────────────────────────────────────────
function PasswordInput({ value, onChange, style: extraStyle }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input
        type={show ? 'text' : 'password'}
        placeholder="Password"
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{ ...extraStyle, paddingRight: '2.5rem' }}
      />
      <button
        onClick={() => setShow(p => !p)}
        type="button"
        style={{
          position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)',
          background: 'transparent', border: 'none', cursor: 'pointer',
          color: 'var(--text-muted)', display: 'grid', placeItems: 'center', padding: 0,
          transition: 'color 0.15s',
        }}
        onMouseEnter={e => { e.currentTarget.style.color = 'var(--brand-primary)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
      >
        {show ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
            <line x1="1" y1="1" x2="23" y2="23"/>
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
        )}
      </button>
    </div>
  );
}

// ── Section divider ───────────────────────────────────────────────────────────
function SectionDivider({ label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: '0.15rem 0' }}>
      <div style={{ flex: 1, height: '1px', background: 'var(--brand-primary)', opacity: 0.18 }} />
      <span style={{
        fontFamily: 'var(--font-body)', fontSize: '0.6rem', fontWeight: 800,
        color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.1em',
        opacity: 0.6, whiteSpace: 'nowrap',
      }}>{label}</span>
      <div style={{ flex: 1, height: '1px', background: 'var(--brand-primary)', opacity: 0.18 }} />
    </div>
  );
}

// ── useIsMobile ───────────────────────────────────────────────────────────────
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

// ── Upload profile image via existing API ─────────────────────────────────────
async function uploadProfileImage(file, adminUid) {
  const form = new FormData();
  form.append('file',   file);
  form.append('type',   'profile_image');
  form.append('userId', adminUid);
  const res  = await fetch('/api/media/upload', { method: 'POST', credentials: 'include', body: form });
  const data = await res.json();
  if (!res.ok || data.error) return { error: data.error ?? 'Image upload failed.' };
  return { url: data.url, publicId: data.publicId };
}

// ── Spinner / Status Overlay ──────────────────────────────────────────────────
function StatusOverlay({ stage, adminName }) {
  const STAGES = {
    uploading: {
      icon: (
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{ animation: 'camSpin 0.9s linear infinite' }}>
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
      ),
      title:    'Uploading photo…',
      subtitle: 'Saving the profile picture.',
    },
    saving: {
      icon: (
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{ animation: 'camSpin 0.9s linear infinite' }}>
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
      ),
      title:    'Creating account…',
      subtitle: 'Writing to Firebase Auth & Firestore.',
    },
  };

  const s = STAGES[stage];
  if (!s) return null;

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2147483646,
      background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      animation: 'camFadeIn 0.18s ease',
    }}>
      <div style={{
        background: 'var(--card-bg)',
        border: '2px solid var(--brand-primary)',
        borderRadius: 'var(--radius-xl)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
        padding: '2.5rem 2.75rem',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem',
        minWidth: 260, maxWidth: 320, textAlign: 'center',
        animation: 'camSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1)',
      }}>
        {s.icon}
        <div>
          <p style={{
            margin: '0 0 0.25rem',
            fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: '1rem', color: 'var(--brand-primary)',
          }}>{s.title}</p>
          <p style={{
            margin: 0,
            fontFamily: 'var(--font-body)', fontSize: '0.78rem',
            color: 'var(--text-muted)', lineHeight: 1.55,
          }}>{s.subtitle}</p>
          {adminName && (
            <p style={{
              margin: '0.35rem 0 0',
              fontFamily: 'var(--font-body)', fontSize: '0.75rem',
              fontWeight: 700, color: 'var(--text-primary)',
            }}>{adminName}</p>
          )}
        </div>
      </div>
      <style>{`
        @keyframes camFadeIn  { from { opacity:0; }                              to { opacity:1; } }
        @keyframes camSlideIn { from { opacity:0; transform:scale(0.9) translateY(12px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes camSpin    { to   { transform: rotate(360deg); } }
      `}</style>
    </div>,
    document.body
  );
}

// ── Success Modal ─────────────────────────────────────────────────────────────
function SuccessModal({ adminName, email, onDone }) {
  const [closing, setClosing] = useState(false);

  const handleDone = () => {
    setClosing(true);
    setTimeout(() => onDone?.(), 240);
  };

  // Auto-close after 4 s
  useEffect(() => {
    const t = setTimeout(handleDone, 4000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2147483646,
      background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem',
      animation: closing ? 'camFadeOut 0.24s ease forwards' : 'camFadeIn 0.22s ease forwards',
    }}>
      <div style={{
        background: 'var(--card-bg)',
        border: '2px solid var(--brand-primary)',
        borderRadius: 'var(--radius-xl)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
        padding: '2.25rem 2.5rem',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.1rem',
        maxWidth: 360, width: '100%', textAlign: 'center',
        animation: closing ? 'camSlideOut 0.24s cubic-bezier(0.4,0,1,1) forwards' : 'camSlideIn 0.3s cubic-bezier(0.34,1.35,0.64,1) forwards',
      }}>
        {/* Checkmark circle */}
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          background: 'rgba(34,197,94,0.12)',
          border: '2.5px solid #22c55e',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ animation: 'camCheckDraw 0.4s ease 0.1s both' }}>
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>

        <div>
          <p style={{
            margin: '0 0 0.3rem',
            fontFamily: 'var(--font-display)', fontWeight: 800,
            fontSize: '1.05rem', color: 'var(--brand-primary)',
            lineHeight: 1.3,
          }}>
            Campus Admin Account<br />created successfully!
          </p>
          {adminName && (
            <p style={{
              margin: '0.2rem 0 0',
              fontFamily: 'var(--font-body)', fontWeight: 700,
              fontSize: '0.88rem', color: 'var(--text-primary)',
            }}>{adminName}</p>
          )}
          {email && (
            <p style={{
              margin: '0.15rem 0 0',
              fontFamily: 'var(--font-body)', fontSize: '0.75rem',
              color: 'var(--text-muted)',
            }}>{email}</p>
          )}
        </div>

        <button
          onClick={handleDone}
          style={{
            marginTop: '0.25rem',
            padding: '0.6rem 2rem',
            background: 'var(--brand-primary)', border: 'none',
            borderRadius: 'var(--radius-md)', cursor: 'pointer',
            fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.92rem',
            color: 'var(--text-inverse)',
            boxShadow: 'var(--card-shadow)',
            transition: 'transform 0.15s, box-shadow 0.15s',
            WebkitTapHighlightColor: 'transparent',
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'var(--card-shadow)'; }}
        >
          Done
        </button>
      </div>

      <style>{`
        @keyframes camFadeIn    { from { opacity:0; }                                   to { opacity:1; } }
        @keyframes camFadeOut   { from { opacity:1; }                                   to { opacity:0; } }
        @keyframes camSlideIn   { from { opacity:0; transform:scale(0.9) translateY(14px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes camSlideOut  { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.95) translateY(8px); } }
        @keyframes camCheckDraw {
          from { stroke-dasharray: 30; stroke-dashoffset: 30; }
          to   { stroke-dasharray: 30; stroke-dashoffset: 0;  }
        }
      `}</style>
    </div>,
    document.body
  );
}

// ── Save stages (progress bar in form modal) ──────────────────────────────────
const SAVE_STAGES = {
  idle:      { label: 'Create Account', pct: 0   },
  uploading: { label: 'Uploading photo…', pct: 40 },
  saving:    { label: 'Creating account…', pct: 80 },
  done:      { label: 'Account Created!', pct: 100 },
};

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function CreateAccountModal({ onClose, onCreate, campus, superAdminUid, adminEmail }) {
  const isMobile   = useIsMobile();
  const overlayRef = useRef(null);

  const [closing,       setClosing]       = useState(false);
  const [saveStage,     setSaveStage]     = useState('idle');
  const [saveError,     setSaveError]     = useState(null);
  const [showChecklist, setShowChecklist] = useState(false);
  const [showSuccess,   setShowSuccess]   = useState(false);
  const [createdName,   setCreatedName]   = useState('');
  const [createdEmail,  setCreatedEmail]  = useState('');

  // ── Form fields ─────────────────────────────────────────────────────────
  const [profilePicture, setProfilePicture] = useState(null);
  const [firstName,      setFirstName]      = useState('');
  const [lastName,       setLastName]       = useState('');
  const [adminAccEmail,  setAdminAccEmail]  = useState('');
  const [password,       setPassword]       = useState('');
  const [collegeDept,    setCollegeDept]    = useState('');
  const [facultyId,      setFacultyId]      = useState('');
  const [contact1,       setContact1]       = useState('');
  const [contact2,       setContact2]       = useState('');
  const [email1,         setEmail1]         = useState('');
  const [email2,         setEmail2]         = useState('');

  const isSaving  = saveStage !== 'idle' && saveStage !== 'done';
  const saveSt    = SAVE_STAGES[saveStage] ?? SAVE_STAGES.idle;

  const missingFields = getMissingFields({ firstName, lastName, password, collegeDept, facultyId, contact1, email1 });
  const missingKeys   = Object.keys(missingFields).filter(k => missingFields[k]);
  const allFieldsDone = missingKeys.length === 0 && adminAccEmail.trim().length > 0;

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !isSaving && !showSuccess) handleClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [isSaving, showSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = useCallback(() => {
    if (isSaving) return;
    setClosing(true);
    setTimeout(() => onClose?.(), 220);
  }, [onClose, isSaving]);

  const handleOverlayClick = (e) => { if (e.target === overlayRef.current) handleClose(); };

  const clearProfilePicture = () => {
    if (profilePicture?.url?.startsWith('blob:')) URL.revokeObjectURL(profilePicture.url);
    setProfilePicture(null);
  };

  // ── Core create handler ──────────────────────────────────────────────────
  const handleCreate = useCallback(async () => {
    if (isSaving) return;

    // Check required fields including the admin email
    const missing = getMissingFields({ firstName, lastName, password, collegeDept, facultyId, contact1, email1 });
    const missingK = Object.keys(missing).filter(k => missing[k]);
    if (missingK.length > 0 || !adminAccEmail.trim()) {
      setShowChecklist(true);
      return;
    }

    setSaveError(null);
    setShowChecklist(false);

    // ── 1. Upload profile picture (optional) ──────────────────────────────
    let resolvedPhoto = null;
    if (profilePicture?.file) {
      setSaveStage('uploading');
      const result = await uploadProfileImage(profilePicture.file, superAdminUid ?? 'unknown');
      if (result.error) {
        setSaveError(`Image upload failed: ${result.error}`);
        setSaveStage('idle');
        return;
      }
      URL.revokeObjectURL(profilePicture.url);
      resolvedPhoto = { url: result.url, publicId: result.publicId };
    }

    // ── 2. Call API route to create account ───────────────────────────────
    setSaveStage('saving');

    try {
      const res = await fetch('/api/admin/create-campus-admin', {
        method:      'POST',
        credentials: 'include',
        headers:     { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email:          adminAccEmail.trim().toLowerCase(),
          password:       password.trim(),
          firstName:      firstName.trim(),
          lastName:       lastName.trim(),
          collegeDept:    collegeDept.trim(),
          facultyId:      facultyId.trim(),
          contacts:       [contact1.trim(), contact2.trim()].filter(Boolean),
          emails:         [email1.trim(), email2.trim()].filter(Boolean),
          campusId:       campus?.id    ?? null,
          campusLabel:    campus?.label ?? null,
          profilePicture: resolvedPhoto,
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error ?? 'Failed to create account.');
      }

      // ── 3. Build the new account object to pass back to the parent ────
      // NOTE: We use `emails` (not `altEmails`) here so AdminAccountCard
      // can render it directly without any additional mapping.
      const newAccount = {
        uid:            data.uid,
        id:             data.uid,
        email:          data.email ?? adminAccEmail.trim().toLowerCase(),
        displayName:    `${firstName.trim()} ${lastName.trim()}`,
        firstName:      firstName.trim(),
        lastName:       lastName.trim(),
        collegeDept:    collegeDept.trim(),
        facultyId:      facultyId.trim(),
        contacts:       [contact1.trim(), contact2.trim()].filter(Boolean),
        // ── FIX: card reads account.emails, so we populate it here ──────
        emails:         [email1.trim(), email2.trim()].filter(Boolean),
        campusId:       campus?.id    ?? null,
        campusLabel:    campus?.label ?? null,
        profilePicture: resolvedPhoto ?? null,
        password:       password.trim(), // kept for masked display only
      };

      // ── 4. Notify parent so the card appears immediately ──────────────
      if (typeof onCreate === 'function') {
        await onCreate(newAccount);
      }

      // ── 5. Show success modal then close ──────────────────────────────
      setSaveStage('done');
      setCreatedName(`${firstName.trim()} ${lastName.trim()}`);
      setCreatedEmail(data.email ?? adminAccEmail.trim().toLowerCase());
      setShowSuccess(true);

    } catch (err) {
      console.error('[CreateAccountModal] create failed:', err);
      setSaveError(err.message || 'Failed to create account. Please try again.');
      setSaveStage('idle');
    }
  }, [
    firstName, lastName, adminAccEmail, password, collegeDept, facultyId,
    contact1, contact2, email1, email2, profilePicture,
    campus, superAdminUid, isSaving, onCreate,
  ]);

  const inputStyle = {
    width: '100%', boxSizing: 'border-box',
    fontFamily: 'var(--font-body)', fontSize: '0.9rem',
    color: 'var(--text-primary)', background: 'var(--card-bg)',
    border: '1.5px solid var(--brand-primary)', borderRadius: 'var(--radius-md)',
    padding: '0.6rem 0.75rem', outline: 'none',
    minHeight: 44, WebkitAppearance: 'none',
  };

  const canCreate = allFieldsDone && !isSaving;

  const overlayStyle = {
    position: 'fixed', inset: 0, zIndex: 9998,
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
    display: 'flex',
    alignItems: isMobile ? 'flex-end' : 'center',
    justifyContent: 'center',
    padding: isMobile ? 0 : '1rem',
    animation: closing ? 'camFadeOut 0.22s ease forwards' : 'camFadeIn 0.22s ease forwards',
  };

  const modalStyle = isMobile ? {
    background: 'var(--card-bg)', border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
    boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: '100%',
    height: '95dvh', maxHeight: '95dvh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    position: 'relative',
    animation: closing ? 'camSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'camMobileSlideIn 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards',
  } : {
    background: 'var(--card-bg)', border: '2px solid var(--brand-primary)',
    borderRadius: 'var(--radius-xl)', boxShadow: 'var(--card-shadow-hover)',
    width: '100%', maxWidth: 680, maxHeight: '94vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    animation: closing ? 'camSlideOut 0.22s cubic-bezier(0.4,0,1,1) forwards' : 'camSlideIn 0.28s cubic-bezier(0.34,1.35,0.64,1) forwards',
    position: 'relative',
  };

  return (
    <>
      {/* ── Spinner overlay while saving ────────────────────────────────── */}
      {(saveStage === 'uploading' || saveStage === 'saving') && (
        <StatusOverlay
          stage={saveStage}
          adminName={firstName.trim() && lastName.trim() ? `${firstName.trim()} ${lastName.trim()}` : undefined}
        />
      )}

      {/* ── Success modal ────────────────────────────────────────────────── */}
      {showSuccess && (
        <SuccessModal
          adminName={createdName}
          email={createdEmail}
          onDone={() => { setShowSuccess(false); onClose?.(); }}
        />
      )}

      {createPortal(
        <div ref={overlayRef} onClick={handleOverlayClick} style={overlayStyle}>
          <div style={modalStyle}>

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
              <div>
                <h2 style={{
                  margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800,
                  fontSize: isMobile ? '1.05rem' : '1.15rem', color: 'var(--brand-primary)',
                  letterSpacing: '-0.01em',
                }}>
                  Create Admin Account
                </h2>
                {campus && (
                  <p style={{
                    margin: '0.15rem 0 0', fontFamily: 'var(--font-body)', fontSize: '0.72rem',
                    color: 'var(--text-muted)', fontWeight: 600,
                  }}>
                    {campus.label}
                  </p>
                )}
              </div>
              <button
                onClick={handleClose}
                disabled={isSaving}
                style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: 'var(--surface-alt)', border: '1.5px solid var(--brand-primary)',
                  display: 'grid', placeItems: 'center', cursor: isSaving ? 'not-allowed' : 'pointer',
                  color: 'var(--text-muted)', transition: 'background 0.15s, color 0.15s',
                  opacity: isSaving ? 0.4 : 1, flexShrink: 0,
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Scrollable body */}
            <div style={{
              flex: 1, overflowY: 'auto',
              padding: isMobile ? '0.75rem 1rem 1rem' : '1.25rem 1.75rem 1.75rem',
              scrollbarWidth: 'none',
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>

                {/* ── Profile Picture ── */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: '0.25rem' }}>
                  <FieldLabel fieldKey="profilePicture" style={{ marginBottom: '0.65rem' }}>Profile Picture</FieldLabel>
                  <ProfilePictureUpload image={profilePicture} onImageChange={setProfilePicture} onClear={clearProfilePicture} />
                </div>

                <SectionDivider label="Basic Info" />

                {/* ── Name row ── */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <FieldLabel fieldKey="firstName">First Name</FieldLabel>
                    <input type="text" placeholder="First Name" value={firstName} onChange={e => setFirstName(e.target.value)} style={inputStyle} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <FieldLabel fieldKey="lastName">Last Name</FieldLabel>
                    <input type="text" placeholder="Last Name" value={lastName} onChange={e => setLastName(e.target.value)} style={inputStyle} />
                  </div>
                </div>

                {/* ── Admin email ── */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel>Account Email</FieldLabel>
                  <input
                    type="email"
                    placeholder="name@national-u.edu.ph"
                    value={adminAccEmail}
                    onChange={e => setAdminAccEmail(e.target.value)}
                    style={inputStyle}
                  />
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    Must be an <strong>@national-u.edu.ph</strong> address.
                  </p>
                </div>

                {/* ── Password ── */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <FieldLabel fieldKey="password">Password</FieldLabel>
                  <PasswordInput value={password} onChange={setPassword} style={inputStyle} />
                </div>

                {/* ── College Dept + Faculty ID ── */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <FieldLabel fieldKey="collegeDept">College Dept</FieldLabel>
                    <Dropdown value={collegeDept} options={COLLEGE_DEPTS} placeholder="Select dept" onChange={setCollegeDept} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <FieldLabel fieldKey="facultyId">Faculty ID</FieldLabel>
                    <input type="text" placeholder="Faculty ID" value={facultyId} onChange={e => setFacultyId(e.target.value)} style={inputStyle} />
                  </div>
                </div>

                <SectionDivider label="Contact Numbers" />

                {/* ── Contact Numbers ── */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <FieldLabel fieldKey="contactNumbers">Contact Numbers</FieldLabel>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {[{ val: contact1, set: setContact1, num: 1, required: true }, { val: contact2, set: setContact2, num: 2, required: false }].map(({ val, set, num, required }) => (
                      <div key={num} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{
                          width: 22, height: 22, borderRadius: '50%',
                          background: required ? 'var(--brand-primary)' : 'var(--surface-alt)',
                          border: required ? 'none' : '1.5px solid var(--brand-primary)',
                          display: 'grid', placeItems: 'center', flexShrink: 0,
                        }}>
                          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.62rem', color: required ? 'var(--text-inverse)' : 'var(--brand-primary)' }}>{num}</span>
                        </div>
                        <input type="tel" placeholder={`Contact #${num}${!required ? ' (optional)' : ''}`} value={val} onChange={e => set(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                      </div>
                    ))}
                  </div>
                </div>

                <SectionDivider label="Alternative Emails" />

                {/* ── Alternative Emails ── */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <FieldLabel fieldKey="alternativeEmails">Alternative Emails</FieldLabel>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {[{ val: email1, set: setEmail1, num: 1, required: true }, { val: email2, set: setEmail2, num: 2, required: false }].map(({ val, set, num, required }) => (
                      <div key={num} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{
                          width: 22, height: 22, borderRadius: '50%',
                          background: required ? 'var(--brand-primary)' : 'var(--surface-alt)',
                          border: required ? 'none' : '1.5px solid var(--brand-primary)',
                          display: 'grid', placeItems: 'center', flexShrink: 0,
                        }}>
                          <span style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '0.62rem', color: required ? 'var(--text-inverse)' : 'var(--brand-primary)' }}>{num}</span>
                        </div>
                        <input type="email" placeholder={`Email #${num}${!required ? ' (optional)' : ''}`} value={val} onChange={e => set(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* ── Validation checklist ── */}
                {showChecklist && !allFieldsDone && (
                  <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(239,68,68,0.07)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                      </svg>
                      <span style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.78rem', color: '#ef4444' }}>
                        Complete all required fields:
                      </span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {!adminAccEmail.trim() && (
                        <li style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', fontWeight: 600, color: '#ef4444' }}>Account Email</li>
                      )}
                      {missingKeys.map(key => (
                        <li key={key} style={{ fontFamily: 'var(--font-body)', fontSize: '0.74rem', fontWeight: 600, color: '#ef4444' }}>
                          {FIELD_LABELS[key]}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* ── Save error ── */}
                {saveError && (
                  <div style={{ padding: '0.55rem 0.85rem', background: 'rgba(239,68,68,0.1)', border: '1.5px solid #ef4444', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-body)', fontSize: '0.78rem', fontWeight: 600, color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                    </svg>
                    {saveError}
                  </div>
                )}

                <div style={{ height: '0.25rem' }} />
              </div>
            </div>

            {/* ── Footer ── */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: isMobile ? '0.85rem 1rem' : '1rem 1.75rem',
              borderTop: '1.5px solid var(--card-border)',
              background: 'var(--card-bg)', flexShrink: 0, gap: '0.75rem', flexWrap: 'wrap',
            }}>
              {/* Field counter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {!allFieldsDone ? (
                  <>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                    </svg>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                      Fill all required fields
                    </span>
                  </>
                ) : (
                  <>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary)' }}>
                      All required fields complete
                    </span>
                  </>
                )}
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={handleClose}
                  disabled={isSaving}
                  style={{
                    padding: '0.55rem 1.15rem',
                    background: 'transparent', border: '1.5px solid var(--card-border)',
                    borderRadius: 'var(--radius-md)', cursor: isSaving ? 'not-allowed' : 'pointer',
                    fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: '0.88rem',
                    color: 'var(--text-muted)', opacity: isSaving ? 0.5 : 1,
                    transition: 'background 0.15s, border-color 0.15s',
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  onMouseEnter={e => { if (!isSaving) { e.currentTarget.style.borderColor = 'var(--brand-primary)'; e.currentTarget.style.color = 'var(--text-primary)'; } }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--card-border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                >
                  Cancel
                </button>

                <button
                  onClick={handleCreate}
                  disabled={isSaving}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.45rem',
                    padding: '0.55rem 1.5rem',
                    background: canCreate ? 'var(--brand-primary)' : 'var(--surface-alt)',
                    border: `2px solid ${canCreate ? 'var(--brand-primary)' : 'var(--card-border, rgba(255,255,255,0.1))'}`,
                    borderRadius: 'var(--radius-md)', cursor: isSaving ? 'not-allowed' : 'pointer',
                    fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.95rem',
                    color: canCreate ? 'var(--text-inverse)' : 'var(--text-muted)',
                    letterSpacing: '0.02em',
                    boxShadow: canCreate ? 'var(--card-shadow)' : 'none',
                    transition: 'background 0.15s, transform 0.15s, box-shadow 0.15s, opacity 0.15s',
                    opacity: isSaving ? 0.8 : 1, minWidth: 150,
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  onMouseEnter={e => { if (canCreate) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = 'var(--card-shadow-hover)'; } }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = canCreate ? 'var(--card-shadow)' : 'none'; }}
                >
                  {isSaving ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'camSpin 0.7s linear infinite', flexShrink: 0 }}>
                      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                      <circle cx="12" cy="7" r="4"/>
                      <line x1="19" y1="8" x2="19" y2="14"/>
                      <line x1="22" y1="11" x2="16" y2="11"/>
                    </svg>
                  )}
                  {saveSt.label}
                </button>
              </div>
            </div>
          </div>

          <style>{`
            @keyframes camFadeIn         { from { opacity: 0; } to { opacity: 1; } }
            @keyframes camFadeOut        { from { opacity: 1; } to { opacity: 0; } }
            @keyframes camSlideIn        { from { opacity: 0; transform: scale(0.95) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
            @keyframes camMobileSlideIn  { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }
            @keyframes camSlideOut       { from { opacity: 1; transform: scale(1) translateY(0); } to { opacity: 0; transform: scale(0.95) translateY(10px); } }
            @keyframes camSpin           { to { transform: rotate(360deg); } }
            input::placeholder  { color: var(--text-muted); }
            input[type=tel]::-webkit-inner-spin-button,
            input[type=number]::-webkit-inner-spin-button,
            input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
            * { -webkit-overflow-scrolling: touch; }
          `}</style>
        </div>,
        document.body
      )}
    </>
  );
}