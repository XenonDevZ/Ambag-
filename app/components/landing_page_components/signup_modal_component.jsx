'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  createAccount,
  sendOTP,
  generateOTP,
  validatePassword,
  isValidNUEmail,
} from '../../lib/firebase';
import { slideAndNavigate } from '@/app/lib/slide_navigate';

// NU Manila is the only currently enabled campus; others are displayed but disabled
const campuses = [
  { label: 'NU Manila',         enabled: true  },
  { label: 'NU Nazareth School',enabled: false },
  { label: 'NU Fairview',       enabled: false },
  { label: 'NU MOA',            enabled: false },
  { label: 'NU Laguna',         enabled: false },
  { label: 'NU Dasmariñas',     enabled: false },
  { label: 'NU Lipa',           enabled: false },
  { label: 'NU Baliwag',        enabled: false },
  { label: 'NU Clark',          enabled: false },
  { label: 'NU East Ortigas',   enabled: false },
  { label: 'NU Bacolod',        enabled: false },
  { label: 'NU Cebu',           enabled: false },
  { label: 'NU Las Piñas',      enabled: false },
];

const inputStyle = {
  width: '100%',
  padding: '0.75rem 1rem',
  borderRadius: '8px',
  border: '2px solid #40ba7c',
  fontSize: '0.95rem',
  fontFamily: 'BatangasBold, sans-serif',
  color: '#333',
  outline: 'none',
  backgroundColor: '#fff',
  boxSizing: 'border-box',
};

// ── Eye icon SVGs ─────────────────────────────────────────────────────────────
const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

// ── Spinner SVG ───────────────────────────────────────────────────────────────
const SpinnerIcon = () => (
  <svg
    width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
    style={{ animation: 'spin 0.8s linear infinite' }}
  >
    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
  </svg>
);

// ── Custom Campus Dropdown ────────────────────────────────────────────────────
const ITEM_HEIGHT = 40;
const VISIBLE_COUNT = 5;

const CampusDropdown = ({ value, onChange, onError }) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectedLabel = value ? campuses.find((c) => c.label === value)?.label : null;
  const listHeight = Math.min(campuses.length, VISIBLE_COUNT) * ITEM_HEIGHT;

  const handleSelect = (campus) => {
    if (!campus.enabled) return;
    onChange(campus.label);
    if (onError) onError('');
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', marginBottom: '0.85rem' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          ...inputStyle,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          cursor: 'pointer', color: selectedLabel ? '#333' : '#999',
          borderColor: open ? '#2d7a2d' : '#40ba7c', transition: 'border-color 0.15s', textAlign: 'left',
        }}
        onFocus={(e) => (e.currentTarget.style.borderColor = '#2d7a2d')}
        onBlur={(e) => { if (!open) e.currentTarget.style.borderColor = '#40ba7c'; }}
      >
        <span style={{ fontFamily: 'BatangasBold, sans-serif', fontSize: '0.95rem' }}>
          {selectedLabel || 'National University Campus'}
        </span>
        <span style={{
          color: '#40ba7c', fontSize: '0.85rem', transition: 'transform 0.2s',
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)', display: 'inline-block', lineHeight: 1,
        }}>▼</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 999,
          backgroundColor: '#fff', border: '2px solid #40ba7c', borderRadius: '8px',
          boxShadow: '0 6px 24px rgba(0,0,0,0.13)', overflowY: 'auto',
          maxHeight: `${listHeight}px`, scrollbarWidth: 'thin', scrollbarColor: '#40ba7c #f0faf4',
        }}>
          {campuses.map(({ label, enabled }) => (
            <div
              key={label}
              onClick={() => handleSelect({ label, enabled })}
              style={{
                height: `${ITEM_HEIGHT}px`, display: 'flex', alignItems: 'center',
                padding: '0 1rem', fontFamily: 'BatangasBold, sans-serif', fontSize: '0.93rem',
                cursor: enabled ? 'pointer' : 'not-allowed',
                color: enabled ? (value === label ? '#1a6b3c' : '#333') : '#bbb',
                backgroundColor: value === label ? '#f0faf4' : 'transparent',
                fontWeight: value === label ? 700 : 400, transition: 'background-color 0.12s',
                userSelect: 'none', borderBottom: '1px solid #eef7f2', boxSizing: 'border-box',
              }}
              onMouseEnter={(e) => { if (enabled) e.currentTarget.style.backgroundColor = '#e6f7ee'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = value === label ? '#f0faf4' : 'transparent'; }}
            >
              {enabled ? label : `${label} (coming soon)`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
// ─────────────────────────────────────────────────────────────────────────────

export default function SignupModalComponent({ isOpen, onClose, onSwitchToLogin }) {
  const router = useRouter();

  const [firstName, setFirstName]               = useState('');
  const [lastName, setLastName]                 = useState('');
  const [email, setEmail]                       = useState('');
  const [password, setPassword]                 = useState('');
  const [showPassword, setShowPassword]         = useState(false);
  const [campus, setCampus]                     = useState('');
  const [role, setRole]                         = useState('');
  const [error, setError]                       = useState('');
  const [step, setStep]                         = useState('form');

  // OTP state
  const [otpDigits, setOtpDigits]       = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError]         = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [timeLeft, setTimeLeft]         = useState(600);
  const otpRef        = useRef(null);
  const createdUserRef = useRef(null);
  const inputRefs     = useRef([]);

  const isLocked = ['sending', 'otp', 'creating', 'success'].includes(step);

  // Reset on close
  useEffect(() => {
    if (!isOpen) {
      setFirstName(''); setLastName(''); setEmail('');
      setPassword(''); setShowPassword(false); setCampus(''); setRole('');
      setError(''); setStep('form');
      setOtpDigits(['', '', '', '', '', '']);
      setOtpError(''); setOtpVerifying(false);
      otpRef.current = null; createdUserRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape' && !isLocked) onClose(); };
    if (isOpen) document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, isLocked]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  // OTP countdown timer
  useEffect(() => {
    if (step !== 'otp') return;
    setTimeLeft(600);
    const interval = setInterval(() => {
      setTimeLeft((t) => { if (t <= 1) { clearInterval(interval); return 0; } return t - 1; });
    }, 1000);
    return () => clearInterval(interval);
  }, [step]);

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  // ── Field validation ──────────────────────────────────────────────────────
  const validateForm = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setError('Please enter your first and last name.'); return false;
    }
    if (!email.trim()) {
      setError('Please enter your email account.'); return false;
    }
    if (!isValidNUEmail(email)) {
      setError('Please use your NU student email (e.g. juand@students.national-u.edu.ph).'); return false;
    }
    const pwError = validatePassword(password);
    if (pwError) { setError(pwError); return false; }
    if (!campus) { setError('Please select your campus.'); return false; }
    if (!role)   { setError('Please select your role.');   return false; }
    return true;
  };

  // ── Email sign-up handler ─────────────────────────────────────────────────
  const handleSignup = async () => {
    setError('');
    if (!validateForm()) return;
    setStep('sending');
    const otp = generateOTP();
    otpRef.current = otp;
    const { sent, error: sendError } = await sendOTP(email, otp);
    if (sendError) { setError(sendError); setStep('form'); otpRef.current = null; return; }
    setStep('otp');
  };

  // ── OTP input handlers ────────────────────────────────────────────────────
  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const updated = [...otpDigits];
    updated[index] = value.slice(-1);
    setOtpDigits(updated);
    setOtpError('');
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) inputRefs.current[index - 1]?.focus();
  };

  const handleOtpPaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) { setOtpDigits(pasted.split('')); inputRefs.current[5]?.focus(); }
  };

  // ── OTP verify ────────────────────────────────────────────────────────────
  const handleVerifyOtp = async () => {
    const entered = otpDigits.join('');
    if (entered.length < 6) { setOtpError('Please enter all 6 digits.'); return; }
    if (timeLeft === 0)      { setOtpError('OTP has expired. Please sign up again.'); return; }
    if (entered !== otpRef.current) { setOtpError('Incorrect OTP. Please try again.'); return; }

    setOtpVerifying(true);
    setStep('creating');

    const { user, error: createError } = await createAccount(email, password, { firstName, lastName, campus, role });
    if (createError) { setOtpVerifying(false); setStep('otp'); setOtpError(createError); return; }

    createdUserRef.current = user;
    setOtpVerifying(false);
    setStep('success');
    slideAndNavigate(router, '/interest_page');
  };

  if (!isOpen) return null;

  const LoadingScreen = ({ message, sub }) => (
    <div style={{ textAlign: 'center', padding: '2.5rem 0' }}>
      <div className="spinner" />
      <p style={{ fontFamily: 'BatangasBold, sans-serif', fontSize: '1.1rem', color: '#1a6b3c', marginTop: '1.25rem', lineHeight: 1.6 }}>
        {message}
        {sub && (<><br /><span style={{ fontSize: '0.88rem', color: '#40ba7c' }}>{sub}</span></>)}
      </p>
    </div>
  );

  return (
    <>
      <div
        onClick={() => { if (!isLocked) onClose(); }}
        style={{
          position: 'fixed', inset: 0, zIndex: 100,
          backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem', overflowY: 'auto',
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            backgroundColor: '#ffffff', borderRadius: '20px',
            border: '3px solid #40ba7c', padding: '2rem 1.75rem',
            width: '100%', maxWidth: '420px',
            boxShadow: '0 8px 40px rgba(0,0,0,0.25)',
            position: 'relative',
            animation: 'modalIn 0.22s cubic-bezier(0.34,1.56,0.64,1)',
            margin: 'auto',
          }}
        >
          {/* Close button */}
          {!isLocked && (
            <button onClick={onClose} aria-label="Close" style={{
              position: 'absolute', top: '14px', right: '18px',
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '1.4rem', color: '#aaa', lineHeight: 1,
            }}>×</button>
          )}

          {/* ── SENDING OTP ── */}
          {step === 'sending' && <LoadingScreen message="Sending your OTP…" sub="This may take a moment. Please wait." />}

          {/* ── CREATING ACCOUNT ── */}
          {step === 'creating' && <LoadingScreen message="Creating your account…" sub="Almost there!" />}

          {/* ── OTP STATE ── */}
          {step === 'otp' && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <h2 style={{
                fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
                fontSize: '1.8rem', color: '#1a6b3c', marginBottom: '0.25rem', marginTop: 0,
              }}>Enter OTP</h2>
              <p style={{
                fontFamily: 'BatangasBold, sans-serif', fontSize: '0.9rem',
                color: '#444', lineHeight: 1.6, marginBottom: '0.5rem',
              }}>
                A 6-digit code was sent to{' '}
                <strong style={{ color: '#1a6b3c' }}>{email}</strong>.
                <br />
                <span style={{ color: '#888', fontSize: '0.82rem' }}>Delivery may take a few minutes.</span>
              </p>
              <p style={{
                fontFamily: 'BatangasBold, sans-serif', fontSize: '0.88rem',
                color: timeLeft < 60 ? '#c0392b' : '#40ba7c', marginBottom: '1.25rem',
              }}>
                {timeLeft > 0 ? `Expires in ${formatTime(timeLeft)}` : 'OTP expired — please sign up again.'}
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginBottom: '1rem' }}>
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => (inputRefs.current[i] = el)}
                    type="text" inputMode="numeric" maxLength={1} value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    onPaste={i === 0 ? handleOtpPaste : undefined}
                    style={{
                      width: '48px', height: '56px', textAlign: 'center',
                      fontSize: '1.5rem', fontWeight: 700, fontFamily: 'BatangasBold, sans-serif',
                      border: `2px solid ${otpError ? '#c0392b' : '#40ba7c'}`,
                      borderRadius: '8px', outline: 'none', color: '#1a6b3c', backgroundColor: '#f0faf4',
                    }}
                    onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                    onBlur={(e) => (e.target.style.borderColor = otpError ? '#c0392b' : '#40ba7c')}
                  />
                ))}
              </div>
              {otpError && (
                <p style={{ fontFamily: 'BatangasBold, sans-serif', fontSize: '0.85rem', color: '#c0392b', marginBottom: '0.75rem' }}>
                  {otpError}
                </p>
              )}
              <button
                onClick={handleVerifyOtp}
                disabled={otpVerifying || timeLeft === 0}
                style={{
                  width: '100%', padding: '0.85rem',
                  backgroundColor: otpVerifying || timeLeft === 0 ? '#7ab87a' : '#2d7a2d',
                  color: '#fff', border: 'none', borderRadius: '8px',
                  fontFamily: 'BatangasBold, sans-serif', fontWeight: 700, fontSize: '1.05rem',
                  cursor: otpVerifying || timeLeft === 0 ? 'not-allowed' : 'pointer', transition: 'background-color 0.2s',
                }}
                onMouseEnter={(e) => { if (!otpVerifying && timeLeft > 0) e.currentTarget.style.backgroundColor = '#1a5c1a'; }}
                onMouseLeave={(e) => { if (!otpVerifying && timeLeft > 0) e.currentTarget.style.backgroundColor = '#2d7a2d'; }}
              >
                {otpVerifying ? 'Verifying…' : 'Confirm OTP'}
              </button>
              <p style={{ fontFamily: 'BatangasBold, sans-serif', fontSize: '0.82rem', color: '#888', marginTop: '1rem' }}>
                Didn't receive it?{' '}
                <a href="#" onClick={(e) => { e.preventDefault(); setStep('form'); setOtpDigits(['', '', '', '', '', '']); setOtpError(''); }}
                  style={{ color: '#40ba7c', textDecoration: 'underline' }}>
                  Go back and try again.
                </a>
              </p>
            </div>
          )}

          {/* ── SUCCESS STATE ── */}
          {step === 'success' && (
            <div style={{ textAlign: 'center', padding: '2rem 0' }}>
              <div style={{ fontSize: '3.5rem', marginBottom: '0.75rem' }}>✅</div>
              <h2 style={{ fontFamily: 'BatangasBold, sans-serif', fontWeight: 700, fontSize: '1.8rem', color: '#1a6b3c', marginBottom: '0.5rem', marginTop: 0 }}>
                Account Verified!
              </h2>
              <p style={{ fontFamily: 'BatangasBold, sans-serif', fontSize: '0.95rem', color: '#444', lineHeight: 1.7 }}>
                Welcome to AmbagPlus!<br />
                <span style={{ color: '#40ba7c' }}>Redirecting you now…</span>
              </p>
            </div>
          )}

          {/* ── FORM STATE ── */}
          {step === 'form' && (
            <>
              <h2 style={{
                fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
                fontSize: '2.5rem', color: '#1a6b3c', textAlign: 'center',
                marginBottom: '0.1rem', marginTop: 0,
              }}>Sign-up</h2>
              <p style={{
                fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
                fontSize: '1rem', color: '#40ba7c', textAlign: 'center',
                marginBottom: '1.5rem', marginTop: 0,
              }}>Start Posting, Start Contributing</p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.85rem' }}>
                <input type="text" placeholder="First Name" value={firstName}
                  onChange={(e) => { setFirstName(e.target.value); setError(''); }} style={inputStyle}
                  onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                  onBlur={(e) => (e.target.style.borderColor = '#40ba7c')} />
                <input type="text" placeholder="Last Name" value={lastName}
                  onChange={(e) => { setLastName(e.target.value); setError(''); }} style={inputStyle}
                  onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                  onBlur={(e) => (e.target.style.borderColor = '#40ba7c')} />
              </div>

              <input type="email" placeholder="Enter Email account"
                value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }}
                style={{ ...inputStyle, marginBottom: '0.85rem' }}
                onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                onBlur={(e) => (e.target.style.borderColor = '#40ba7c')} />

              {/* Password input */}
              <div style={{ position: 'relative', marginBottom: '0.85rem' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password (min. 8 chars, 1 upper, 1 lower, 1 special)"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(''); }}
                  style={{ ...inputStyle, paddingRight: '2.75rem' }}
                  onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                  onBlur={(e) => (e.target.style.borderColor = '#40ba7c')}
                />
                <button
                  type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: '#40ba7c',
                    display: 'flex', alignItems: 'center', padding: '0.25rem', transition: 'color 0.15s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#1a6b3c')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#40ba7c')}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>

              <CampusDropdown value={campus} onChange={(val) => { setCampus(val); setError(''); }} onError={setError} />

              <div style={{ position: 'relative', marginBottom: error ? '0.6rem' : '1.25rem' }}>
                <select value={role} onChange={(e) => { setRole(e.target.value); setError(''); }}
                  style={{ ...inputStyle, appearance: 'none', cursor: 'pointer', paddingRight: '2.5rem' }}
                  onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
                  onBlur={(e) => (e.target.style.borderColor = '#40ba7c')}>
                  <option value="" disabled>Role</option>
                  <option value="Student">Student</option>
                  <option value="Faculty">Faculty</option>
                  <option value="Staff">Staff</option>
                </select>
                <span style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#40ba7c', fontSize: '0.85rem' }}>▼</span>
              </div>

              {error && (
                <p style={{
                  fontFamily: 'BatangasBold, sans-serif', fontSize: '0.85rem',
                  color: '#c0392b', textAlign: 'center',
                  marginBottom: '0.85rem', marginTop: 0, lineHeight: 1.5,
                }}>
                  {error}
                  {error.toLowerCase().includes('log in') && (
                    <> {' '}<a href="#" onClick={(e) => { e.preventDefault(); onSwitchToLogin(); }}
                      style={{ color: '#40ba7c', textDecoration: 'underline', fontWeight: 700 }}>
                      Log in here.
                    </a></>
                  )}
                </p>
              )}

              {/* Email sign-up button */}
              <button
                onClick={handleSignup}
                style={{
                  width: '100%', padding: '0.85rem', backgroundColor: '#2d7a2d',
                  color: '#fff', border: 'none', borderRadius: '8px',
                  fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
                  fontSize: '1.1rem', cursor: 'pointer',
                  letterSpacing: '0.02em', transition: 'background-color 0.2s', marginBottom: '1.25rem',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1a5c1a'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#2d7a2d'; }}
              >
                Sign up
              </button>

              <p style={{ textAlign: 'center', fontSize: '0.9rem', fontFamily: 'BatangasBold, sans-serif', color: '#444', margin: 0 }}>
                Already have an account?{' '}
                <a href="#" onClick={(e) => { e.preventDefault(); onSwitchToLogin(); }}
                  style={{ color: '#40ba7c', textDecoration: 'none', fontWeight: 700 }}
                  onMouseEnter={(e) => (e.currentTarget.style.textDecoration = 'underline')}
                  onMouseLeave={(e) => (e.currentTarget.style.textDecoration = 'none')}>
                  Log in
                </a>
              </p>
            </>
          )}
        </div>
      </div>

      <style>{`
        @keyframes modalIn {
          from { opacity: 0; transform: scale(0.88); }
          to   { opacity: 1; transform: scale(1); }
        }
        .spinner {
          width: 44px; height: 44px;
          border: 4px solid #b0c8b0;
          border-top-color: #1a6b3c;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
          margin: 0 auto;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}