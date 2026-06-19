'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';

// ─────────────────────────────────────────────────────────────────────────────
// STATUS TIER HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const STATUS_TIERS = [
  { id: 'spark',       label: 'Spark',       minPoints: 0,    tierColor: '#F59E0B' },
  { id: 'rising_star', label: 'Rising Star', minPoints: 101,  tierColor: '#4DB89A' },
  { id: 'contributor', label: 'Contributor', minPoints: 401,  tierColor: '#3B82F6' },
  { id: 'advocate',    label: 'Advocate',    minPoints: 1301, tierColor: '#8B5CF6' },
  { id: 'ambassador',  label: 'Ambassador',  minPoints: 3501, tierColor: '#EC4899' },
  { id: 'catalyst',    label: 'Catalyst',    minPoints: 8001, tierColor: '#F97316' },
];

function getCurrentTier(points) {
  let tier = STATUS_TIERS[0];
  for (const t of STATUS_TIERS) { if (points >= t.minPoints) tier = t; }
  return tier;
}

// ─────────────────────────────────────────────────────────────────────────────
// SAMPLE DATA
// ─────────────────────────────────────────────────────────────────────────────
const NU_MANILA_STUDENTS = [
  { id: 1,  name: 'Gabrielle Santos',    campus: 'NU Manila', points: 9800,  initials: 'GS', avatarColor: '#EC4899' },
  { id: 2,  name: 'Rafael Mendoza',      campus: 'NU Manila', points: 8540,  initials: 'RM', avatarColor: '#8B5CF6' },
  { id: 3,  name: 'Isabelle Cruz',       campus: 'NU Manila', points: 7920,  initials: 'IC', avatarColor: '#F97316' },
  { id: 4,  name: 'Marcus Reyes',        campus: 'NU Manila', points: 6350,  initials: 'MR', avatarColor: '#4DB89A' },
  { id: 5,  name: 'Camille Dela Cruz',   campus: 'NU Manila', points: 5870,  initials: 'CD', avatarColor: '#DDA63A' },
  { id: 6,  name: 'Jared Villanueva',    campus: 'NU Manila', points: 5410,  initials: 'JV', avatarColor: '#26BDE2' },
  { id: 7,  name: 'Alyssa Bautista',     campus: 'NU Manila', points: 4990,  initials: 'AB', avatarColor: '#E5243B' },
  { id: 8,  name: 'Ethan Ramos',         campus: 'NU Manila', points: 4620,  initials: 'ER', avatarColor: '#3B82F6' },
  { id: 9,  name: 'Sofia Aquino',        campus: 'NU Manila', points: 4210,  initials: 'SA', avatarColor: '#FCC30B' },
  { id: 10, name: 'Dominic Torres',      campus: 'NU Manila', points: 3870,  initials: 'DT', avatarColor: '#C5192D' },
  { id: 11, name: 'Mikaela Lim',         campus: 'NU Manila', points: 3540,  initials: 'ML', avatarColor: '#FD6925' },
  { id: 12, name: 'Carlo Fernandez',     campus: 'NU Manila', points: 3210,  initials: 'CF', avatarColor: '#4C9F38' },
  { id: 13, name: 'Trisha Gutierrez',    campus: 'NU Manila', points: 2980,  initials: 'TG', avatarColor: '#A21942' },
  { id: 14, name: 'Nathan Garcia',       campus: 'NU Manila', points: 2750,  initials: 'NG', avatarColor: '#DD1367' },
  { id: 15, name: 'Vanessa Ocampo',      campus: 'NU Manila', points: 2510,  initials: 'VO', avatarColor: '#8B5CF6' },
  { id: 16, name: 'Lance Castillo',      campus: 'NU Manila', points: 2290,  initials: 'LC', avatarColor: '#F59E0B' },
  { id: 17, name: 'Andrea Lopez',        campus: 'NU Manila', points: 2070,  initials: 'AL', avatarColor: '#4DB89A' },
  { id: 18, name: 'Renz Magno',          campus: 'NU Manila', points: 1860,  initials: 'RM', avatarColor: '#3B82F6' },
  { id: 19, name: 'Bianca Padilla',      campus: 'NU Manila', points: 1640,  initials: 'BP', avatarColor: '#EC4899' },
  { id: 20, name: 'Kurt Estrada',        campus: 'NU Manila', points: 1420,  initials: 'KE', avatarColor: '#F97316' },
  { id: 21, name: 'Danielle Navarro',    campus: 'NU Manila', points: 1300,  initials: 'DN', avatarColor: '#26BDE2' },
  { id: 22, name: 'Paolo Domingo',       campus: 'NU Manila', points: 1190,  initials: 'PD', avatarColor: '#DDA63A' },
  { id: 23, name: 'Sheena Castro',       campus: 'NU Manila', points: 1080,  initials: 'SC', avatarColor: '#E5243B' },
  { id: 24, name: 'Felix Manalo',        campus: 'NU Manila', points:  980,  initials: 'FM', avatarColor: '#4C9F38' },
  { id: 25, name: 'Yvonne Perez',        campus: 'NU Manila', points:  890,  initials: 'YP', avatarColor: '#C5192D' },
  { id: 26, name: 'Aaron Santiago',      campus: 'NU Manila', points:  810,  initials: 'AS', avatarColor: '#FD6925' },
  { id: 27, name: 'Leah Medina',         campus: 'NU Manila', points:  740,  initials: 'LM', avatarColor: '#A21942' },
  { id: 28, name: 'Ivan Soriano',        campus: 'NU Manila', points:  680,  initials: 'IS', avatarColor: '#8B5CF6' },
  { id: 29, name: 'Clarisse Ylagan',     campus: 'NU Manila', points:  620,  initials: 'CY', avatarColor: '#F59E0B' },
  { id: 30, name: 'Mikko Palma',         campus: 'NU Manila', points:  570,  initials: 'MP', avatarColor: '#4DB89A' },
  { id: 31, name: 'Hazel Coronel',       campus: 'NU Manila', points:  520,  initials: 'HC', avatarColor: '#3B82F6' },
  { id: 32, name: 'Chester Delos Reyes', campus: 'NU Manila', points:  480,  initials: 'CD', avatarColor: '#EC4899' },
  { id: 33, name: 'Pia Aguilar',         campus: 'NU Manila', points:  440,  initials: 'PA', avatarColor: '#F97316' },
  { id: 34, name: 'Jerome Alcantara',    campus: 'NU Manila', points:  400,  initials: 'JA', avatarColor: '#26BDE2' },
  { id: 35, name: 'Kaye Enriquez',       campus: 'NU Manila', points:  370,  initials: 'KE', avatarColor: '#DDA63A' },
  { id: 36, name: 'Alvin Reyes',         campus: 'NU Manila', points:  340,  initials: 'AR', avatarColor: '#E5243B' },
  { id: 37, name: 'Drea Evangelista',    campus: 'NU Manila', points:  310,  initials: 'DE', avatarColor: '#4C9F38' },
  { id: 38, name: 'Sam Pascual',         campus: 'NU Manila', points:  285,  initials: 'SP', avatarColor: '#C5192D' },
  { id: 39, name: 'Krisha Dela Torre',   campus: 'NU Manila', points:  260,  initials: 'KD', avatarColor: '#FD6925' },
  { id: 40, name: 'Leo Benavidez',       campus: 'NU Manila', points:  238,  initials: 'LB', avatarColor: '#A21942' },
  { id: 41, name: 'Nica Vergara',        campus: 'NU Manila', points:  218,  initials: 'NV', avatarColor: '#8B5CF6' },
  { id: 42, name: 'Ronnie Flores',       campus: 'NU Manila', points:  200,  initials: 'RF', avatarColor: '#F59E0B' },
  { id: 43, name: 'Tina Quizon',         campus: 'NU Manila', points:  184,  initials: 'TQ', avatarColor: '#4DB89A' },
  { id: 44, name: 'Benj Mateo',          campus: 'NU Manila', points:  169,  initials: 'BM', avatarColor: '#3B82F6' },
  { id: 45, name: 'Grace Salazar',       campus: 'NU Manila', points:  155,  initials: 'GS', avatarColor: '#EC4899' },
  { id: 46, name: 'Rj Tolentino',        campus: 'NU Manila', points:  140,  initials: 'RT', avatarColor: '#F97316' },
  { id: 47, name: 'Eliza Borja',         campus: 'NU Manila', points:  126,  initials: 'EB', avatarColor: '#26BDE2' },
  { id: 48, name: 'Mark Tagle',          campus: 'NU Manila', points:  113,  initials: 'MT', avatarColor: '#DDA63A' },
  { id: 49, name: 'Joy Abad',            campus: 'NU Manila', points:   99,  initials: 'JA', avatarColor: '#E5243B' },
  { id: 50, name: 'Enzo Canlas',         campus: 'NU Manila', points:   87,  initials: 'EC', avatarColor: '#4C9F38' },
];

const NU_MANILA_TOTAL = NU_MANILA_STUDENTS.reduce((s, st) => s + st.points, 0);

const CAMPUS_DATA_RAW = [
  { campus: 'NU Manila',          points: NU_MANILA_TOTAL },
  { campus: 'NU Laguna',          points: 31510 },
  { campus: 'NU Baliwag',         points: 26900 },
  { campus: 'NU Fairview',        points: 22150 },
  { campus: 'NU MOA',             points: 18040 },
  { campus: 'NU Lipa',            points: 13400 },
  { campus: 'NU Dasmariñas',      points:  9600 },
  { campus: 'NU Clark',           points:  8750 },
  { campus: 'NU East Ortigas',    points:  7320 },
  { campus: 'NU Bacolod',         points:  6180 },
  { campus: 'NU Cebu',            points:  5040 },
  { campus: 'NU Las Piñas',       points:  3900 },
  { campus: 'NU Nazareth School', points:  2210 },
];

const SDG_COLORS = [
  '#E5243B','#DDA63A','#4C9F38','#C5192D','#FF3A21',
  '#26BDE2','#FCC30B','#A21942','#FD6925','#DD1367',
];

function formatPoints(n) { return n.toLocaleString(); }

// ─────────────────────────────────────────────────────────────────────────────
// SCALE
// ─────────────────────────────────────────────────────────────────────────────
const SCALE_DESKTOP = 1.7;
const SCALE_MOBILE  = 0.82;

// ─────────────────────────────────────────────────────────────────────────────
// MEDAL FRAME CONFIGS
// ─────────────────────────────────────────────────────────────────────────────
const MEDAL_FRAME = {
  1: {
    outerGrad: 'linear-gradient(135deg, #FFE566 0%, #D4A017 40%, #FFD700 60%, #A07810 100%)',
    innerGrad: 'linear-gradient(135deg, #FFF5C0 0%, #C89010 50%, #FFD700 100%)',
    glow:      'rgba(255,215,0,0.7)',
    glowColor: '#FFD700',
    shadow:    '0 0 24px rgba(255,215,0,0.55), 0 0 8px rgba(255,215,0,0.4)',
    showCrown: true,
  },
  2: {
    outerGrad: 'linear-gradient(135deg, #E8EFF8 0%, #8A9DB5 40%, #C8D6E5 60%, #5A6B7A 100%)',
    innerGrad: 'linear-gradient(135deg, #F5F8FC 0%, #7A8FA5 50%, #B0C0D0 100%)',
    glow:      'rgba(180,200,220,0.55)',
    glowColor: '#C8D6E5',
    shadow:    '0 0 18px rgba(155,170,184,0.5)',
    showCrown: false,
  },
  3: {
    outerGrad: 'linear-gradient(135deg, #E8A87C 0%, #7A4A22 40%, #CD7F32 60%, #5A3010 100%)',
    innerGrad: 'linear-gradient(135deg, #F0C090 0%, #8B5020 50%, #CD7F32 100%)',
    glow:      'rgba(205,127,50,0.55)',
    glowColor: '#CD7F32',
    shadow:    '0 0 18px rgba(205,127,50,0.45)',
    showCrown: false,
  },
};

const PODIUM_HEIGHTS_BASE = [160, 220, 120];
const DEPTH_BASE = 23;

const PODIUM_COLORS = {
  1: { top: '#d5ad1c', front: '#C9A422', side: '#7A6010', cornerColor: '#987610', numColor: 'rgba(255,255,220,0.92)', glowColor: 'rgba(255,215,0,0.45)' },
  2: { top: '#A7B7C6', front: '#A8BAC8', side: '#5C6F7D', cornerColor: '#5C6F7D', numColor: 'rgba(220,235,250,0.92)', glowColor: 'rgba(155,170,184,0.35)' },
  3: { top: '#BB6B23', front: '#B86820', side: '#6B3A0E', cornerColor: '#884409', numColor: 'rgba(255,235,210,0.92)', glowColor: 'rgba(205,127,50,0.35)' },
};

// ─────────────────────────────────────────────────────────────────────────────
// UTILITY
// ─────────────────────────────────────────────────────────────────────────────
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// TIER BADGE
// ─────────────────────────────────────────────────────────────────────────────
function TierBadge({ points, small = false }) {
  const tier = getCurrentTier(points);
  return (
    <span style={{
      fontSize:      small ? '0.58rem' : '0.65rem',
      padding:       small ? '2px 8px' : '3px 10px',
      borderRadius:  999,
      fontWeight:    800,
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
      background:    `${tier.tierColor}22`,
      color:         tier.tierColor,
      border:        `1px solid ${tier.tierColor}55`,
      whiteSpace:    'nowrap',
      display:       'inline-block',
      fontFamily:    "'Nunito', sans-serif",
      boxShadow:     `0 0 6px ${tier.tierColor}33`,
    }}>
      {tier.label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MEDAL FRAME AVATAR
// ─────────────────────────────────────────────────────────────────────────────
function MedalFrameAvatar({ rank, initials, color, size, isLogoMode }) {
  const frame   = MEDAL_FRAME[rank];
  const borderW = rank === 1 ? 4 : 3;
  const outerSize = size + borderW * 2 + 6;
  const crownW    = Math.round(34 * (size / 72));
  const crownH    = Math.round(22 * (size / 72));

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {frame.showCrown && (
        <div style={{
          position:  'absolute',
          top:       -Math.round(22 * (size / 72)),
          left:      '50%',
          transform: 'translateX(-50%)',
          zIndex:    4,
          filter:    `drop-shadow(0 0 6px ${frame.glowColor})`,
        }}>
          <svg width={crownW} height={crownH} viewBox="0 0 34 22" fill="none">
            <path d="M2 20 L8 6 L17 14 L26 6 L32 20 Z" fill="#FFD700" />
            <path d="M2 20 L8 6 L17 14 L26 6 L32 20 Z" fill="url(#crownGrad)" />
            <circle cx="2"  cy="20" r="2.2" fill="#FFE566" />
            <circle cx="17" cy="14" r="2.2" fill="#FFE566" />
            <circle cx="32" cy="20" r="2.2" fill="#FFE566" />
            <defs>
              <linearGradient id="crownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%"   stopColor="#FFE566" />
                <stop offset="100%" stopColor="#C89010" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      )}
      <div style={{
        width:          outerSize,
        height:         outerSize,
        borderRadius:   rank === 1 ? '14px' : '12px',
        background:     frame.outerGrad,
        padding:        borderW,
        boxShadow:      frame.shadow,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
      }}>
        <div style={{
          width:          size + 4,
          height:         size + 4,
          borderRadius:   rank === 1 ? '11px' : '9px',
          background:     frame.innerGrad,
          padding:        2,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
        }}>
          {isLogoMode ? (
            <div style={{
              width:        size,
              height:       size,
              borderRadius: rank === 1 ? '9px' : '7px',
              overflow:     'hidden',
              position:     'relative',
              background:   '#001a4d',
            }}>
              <Image
                src="/assets/logos/nu_logo.png"
                alt="NU"
                fill
                sizes={`${size}px`}
                style={{ objectFit: 'cover' }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  if (e.currentTarget.parentElement) {
                    e.currentTarget.parentElement.innerHTML =
                      '<span style="color:#FFD700;font-size:0.72rem;font-weight:900;font-family:Nunito,sans-serif;display:flex;align-items:center;justify-content:center;width:100%;height:100%;">NU</span>';
                  }
                }}
              />
            </div>
          ) : (
            <div style={{
              width:          size,
              height:         size,
              borderRadius:   '50%',
              background:     `radial-gradient(circle at 35% 30%, ${color}ee, ${color}88)`,
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
              fontFamily:     "'Nunito', sans-serif",
              fontWeight:     900,
              fontSize:       `${Math.round(size * 0.34)}px`,
              color:          '#fff',
              textShadow:     '0 1px 4px rgba(0,0,0,0.5)',
              boxShadow:      `inset 0 -3px 8px rgba(0,0,0,0.3)`,
            }}>
              {initials}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SOLID 3D PODIUM BLOCK
// ─────────────────────────────────────────────────────────────────────────────
function SolidPodiumBlock({ rank, height, label, blockWidth, animate, depth }) {
  const c        = PODIUM_COLORS[rank];
  const fontSize = height > 300 ? '7.5rem' : height > 230 ? '6rem' : height > 160 ? '4.8rem' : '3.2rem';

  return (
    <div style={{
      position:   'relative',
      width:      blockWidth,
      height:     height + depth,
      flexShrink: 0,
      opacity:    animate ? 1 : 0,
      transform:  animate ? 'translateY(0)' : 'translateY(100%)',
      transition: `opacity 0.5s ease 0ms, transform 0.6s cubic-bezier(0.22,1,0.36,1) 0ms`,
    }}>
      <div style={{
        position:     'absolute', top: 0, left: 0,
        width:        blockWidth, height: depth,
        background:   c.top,
        borderRadius: '5px 0 0 0',
        boxShadow:    `0 -2px 18px ${c.glowColor}`,
        zIndex:       3,
      }} />
      <div style={{
        position:  'absolute', top: -0.5, left: blockWidth,
        width:     depth, height: depth,
        background: c.cornerColor,
        clipPath:  'polygon(100% 100%, 0% 0%, 0% 100%)',
        zIndex:    4,
        opacity:   0.82,
      }} />
      <div style={{
        position:       'absolute', top: depth, left: 0,
        width:          blockWidth, height: height,
        background:     c.front,
        zIndex:         2,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
      }}>
        <span style={{
          fontFamily: "'Nunito', sans-serif",
          fontSize:   fontSize,
          fontWeight: 900,
          color:      c.numColor,
          textShadow: `0 2px 16px rgba(0,0,0,0.5), 0 0 30px ${c.glowColor}`,
          lineHeight: 1,
          userSelect: 'none',
        }}>
          {label}
        </span>
      </div>
      <div style={{
        position:  'absolute', top: depth - 0.8, left: blockWidth,
        width:     depth, height: height,
        background: c.side,
        zIndex:    1,
      }} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PODIUM COLUMN
// ─────────────────────────────────────────────────────────────────────────────
function PodiumColumn({ entry, rank, posIdx, isStudents, animate, delayMs, scale }) {
  const depth       = Math.round(DEPTH_BASE * scale);
  const blockHeight = Math.round(PODIUM_HEIGHTS_BASE[posIdx] * scale);
  const blockWidth  = Math.round((posIdx === 1 ? 148 : 120) * scale);
  const avatarSize  = Math.round((posIdx === 1 ? 72 : 58) * scale);
  const frame       = MEDAL_FRAME[rank];
  const initials    = isStudents
    ? entry.initials
    : entry.campus.replace('NU ', '').slice(0, 2).toUpperCase();
  const avatarColor = isStudents ? entry.avatarColor : '#1a56c4';

  const nameFontSize = posIdx === 1
    ? (scale < 1 ? '0.72rem' : '1.05rem')
    : (scale < 1 ? '0.62rem' : '0.88rem');

  return (
    <div style={{
      display:        'flex',
      flexDirection:  'column',
      alignItems:     'center',
      justifyContent: 'flex-end',
      opacity:        animate ? 1 : 0,
      transform:      animate ? 'translateY(0)' : 'translateY(80px)',
      transition:     `opacity 0.55s ease ${delayMs}ms, transform 0.65s cubic-bezier(0.22,1,0.36,1) ${delayMs}ms`,
    }}>
      <div style={{
        display:       'flex',
        flexDirection: 'column',
        alignItems:    'center',
        gap:           scale < 1 ? 4 : 7,
        marginBottom:  scale < 1 ? 8 : 14,
        width:         blockWidth,
      }}>
        <MedalFrameAvatar
          rank={rank}
          initials={initials}
          color={avatarColor}
          size={avatarSize}
          isLogoMode={!isStudents}
        />
        <p style={{
          margin:       0,
          fontFamily:   "'Nunito', sans-serif",
          fontSize:     nameFontSize,
          fontWeight:   900,
          color:        '#fff',
          textAlign:    'center',
          maxWidth:     blockWidth + 4,
          overflow:     'hidden',
          textOverflow: 'ellipsis',
          whiteSpace:   'nowrap',
          textShadow:   `0 0 14px ${frame.glowColor}, 0 1px 4px rgba(0,0,0,0.6)`,
        }}>
          {isStudents ? entry.name.split(' ')[0] : entry.campus}
        </p>
        {isStudents && (
          <p style={{
            margin:     0,
            fontFamily: "'Nunito', sans-serif",
            fontSize:   scale < 1 ? '0.52rem' : '0.68rem',
            fontWeight: 600,
            color:      'rgba(255,255,255,0.4)',
          }}>
            {entry.campus}
          </p>
        )}
        <TierBadge points={entry.points} small />
        <div style={{
          background:   'rgba(0,0,0,0.35)',
          border:       `1px solid ${frame.glowColor}55`,
          borderRadius: 999,
          padding:      scale < 1 ? '2px 8px' : '3px 14px',
          fontFamily:   "'Nunito', sans-serif",
          fontSize:     scale < 1 ? '0.55rem' : '0.72rem',
          fontWeight:   900,
          color:        frame.glowColor,
          boxShadow:    `0 0 10px ${frame.glow}`,
          textShadow:   `0 0 6px ${frame.glow}`,
        }}>
          {formatPoints(entry.points)} CP
        </div>
      </div>

      <SolidPodiumBlock
        rank={rank}
        height={blockHeight}
        label={String(rank)}
        blockWidth={blockWidth}
        animate={animate}
        depth={depth}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUNBURST BACKGROUND
// ─────────────────────────────────────────────────────────────────────────────
function rayPt(angleDeg, r) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return [500 + r * Math.cos(rad), 800 + r * Math.sin(rad)];
}

const RAY_PAIRS = [
  [-118, -107], [-103, -96], [-91, -81], [-77, -70], [-65, -56],
  [-52, -46],   [-41, -34],  [-30, -25], [-20, -15], [-11, -7],
  [-4, -1],     [1, 4],      [7, 11],    [15, 20],   [25, 30],
  [34, 41],     [46, 52],    [56, 65],   [70, 77],   [81, 91],
  [96, 103],    [107, 118],
];

function isFatRay(left, right) { return (right - left) >= 8; }

function PodiumBackground({ raysVisible }) {
  const R = 1600;

  return (
    <div style={{
      position:      'absolute',
      inset:         0,
      overflow:      'hidden',
      pointerEvents: 'none',
      zIndex:        0,
    }}>
      <svg
        viewBox="0 0 1000 800"
        preserveAspectRatio="xMidYMax meet"
        style={{
          position:   'absolute',
          inset:      0,
          width:      '100%',
          height:     '100%',
          opacity:    raysVisible ? 1 : 0,
          transition: 'opacity 0.18s ease 0ms',
        }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="rayFade" cx="50%" cy="100%" r="80%" gradientUnits="objectBoundingBox">
            <stop offset="0%"   stopColor="#FFD830" stopOpacity="0.55" />
            <stop offset="35%"  stopColor="#FFD830" stopOpacity="0.28" />
            <stop offset="70%"  stopColor="#FFD830" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#FFD830" stopOpacity="0"    />
          </radialGradient>
          <pattern id="lbDots2" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="10" cy="10" r="2" fill="rgba(255,255,255,0.14)" />
          </pattern>
          <radialGradient id="lbDotMask2" cx="50%" cy="44%" r="60%">
            <stop offset="0%"   stopColor="white" stopOpacity="0"    />
            <stop offset="50%"  stopColor="white" stopOpacity="0.12" />
            <stop offset="100%" stopColor="white" stopOpacity="1"    />
          </radialGradient>
          <mask id="lbDotsFade2">
            <rect width="100%" height="100%" fill="url(#lbDotMask2)" />
          </mask>
        </defs>

        <rect width="1000" height="800" fill="url(#lbDots2)" mask="url(#lbDotsFade2)" />

        {RAY_PAIRS.map(([leftAngle, rightAngle], i) => {
          const [lx, ly] = rayPt(leftAngle,  R);
          const [rx, ry] = rayPt(rightAngle, R);
          const fat = isFatRay(leftAngle, rightAngle);
          return (
            <polygon
              key={i}
              points={`500,800 ${lx},${ly} ${rx},${ry}`}
              fill="url(#rayFade)"
              opacity={fat ? 1 : 0.55}
              style={{ transition: `opacity 0.12s ease ${i * 10}ms` }}
            />
          );
        })}

        <radialGradient id="originGlow" cx="50%" cy="100%" r="25%" gradientUnits="objectBoundingBox">
          <stop offset="0%"   stopColor="#FFE040" stopOpacity="0.7" />
          <stop offset="40%"  stopColor="#FFD030" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#FFD030" stopOpacity="0"   />
        </radialGradient>
        <ellipse cx="500" cy="800" rx="180" ry="120" fill="url(#originGlow)" />
      </svg>

      <div style={{
        position:    'absolute', top: 0, left: '50%',
        transform:   'translateX(-50%)',
        width: 0, height: 0,
        borderLeft:  '240px solid transparent',
        borderRight: '240px solid transparent',
        borderTop:   '640px solid rgba(255,230,80,0.08)',
        opacity:     raysVisible ? 1 : 0,
        transition:  'opacity 1.5s ease 500ms',
        filter:      'blur(28px)',
      }} />
      <div style={{
        position:    'absolute', top: 0, left: '50%',
        transform:   'translateX(-50%)',
        width: 0, height: 0,
        borderLeft:  '100px solid transparent',
        borderRight: '100px solid transparent',
        borderTop:   '560px solid rgba(255,230,80,0.10)',
        opacity:     raysVisible ? 1 : 0,
        transition:  'opacity 1.4s ease 580ms',
        filter:      'blur(12px)',
      }} />
      <div style={{
        position:    'absolute', top: 0, left: '50%',
        transform:   'translateX(-50%)',
        width: 0, height: 0,
        borderLeft:  '36px solid transparent',
        borderRight: '36px solid transparent',
        borderTop:   '480px solid rgba(255,240,120,0.14)',
        opacity:     raysVisible ? 1 : 0,
        transition:  'opacity 1.3s ease 640ms',
        filter:      'blur(5px)',
      }} />
      <div style={{
        position:   'absolute', top: '6%', left: '50%',
        transform:  'translateX(-50%)',
        width: 380, height: 540,
        background: 'radial-gradient(ellipse 42% 100% at 50% 0%, rgba(255,230,80,0.12) 0%, transparent 76%)',
        opacity:    raysVisible ? 1 : 0,
        transition: 'opacity 1.6s ease 650ms',
      }} />
      <div style={{
        position:     'absolute', top: 0, left: '50%',
        transform:    'translateX(-50%)',
        width: 10, height: 60,
        background:   'linear-gradient(to bottom, rgba(255,240,120,0.85), transparent)',
        borderRadius: '0 0 999px 999px',
        opacity:      raysVisible ? 1 : 0,
        transition:   'opacity 1.2s ease 720ms',
        filter:       'blur(4px)',
      }} />
      <div style={{
        position:   'absolute', bottom: 0, left: '50%',
        transform:  'translateX(-50%)',
        width: '82%', height: 120,
        background: 'radial-gradient(ellipse at center, rgba(255,215,0,0.16) 0%, transparent 72%)',
        opacity:    raysVisible ? 1 : 0,
        transition: 'opacity 0.35s ease 60ms',
      }} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PODIUM STAGE
// ─────────────────────────────────────────────────────────────────────────────
function PodiumStage({ top3, raysVisible, podiumVisible, isStudents, scale }) {
  const depth     = Math.round(DEPTH_BASE * scale);
  const positions = [top3[1], top3[0], top3[2]];
  const ranks     = [2, 1, 3];
  const delays    = [140, 0, 300];

  return (
    <div style={{
      position: 'relative',
      padding:  `${scale < 1 ? '2rem' : '4rem'} ${scale < 1 ? '0.5rem' : '2rem'} 0`,
    }}>
      <PodiumBackground raysVisible={raysVisible} />

      <div style={{
        display:        'flex',
        alignItems:     'flex-end',
        justifyContent: 'center',
        gap:            -depth,
        position:       'relative',
        zIndex:         1,
        overflow:       'hidden',
      }}>
        {positions.map((entry, posIdx) => {
          if (!entry) return <div key={posIdx} />;
          return (
            <PodiumColumn
              key={posIdx}
              entry={entry}
              rank={ranks[posIdx]}
              posIdx={posIdx}
              isStudents={isStudents}
              animate={podiumVisible}
              delayMs={delays[posIdx]}
              scale={scale}
            />
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LIQUID GLASS ROW STYLE
// ─────────────────────────────────────────────────────────────────────────────
function glassRowStyle(accentColor, animate, delay) {
  const rgb = hexToRgb(accentColor);
  return {
    display:        'flex',
    alignItems:     'center',
    gap:            '10px',
    padding:        '12px 14px',
    borderRadius:   '14px',
    background:     `linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.025) 50%, rgba(${rgb},0.07) 100%)`,
    border:         `1.5px solid rgba(${rgb},0.38)`,
    boxShadow:      `0 1px 0 rgba(255,255,255,0.13) inset, 0 -1px 0 rgba(0,0,0,0.18) inset, 0 4px 28px rgba(0,0,0,0.28), 0 2px 18px rgba(${rgb},0.1)`,
    backdropFilter: 'blur(14px)',
    marginBottom:   '8px',
    position:       'relative',
    overflow:       'hidden',
    opacity:        animate ? 1 : 0,
    transform:      animate ? 'translateY(0)' : 'translateY(24px)',
    transition:     `opacity 0.38s ease ${delay}ms, transform 0.42s cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CAMPUS ROW
// ─────────────────────────────────────────────────────────────────────────────
function CampusRow({ entry, rank, maxPoints, animate, color, delay, isMobile }) {
  const pct = maxPoints > 0 ? (entry.points / maxPoints) * 100 : 0;
  const rgb = hexToRgb(color);

  return (
    <div style={glassRowStyle(color, animate, delay)}>
      <div style={{
        position:      'absolute', top: 0, left: 0, right: 0, height: '1.5px',
        background:    `linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 35%, rgba(${rgb},0.45) 55%, transparent 100%)`,
        pointerEvents: 'none',
      }} />

      <div style={{
        flexShrink:  0,
        width:       44,
        height:      44,
        borderRadius:'11px',
        background:  `rgba(${rgb},0.15)`,
        border:      `2px solid rgba(${rgb},0.45)`,
        display:     'grid',
        placeItems:  'center',
        fontFamily:  "'Nunito', sans-serif",
        fontSize:    '1.1rem',
        fontWeight:  900,
        color:       color,
        boxShadow:   `0 0 14px rgba(${rgb},0.25), inset 0 1px 0 rgba(255,255,255,0.1)`,
      }}>
        {rank}
      </div>

      {!isMobile && (
        <div style={{
          width:        64,
          height:       64,
          borderRadius: '13px',
          flexShrink:   0,
          overflow:     'hidden',
          position:     'relative',
          border:       `2px solid rgba(${rgb},0.5)`,
          background:   '#001a4d',
          boxShadow:    `0 0 16px rgba(${rgb},0.3)`,
        }}>
          <Image
            src="/assets/logos/nu_logo.png"
            alt="NU"
            fill
            sizes="64px"
            style={{ objectFit: 'cover' }}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              if (e.currentTarget.parentElement) {
                e.currentTarget.parentElement.innerHTML =
                  '<span style="color:#FFD700;font-size:1rem;font-weight:900;font-family:Nunito,sans-serif;display:flex;align-items:center;justify-content:center;width:100%;height:100%;">NU</span>';
              }
            }}
          />
        </div>
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          margin:       0,
          fontFamily:   "'Nunito', sans-serif",
          fontSize:     isMobile ? '1rem' : '1.15rem',
          fontWeight:   800,
          color:        'var(--lb-name-color, #fff)',
          overflow:     'hidden',
          textOverflow: 'ellipsis',
          whiteSpace:   'nowrap',
        }}>
          {entry.campus}
        </p>
        {!isMobile && (
          <div style={{
            marginTop:    '7px',
            height:       8,
            borderRadius: 999,
            background:   'rgba(255,255,255,0.06)',
            overflow:     'hidden',
          }}>
            <div style={{
              height:       '100%',
              borderRadius: 999,
              background:   `linear-gradient(90deg, ${color}bb, ${color})`,
              width:        animate ? `${pct}%` : '0%',
              boxShadow:    `0 0 10px ${color}99`,
              transition:   animate ? `width 1.1s cubic-bezier(0.34,1.1,0.64,1) ${delay + 80}ms` : 'none',
            }} />
          </div>
        )}
      </div>

      {!isMobile && <TierBadge points={entry.points} />}

      <div style={{
        flexShrink:   0,
        background:   `rgba(${rgb},0.13)`,
        border:       `2px solid rgba(${rgb},0.4)`,
        borderRadius: '10px',
        padding:      isMobile ? '6px 10px' : '9px 22px',
        fontFamily:   "'Nunito', sans-serif",
        fontSize:     isMobile ? '0.85rem' : '1.05rem',
        fontWeight:   900,
        color:        color,
        whiteSpace:   'nowrap',
      }}>
        {formatPoints(entry.points)} CP
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STUDENT ROW  (mobile-optimised)
// ─────────────────────────────────────────────────────────────────────────────
function StudentRow({ student, rank, animate, delay, isMobile }) {
  const color = student.avatarColor;
  const rgb   = hexToRgb(color);
  const tier  = getCurrentTier(student.points);

  return (
    <div style={glassRowStyle(color, animate, delay)}>
      {/* shimmer line */}
      <div style={{
        position:      'absolute', top: 0, left: 0, right: 0, height: '1.5px',
        background:    `linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.2) 35%, rgba(${rgb},0.4) 55%, transparent 100%)`,
        pointerEvents: 'none',
      }} />

      {/* rank badge — compact on mobile */}
      <div style={{
        flexShrink:  0,
        width:       isMobile ? 36 : 44,
        height:      isMobile ? 36 : 44,
        borderRadius:'10px',
        background:  `rgba(${rgb},0.15)`,
        border:      `2px solid rgba(${rgb},0.45)`,
        display:     'grid',
        placeItems:  'center',
        fontFamily:  "'Nunito', sans-serif",
        fontSize:    isMobile ? '0.95rem' : '1.2rem',
        fontWeight:  900,
        color:       color,
        boxShadow:   `0 0 14px rgba(${rgb},0.25)`,
      }}>
        {rank}
      </div>

      {/* avatar circle */}
      <div style={{
        width:          isMobile ? 40 : 52,
        height:         isMobile ? 40 : 52,
        borderRadius:   '12px',
        flexShrink:     0,
        background:     `radial-gradient(circle at 35% 30%, ${color}ee, ${color}66)`,
        border:         `2px solid rgba(${rgb},0.6)`,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        fontFamily:     "'Nunito', sans-serif",
        fontWeight:     900,
        fontSize:       isMobile ? '0.95rem' : '1.3rem',
        color:          '#fff',
        textShadow:     '0 1px 3px rgba(0,0,0,0.5)',
        boxShadow:      `0 0 14px rgba(${rgb},0.35)`,
      }}>
        {student.initials}
      </div>

      {/* name + campus + tier pill (mobile stacks them) */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: isMobile ? 2 : 3 }}>
        <p style={{
          margin:       0,
          fontFamily:   "'Nunito', sans-serif",
          fontSize:     isMobile ? '0.88rem' : '1.15rem',
          fontWeight:   800,
          color:        'var(--lb-name-color, #fff)',
          overflow:     'hidden',
          textOverflow: 'ellipsis',
          whiteSpace:   'nowrap',
          lineHeight:   1.2,
        }}>
          {student.name}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap', overflow: 'hidden' }}>
          <p style={{
            margin:       0,
            fontFamily:   "'Nunito', sans-serif",
            fontSize:     isMobile ? '0.7rem' : '0.82rem',
            fontWeight:   600,
            color:        `rgba(${rgb},0.75)`,
            whiteSpace:   'nowrap',
            flexShrink:   0,
          }}>
            {student.campus}
          </p>

          {/* tier pill always visible, even on mobile */}
          <span style={{
            fontSize:      isMobile ? '0.58rem' : '0.62rem',
            padding:       isMobile ? '1px 6px' : '2px 8px',
            borderRadius:  999,
            fontWeight:    800,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            background:    `${tier.tierColor}22`,
            color:         tier.tierColor,
            border:        `1px solid ${tier.tierColor}55`,
            whiteSpace:    'nowrap',
            fontFamily:    "'Nunito', sans-serif",
            boxShadow:     `0 0 5px ${tier.tierColor}33`,
            flexShrink:    0,
          }}>
            {tier.label}
          </span>
        </div>
      </div>

      {/* CP pill */}
      <div style={{
        flexShrink:   0,
        background:   `rgba(${rgb},0.13)`,
        border:       `2px solid rgba(${rgb},0.4)`,
        borderRadius: '10px',
        padding:      isMobile ? '6px 10px' : '9px 22px',
        fontFamily:   "'Nunito', sans-serif",
        fontSize:     isMobile ? '0.82rem' : '1.05rem',
        fontWeight:   900,
        color:        color,
        whiteSpace:   'nowrap',
      }}>
        {formatPoints(student.points)} CP
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TOGGLE
// ─────────────────────────────────────────────────────────────────────────────
function Toggle({ active, onChange }) {
  return (
    <div style={{
      display:        'inline-flex',
      background:     'var(--surface-alt, rgba(0,0,0,0.2))',
      border:         '1px solid var(--card-border, rgba(255,255,255,0.1))',
      borderRadius:   999,
      padding:        '4px',
      backdropFilter: 'blur(10px)',
    }}>
      {['Campuses', 'Students'].map((label) => {
        const isActive = active === label.toLowerCase();
        return (
          <button
            key={label}
            onClick={() => onChange(label.toLowerCase())}
            style={{
              border:        'none',
              cursor:        'pointer',
              borderRadius:  999,
              padding:       '7px 20px',
              fontFamily:    "'Nunito', sans-serif",
              fontSize:      '0.8rem',
              fontWeight:    800,
              letterSpacing: '0.03em',
              transition:    'all 0.25s cubic-bezier(0.34,1.2,0.64,1)',
              background:    isActive ? 'linear-gradient(135deg, #FFD700 0%, #D4A017 100%)' : 'transparent',
              color:         isActive ? '#001133' : 'var(--text-muted, rgba(255,255,255,0.5))',
              boxShadow:     isActive ? '0 0 20px rgba(255,215,0,0.5), 0 2px 8px rgba(0,0,0,0.3)' : 'none',
              transform:     isActive ? 'scale(1.03)' : 'scale(1)',
            }}
          >
            {label === 'Campuses' ? '🏫 Campuses' : '🎓 Students'}
          </button>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SEPARATOR
// ─────────────────────────────────────────────────────────────────────────────
function Separator() {
  return (
    <div style={{
      height:     1,
      background: 'linear-gradient(to right, transparent, var(--border, rgba(255,255,255,0.1)), transparent)',
      margin:     '16px 0 14px',
    }} />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SKELETON
// ─────────────────────────────────────────────────────────────────────────────
function Skeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '0.5rem 0' }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} style={{
          height:         72,
          borderRadius:   14,
          background:     'var(--surface-alt, rgba(255,255,255,0.04))',
          border:         '1.5px solid var(--card-border, rgba(255,255,255,0.07))',
          animation:      'skPulse 1.4s ease-in-out infinite',
          animationDelay: `${i * 90}ms`,
        }} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────────────────────
export default function FeedPageLeaderboard() {
  const [view,          setView]          = useState('campuses');
  const [isMobile,      setIsMobile]      = useState(false);

  const [raysVisible,   setRaysVisible]   = useState(false);
  const [podiumVisible, setPodiumVisible] = useState(false);
  const [listVisible,   setListVisible]   = useState(false);

  const campusData  = [...CAMPUS_DATA_RAW].sort((a, b) => b.points - a.points);
  const studentData = [...NU_MANILA_STUDENTS].sort((a, b) => b.points - a.points).slice(0, 50);
  const maxPts      = campusData[0]?.points ?? 1;

  const isStudents = view === 'students';
  const top3       = isStudents ? studentData.slice(0, 3) : campusData.slice(0, 3);
  const listItems  = isStudents ? studentData.slice(3) : campusData.slice(3);
  const scale      = isMobile ? SCALE_MOBILE : SCALE_DESKTOP;
  const depth      = Math.round(DEPTH_BASE * scale);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    setRaysVisible(false);
    setPodiumVisible(false);
    setListVisible(false);

    const t1 = setTimeout(() => setRaysVisible(true),   60);
    const t2 = setTimeout(() => setPodiumVisible(true), 220);
    const t3 = setTimeout(() => setListVisible(true),   560);

    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [view]);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&display=swap');
        @keyframes starFloat {
          0%,100% { transform: translateY(0) scale(1);       opacity: 0.55; }
          50%      { transform: translateY(-8px) scale(1.15); opacity: 0.15; }
        }
        @keyframes skPulse { 0%,100% { opacity:1; } 50% { opacity:0.3; } }
      `}</style>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Toggle active={view} onChange={setView} />
        </div>

        <div style={{
          borderRadius:  'var(--radius-lg, 20px)',
          overflow:      'visible',
          position:      'relative',
          background:    'var(--card-bg)',
          border:        '1.5px solid var(--card-border)',
          boxShadow:     '0 8px 48px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.04) inset',
          paddingBottom: '1.5rem',
          clipPath:      'inset(0 round var(--radius-lg, 20px))',
        }}>

          {/* Star particles */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden', borderRadius: 'var(--radius-lg, 20px)' }}>
            {[
              { t:'6%',  l:'4%',  s:2.5, d:0   },
              { t:'12%', l:'91%', s:2,   d:0.9  },
              { t:'2%',  l:'55%', s:2,   d:1.6  },
              { t:'28%', l:'82%', s:3,   d:2.3  },
              { t:'44%', l:'2%',  s:2,   d:0.5  },
              { t:'58%', l:'96%', s:2,   d:1.3  },
              { t:'72%', l:'10%', s:3,   d:1.9  },
              { t:'88%', l:'68%', s:2,   d:0.7  },
              { t:'95%', l:'30%', s:2,   d:2.5  },
            ].map((s, i) => (
              <div key={i} style={{
                position:       'absolute', top: s.t, left: s.l,
                width:          s.s, height: s.s, borderRadius: '50%',
                background:     '#FFD700',
                opacity:        0.35,
                animation:      `starFloat ${3 + i * 0.35}s ease-in-out infinite`,
                animationDelay: `${s.d}s`,
              }} />
            ))}
          </div>

          {/* Podium */}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <PodiumStage
              top3={top3}
              raysVisible={raysVisible}
              podiumVisible={podiumVisible}
              isStudents={isStudents}
              scale={scale}
            />
          </div>

          {/* List rank 4+ */}
          <div style={{
            position: 'relative',
            zIndex:   1,
            padding:  isMobile ? '0 0.75rem 0.5rem' : '0 1.25rem 0.5rem',
          }}>
            <Separator />

            {isStudents ? (
              listItems.map((student, i) => (
                <StudentRow
                  key={student.id}
                  student={student}
                  rank={i + 4}
                  animate={listVisible}
                  delay={Math.min(i * 30, 420)}
                  isMobile={isMobile}
                />
              ))
            ) : (
              listItems.map((entry, i) => (
                <CampusRow
                  key={entry.campus}
                  entry={entry}
                  rank={i + 4}
                  maxPoints={maxPts}
                  animate={listVisible}
                  color={SDG_COLORS[(i + 3) % SDG_COLORS.length]}
                  delay={Math.min(i * 30, 420)}
                  isMobile={isMobile}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}