'use client';

import { useEffect, useState } from 'react';
import { loginWithEmail } from '../../lib/firebase';
import { useRouter } from 'next/navigation';
import { slideAndNavigate } from '@/app/lib/slide_navigate';

export default function LoginModalComponent({ isOpen, onClose, onSwitchToSignup }) {
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError]               = useState('');
  const [loading, setLoading]           = useState(false);
  const router = useRouter();

  // Reset form when modal closes
  useEffect(() => {
    if (!isOpen) {
      setEmail(''); setPassword(''); setShowPassword(false);
      setError(''); setLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    if (isOpen) document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const handleLogin = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Please enter both your email and password.');
      return;
    }
    setLoading(true);
    const { user, destination, error: authError } = await loginWithEmail(email, password);
    if (authError) { setError(authError); setLoading(false); return; }
    onClose();
    slideAndNavigate(router, destination || '/feed_page');
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem', backdropFilter: 'blur(3px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff', borderRadius: '20px',
          border: '3px solid #40ba7c', padding: '2rem 2.25rem 2rem',
          width: '100%', maxWidth: '380px',
          boxShadow: '0 8px 40px rgba(0,0,0,0.25)',
          position: 'relative',
          animation: 'modalIn 0.22s cubic-bezier(0.34,1.56,0.64,1)',
        }}
      >
        {/* Close button */}
        <button onClick={onClose} aria-label="Close" style={{
          position: 'absolute', top: '14px', right: '18px',
          background: 'none', border: 'none', cursor: 'pointer',
          fontSize: '1.4rem', color: '#aaa', lineHeight: 1,
        }}>×</button>

        {/* Title */}
        <h2 style={{
          fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
          fontSize: '2.5rem', color: '#1a6b3c', textAlign: 'center', marginBottom: '0.1rem',
        }}>Log-in</h2>

        {/* Subtitle */}
        <p style={{
          fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
          fontSize: '1rem', color: '#40ba7c', textAlign: 'center', marginBottom: '1.5rem',
        }}>Start Posting, Start Contributing</p>

        {/* Email input */}
        <input
          type="email"
          placeholder="Enter Email account"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(''); }}
          disabled={loading}
          style={{
            width: '100%', padding: '0.75rem 1rem', borderRadius: '8px',
            border: '2px solid #40ba7c', fontSize: '0.95rem',
            fontFamily: 'BatangasBold, sans-serif', color: '#333', outline: 'none',
            marginBottom: '0.85rem', boxSizing: 'border-box',
            opacity: loading ? 0.6 : 1,
          }}
          onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
          onBlur={(e) => (e.target.style.borderColor = '#40ba7c')}
        />

        {/* Password input — key fix: overflow:hidden + explicit height on wrapper,
            inlined SVG so no child component identity issues */}
        <div style={{
          position: 'relative',
          marginBottom: error ? '0.6rem' : '1.1rem',
          height: '48px',        /* explicit height prevents wrapper resize flicker */
          overflow: 'hidden',    /* clips any rogue paint artifacts                 */
          borderRadius: '8px',
        }}>
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter Password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(''); }}
            disabled={loading}
            onKeyDown={(e) => { if (e.key === 'Enter') handleLogin(); }}
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%',
              padding: '0 2.75rem 0 1rem',
              borderRadius: '8px', border: '2px solid #40ba7c',
              fontSize: '0.95rem', fontFamily: 'BatangasBold, sans-serif',
              color: '#333', outline: 'none', boxSizing: 'border-box',
              opacity: loading ? 0.6 : 1, background: '#fff',
            }}
            onFocus={(e) => (e.target.style.borderColor = '#2d7a2d')}
            onBlur={(e) => (e.target.style.borderColor = '#40ba7c')}
          />

          {/* Toggle button — inlined SVG eliminates component remount flicker */}
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            disabled={loading}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            style={{
              position: 'absolute', right: '0.75rem', top: '50%',
              transform: 'translateY(-50%)',
              /* isolate the button in its own stacking context */
              zIndex: 2,
              background: 'none', border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              color: '#40ba7c',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: '28px', height: '28px', padding: 0,
              opacity: loading ? 0.5 : 1, transition: 'color 0.15s',
              /* prevent the button itself from triggering layout shifts */
              flexShrink: 0,
            }}
            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.color = '#1a6b3c'; }}
            onMouseLeave={(e) => { if (!loading) e.currentTarget.style.color = '#40ba7c'; }}
          >
            {showPassword ? (
              /* Eye-off (password visible → click to hide) */
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round"
                style={{ display: 'block', flexShrink: 0 }}>
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              /* Eye (password hidden → click to show) */
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round"
                style={{ display: 'block', flexShrink: 0 }}>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>

        {/* Error message */}
        {error && (
          <p style={{
            fontFamily: 'BatangasBold, sans-serif', fontSize: '0.85rem',
            color: '#c0392b', textAlign: 'center',
            marginBottom: '0.85rem', marginTop: 0, lineHeight: 1.5,
          }}>
            {error}
          </p>
        )}

        {/* Login button */}
        <button
          onClick={handleLogin}
          disabled={loading}
          style={{
            width: '100%', padding: '0.8rem',
            backgroundColor: loading ? '#7ab87a' : '#2d7a2d',
            color: '#ffffff', border: 'none', borderRadius: '8px',
            fontFamily: 'BatangasBold, sans-serif', fontWeight: 700,
            fontSize: '1.1rem', cursor: loading ? 'not-allowed' : 'pointer',
            letterSpacing: '0.02em', transition: 'background-color 0.2s',
            marginBottom: '1.25rem',
          }}
          onMouseEnter={(e) => { if (!loading) e.currentTarget.style.backgroundColor = '#1a5c1a'; }}
          onMouseLeave={(e) => { if (!loading) e.currentTarget.style.backgroundColor = '#2d7a2d'; }}
        >
          {loading ? 'Logging in…' : 'Login'}
        </button>

        {/* Sign up link */}
        <p style={{
          textAlign: 'center', fontSize: '0.9rem',
          fontFamily: 'BatangasBold, sans-serif', color: '#444', margin: 0,
        }}>
          Don't have an account?{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); onSwitchToSignup(); }}
            style={{ color: '#40ba7c', textDecoration: 'none', fontWeight: 700 }}
            onMouseEnter={(e) => (e.currentTarget.style.textDecoration = 'underline')}
            onMouseLeave={(e) => (e.currentTarget.style.textDecoration = 'none')}>
            Create one
          </a>
        </p>
      </div>

      <style>{`
        @keyframes modalIn {
          from { opacity: 0; transform: scale(0.88); }
          to   { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}