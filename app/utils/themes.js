import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';

export const THEMES = {
  forest:    'forest',    // Light Mode   — default (dark sidebar · mint cards · white canvas)
  meadow:    'meadow',    // Dark Mode    — Facebook / Claude.ai dark
  arcade:    'arcade',    // Arcade Mode  — ARC UI: deep purple · neon cyan/yellow
  nationalu: 'nationalu', // National U   — navy blue · gold · white
};

export const THEME_META = {
  forest: {
    label:   'Light Mode',
    isDark:  false,
    palette: ['#1a2e1a', '#4db89a', '#8fe08a', '#ffffff'],
  },
  meadow: {
    label:   'Dark Mode',
    isDark:  true,
    palette: ['#18191a', '#242526', '#3a3b3c', '#e4e6eb'],
  },
  arcade: {
    label:   'Arcade Mode',
    isDark:  true,
    palette: ['#0f0b2d', '#1a1245', '#5b21b6', '#00e5c8'],
  },
  nationalu: {
    label:   'National U',
    isDark:  false,
    palette: ['#1a237e', '#283593', '#f9a825', '#ffffff'],
  },
};

/**
 * Returns true if the given theme name has a light (white/light-colored) background.
 * Use this to conditionally swap out white text in components.
 */
export function isLightTheme(themeName) {
  return !THEME_META[themeName]?.isDark ?? true;
}

/**
 * Returns the current active theme name from localStorage (or 'forest' as default).
 */
export function getActiveTheme() {
  if (typeof window === 'undefined') return THEMES.forest;
  return localStorage.getItem('ambag-theme') || THEMES.forest;
}

/** Apply theme to <html data-theme="..."> and persist to localStorage. */
export function setTheme(themeName) {
  const html = document.documentElement;
  if (themeName === THEMES.forest) {
    html.removeAttribute('data-theme');
  } else {
    html.setAttribute('data-theme', themeName);
  }
  localStorage.setItem('ambag-theme', themeName);
}

/**
 * Restore saved skin from localStorage on initial page load.
 */
export function initTheme() {
  if (typeof window === 'undefined') return;
  const saved = localStorage.getItem('ambag-theme');
  if (saved && saved !== THEMES.forest && Object.values(THEMES).includes(saved)) {
    setTheme(saved);
  } else if (!saved || saved === THEMES.forest) {
    document.documentElement.removeAttribute('data-theme');
    if (!saved) {
      localStorage.setItem('ambag-theme', THEMES.forest);
    }
  }
}

/**
 * Save the chosen theme to Firestore for the signed-in user.
 * Applies to DOM + localStorage immediately.
 */
export async function saveThemeToFirestore(themeName) {
  setTheme(themeName);

  const user = auth.currentUser;
  if (!user) return;

  try {
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, { theme: themeName });
  } catch (err) {
    console.error('[themes] Failed to save theme to Firestore:', err);
  }
}

/**
 * Load user's saved theme from Firestore and apply it.
 */
export async function loadThemeFromFirestore(uid) {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const saved = snap.data()?.theme;
      if (saved && Object.values(THEMES).includes(saved)) {
        setTheme(saved);
        return saved;
      }
    }
  } catch (err) {
    console.error('[themes] Failed to load theme from Firestore:', err);
  }

  const local = localStorage.getItem('ambag-theme');
  if (local && Object.values(THEMES).includes(local)) {
    setTheme(local);
    return local;
  }

  setTheme(THEMES.forest);
  return THEMES.forest;
}

/** Read a CSS custom property at runtime (for Chart.js, canvas, etc.). */
export function getCSSVar(varName) {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
}

/**
 * Returns the appropriate text color for content that would otherwise be white.
 * On light themes (forest, nationalu) this returns a dark readable color.
 * On dark themes it returns the white/light value.
 *
 * Use in inline styles or className logic:
 *   style={{ color: getSafeWhite() }}
 *   style={{ color: getSafeWhite('secondary') }}
 */
export function getSafeWhite(variant = 'primary') {
  return getCSSVar(`--safe-white${variant === 'primary' ? '' : `-${variant}`}`);
}

/**
 * Convenience hook-free helper: returns Tailwind-compatible className overrides
 * for text that should be white on dark themes but readable on light themes.
 *
 * Usage:
 *   <p className={safeWhiteClass()}>Hello</p>
 *   // → 'text-white' on dark themes
 *   // → uses CSS var override on light themes (handled by globals.css)
 *
 * Since globals.css already overrides .text-white on light themes via CSS,
 * you can safely keep using className="text-white" everywhere —
 * the CSS will automatically correct it. This helper is for cases where
 * you prefer to apply the right class up front.
 */
export function safeWhiteClass(themeName) {
  const theme = themeName || getActiveTheme();
  if (isLightTheme(theme)) {
    return 'text-[var(--text-on-surface-primary)]';
  }
  return 'text-white';
}

/**
 * Returns inline style object with the correct text color for
 * content that would otherwise be white.
 *
 * Usage:
 *   <p style={safeWhiteStyle()}>Hello</p>
 */
export function safeWhiteStyle(themeName, variant = 'primary') {
  const theme = themeName || getActiveTheme();
  const varMap = {
    primary:   '--text-on-surface-primary',
    secondary: '--text-on-surface-secondary',
    muted:     '--text-on-surface-muted',
    faint:     '--text-on-surface-faint',
  };
  return { color: `var(${varMap[variant] ?? varMap.primary})` };
}