'use client';

import Image from 'next/image';
import { useState } from 'react';

export default function ContactFormComponent() {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const openModal = () => setModalOpen(true);
  const closeModal = () => setModalOpen(false);

  return (
    <>
      {/* ── Contact Section ── */}
      <section
        style={{
          position: 'relative',
          width: '100%',
          background: 'linear-gradient(180deg, #1a1a1a 0%, #0a0a0a 60%, #000000 100%)',
          overflow: 'hidden',
          paddingTop: '5rem',
          paddingBottom: 0,
        }}
      >
        {/* Subtle dot texture */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.025) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        {/* Content */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            maxWidth: '760px',
            margin: '0 auto',
            padding: '0 2rem 5rem',
            textAlign: 'center',
          }}
        >
          {/* Heading */}
          <h2
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(2.4rem, 5vw, 3.6rem)',
              color: '#4cde4c',
              margin: '0 0 1rem 0',
              lineHeight: 1.1,
            }}
          >
            Get in touch with us!
          </h2>

          {/* Subtext */}
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(0.95rem, 1.5vw, 1.05rem)',
              color: '#ffffff',
              maxWidth: '520px',
              margin: '0 auto 2.25rem',
              lineHeight: 1.65,
            }}
          >
            "Have questions, ideas, or want to partner with us? We'd love to hear from you."
          </p>

          {/* Contact Form Button */}
          <button
            onClick={openModal}
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '1.05rem',
              color: '#ffffff',
              background: 'transparent',
              border: '2.5px solid #ffffff',
              borderRadius: '999px',
              padding: '0.7rem 2.2rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.6rem',
              letterSpacing: '0.02em',
              transition: 'background 0.2s, color 0.2s',
              marginBottom: '4rem',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            Contact Form
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>

          {/* Ambag+ Logo */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              marginBottom: '0.5rem',
            }}
          >
            <div style={{ position: 'relative', width: '220px', height: '90px' }}>
              <Image
                src="/assets/logos/ambag_plus_logo.png"
                alt="Ambag+ Logo"
                fill
                style={{ objectFit: 'contain' }}
              />
            </div>
          </div>
        </div>

        {/* ── Footer bar ── */}
        <div
          style={{
            borderTop: '2px solid #2a2a2a',
            backgroundColor: '#000000',
            padding: '1.1rem 2rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          {/* Social icons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
            {/* LinkedIn */}
            <a href="#" aria-label="LinkedIn" style={{ color: '#ffffff', display: 'flex', transition: 'color 0.2s' }}
              onMouseEnter={(e) => e.currentTarget.style.color = '#4cde4c'}
              onMouseLeave={(e) => e.currentTarget.style.color = '#ffffff'}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <rect x="2" y="2" width="20" height="20" rx="3" ry="3" fill="currentColor" opacity="0.15"/>
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/>
                <rect x="2" y="9" width="4" height="12"/>
                <circle cx="4" cy="4" r="2"/>
              </svg>
            </a>
            {/* Instagram */}
            <a href="#" aria-label="Instagram" style={{ color: '#ffffff', display: 'flex', transition: 'color 0.2s' }}
              onMouseEnter={(e) => e.currentTarget.style.color = '#4cde4c'}
              onMouseLeave={(e) => e.currentTarget.style.color = '#ffffff'}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
              </svg>
            </a>
            {/* GitHub */}
            <a href="#" aria-label="GitHub" style={{ color: '#ffffff', display: 'flex', transition: 'color 0.2s' }}
              onMouseEnter={(e) => e.currentTarget.style.color = '#4cde4c'}
              onMouseLeave={(e) => e.currentTarget.style.color = '#ffffff'}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/>
              </svg>
            </a>
          </div>

          {/* Copyright */}
          <p
            style={{
              fontFamily: 'BatangasBold, sans-serif',
              fontWeight: 700,
              fontSize: '0.88rem',
              color: 'rgba(255,255,255,0.55)',
              margin: 0,
            }}
          >
            © 2026 Ambag+. All rights reserved.
          </p>
        </div>
      </section>

      {/* ── Contact Form Modal ── */}
      {modalOpen && (
        <div
          onClick={closeModal}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
          }}
        >
          {/* Modal card — stop propagation so clicking inside doesn't close */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '2.5rem 2.25rem 2rem',
              width: '100%',
              maxWidth: '520px',
              position: 'relative',
              boxShadow: '0 32px 80px rgba(0,0,0,0.5)',
              animation: 'modalIn 0.3s cubic-bezier(0.34,1.56,0.64,1)',
            }}
          >
            {/* Close button */}
            <button
              onClick={closeModal}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1.1rem',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#888',
                fontSize: '1.6rem',
                lineHeight: 1,
                padding: '0.2rem',
                transition: 'color 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.color = '#222'}
              onMouseLeave={(e) => e.currentTarget.style.color = '#888'}
            >
              ×
            </button>

            {/* Title */}
            <h3
              style={{
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: 'clamp(1.9rem, 4vw, 2.4rem)',
                color: '#4cde4c',
                textAlign: 'center',
                margin: '0 0 1.5rem 0',
              }}
            >
              Contact Form
            </h3>

            {/* Name + Email row */}
            <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="Enter Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{
                  flex: '1 1 160px',
                  fontFamily: 'BatangasBold, sans-serif',
                  fontWeight: 700,
                  fontSize: '0.98rem',
                  color: '#1a6b3c',
                  border: '2.5px solid #1a6b3c',
                  borderRadius: '10px',
                  padding: '0.75rem 1rem',
                  outline: 'none',
                  background: '#fff',
                }}
              />
              <input
                type="email"
                placeholder="Enter School Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  flex: '1 1 160px',
                  fontFamily: 'BatangasBold, sans-serif',
                  fontWeight: 700,
                  fontSize: '0.98rem',
                  color: '#1a6b3c',
                  border: '2.5px solid #1a6b3c',
                  borderRadius: '10px',
                  padding: '0.75rem 1rem',
                  outline: 'none',
                  background: '#fff',
                }}
              />
            </div>

            {/* Message textarea */}
            <textarea
              placeholder="Write Message..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              style={{
                width: '100%',
                fontFamily: 'BatangasBold, sans-serif',
                fontWeight: 700,
                fontSize: '0.98rem',
                color: '#1a6b3c',
                border: '2.5px solid #1a6b3c',
                borderRadius: '10px',
                padding: '0.75rem 1rem',
                outline: 'none',
                resize: 'vertical',
                background: '#fff',
                boxSizing: 'border-box',
                marginBottom: '1.1rem',
                display: 'block',
              }}
            />

            {/* Send button — right aligned */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.75rem' }}>
              <button
                style={{
                  fontFamily: 'BatangasBold, sans-serif',
                  fontWeight: 700,
                  fontSize: '1rem',
                  backgroundColor: '#4cde4c',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '999px',
                  padding: '0.75rem 2rem',
                  cursor: 'pointer',
                  letterSpacing: '0.02em',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#2db82d'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#4cde4c'}
              >
                Send Message
              </button>
            </div>

            {/* Divider */}
            <div style={{ height: '1.5px', backgroundColor: '#e8e8e8', marginBottom: '1.25rem' }} />

            {/* Contact info */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {[
                {
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                      <polyline points="22,6 12,13 2,6"/>
                    </svg>
                  ),
                  text: 'ambagplus@gmail.com',
                },
                {
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                      <circle cx="12" cy="10" r="3"/>
                    </svg>
                  ),
                  text: '551 M.F. Jhocson St., Sampaloc, Manila',
                },
                {
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.91a16 16 0 0 0 6 6l.91-.91a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                    </svg>
                  ),
                  text: '+12345678911',
                },
              ].map((item, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  {item.icon}
                  <span
                    style={{
                      fontFamily: 'BatangasBold, sans-serif',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      color: '#1a1a1a',
                    }}
                  >
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes modalIn {
          from {
            opacity: 0;
            transform: scale(0.92) translateY(20px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }

        /* Placeholder styling for inputs */
        input::placeholder,
        textarea::placeholder {
          color: #1a6b3c;
          opacity: 0.7;
        }
      `}</style>
    </>
  );
}