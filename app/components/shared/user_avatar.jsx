'use client';

/**
 * UserAvatar.jsx
 * app/components/shared/UserAvatar.jsx
 *
 * Reusable circular avatar used in:
 *   - UserProfileComponent  (large, with camera upload overlay)
 *   - ContentsComponent     (medium, display only)
 *   - LeftNavbar            (small, display only)
 *
 * Shows the user's Cloudinary profile photo if available,
 * otherwise falls back to their initials on a branded background.
 *
 * Hydration fix:
 *   photoURL comes from a live Firestore listener unavailable during SSR.
 *   The server always renders initials; the client swaps in the photo only
 *   after mounting. This prevents the server/client HTML mismatch that was
 *   causing React's hydration error.
 *
 * Props:
 *   photoURL      {string|null}  — Cloudinary secure_url
 *   firstName     {string}
 *   lastName      {string}
 *   size          {number}       — diameter in px (default 40)
 *   fontSize      {string}       — initials font size (default auto-scaled)
 *   onClick       {function}     — optional click handler
 *   uploading     {boolean}      — shows a spinner overlay while uploading
 *   showCamera    {boolean}      — shows the camera edit button (profile page only)
 *   onCameraClick {function}     — called when the camera button is clicked
 */

import { useState, useEffect } from 'react';
import Image from 'next/image';

function getInitials(firstName, lastName) {
  const f = (firstName ?? '').trim();
  const l = (lastName  ?? '').trim();
  if (!f && !l) return '?';
  return `${f[0] ?? ''}${l[0] ?? ''}`.toUpperCase();
}

export default function UserAvatar({
  photoURL      = null,
  firstName     = '',
  lastName      = '',
  size          = 40,
  fontSize,
  onClick,
  uploading     = false,
  showCamera    = false,
  onCameraClick,
}) {
  // ── Hydration guard ───────────────────────────────────────────────────────
  // SSR has no access to the Firestore listener that provides photoURL.
  // Always render initials on the server; only show the photo after the
  // client has mounted and hydration is complete.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const initials     = getInitials(firstName, lastName);
  const autoFontSize = fontSize ?? `${Math.round(size * 0.32)}px`;
  const cameraSize   = Math.round(size * 0.32);

  // Show photo only after client mount — matches server-rendered initials during SSR
  const showPhoto = mounted && Boolean(photoURL);

  return (
    <div
      onClick={onClick}
      style={{
        position:   'relative',
        width:      size,
        height:     size,
        borderRadius: '50%',
        flexShrink: 0,
        cursor:     onClick ? 'pointer' : 'default',
      }}
    >
      {/* ── Photo or initials ─────────────────────────────────────────────── */}
      <div style={{
        width:        '100%',
        height:       '100%',
        borderRadius: '50%',
        overflow:     'hidden',
        background:   showPhoto ? 'transparent' : 'rgba(77,184,154,0.15)',
        border:       '2.5px solid var(--brand-primary)',
        display:      'grid',
        placeItems:   'center',
      }}>
        {showPhoto ? (
          <Image
            src={photoURL}
            alt={`${firstName} ${lastName}`.trim() || 'Profile'}
            width={size}
            height={size}
            style={{ objectFit: 'cover', width: '100%', height: '100%', borderRadius: '50%' }}
          />
        ) : (
          <span style={{
            fontFamily:    'var(--font-body)',
            fontWeight:    700,
            fontSize:      autoFontSize,
            color:         'var(--brand-primary)',
            letterSpacing: '0.03em',
            userSelect:    'none',
          }}>
            {initials}
          </span>
        )}
      </div>

      {/* ── Upload spinner overlay ────────────────────────────────────────── */}
      {uploading && (
        <div style={{
          position:     'absolute',
          inset:        0,
          borderRadius: '50%',
          background:   'rgba(0,0,0,0.55)',
          display:      'grid',
          placeItems:   'center',
        }}>
          <svg
            width={Math.round(size * 0.4)}
            height={Math.round(size * 0.4)}
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ animation: 'avatarSpin 0.8s linear infinite' }}
          >
            <path d="M12 2a10 10 0 1 0 10 10" />
          </svg>
        </div>
      )}

      {/* ── Camera edit button (profile page only) ───────────────────────── */}
      {showCamera && !uploading && (
        <button
          onClick={(e) => { e.stopPropagation(); onCameraClick?.(); }}
          aria-label="Change profile picture"
          style={{
            position:     'absolute',
            bottom:       0,
            right:        0,
            width:        cameraSize + 10,
            height:       cameraSize + 10,
            borderRadius: '50%',
            background:   'var(--brand-primary)',
            border:       '2px solid var(--card-bg)',
            display:      'grid',
            placeItems:   'center',
            cursor:       'pointer',
            transition:   'opacity 0.15s, transform 0.15s',
            padding:      0,
          }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '0.85'; e.currentTarget.style.transform = 'scale(1.1)'; }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1';    e.currentTarget.style.transform = 'scale(1)'; }}
        >
          <svg
            width={cameraSize}
            height={cameraSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
        </button>
      )}

      <style jsx>{`
        @keyframes avatarSpin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}