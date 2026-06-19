// app/layout.tsx
// ─── NO 'use client' here — layout must be a Server Component
//     so we can inject the blocking <script> before any paint. ───

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets:  ['latin'],
  weight:   ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display:  'swap',
});

export const metadata: Metadata = {
  title:       'Ambag+',
  description: 'SDG Community Platform',
};

/**
 * ThemeScript — runs SYNCHRONOUSLY before a single pixel is painted,
 * giving zero flash-of-light-theme on refresh.
 *
 * Rules mirror setTheme() in themes.js:
 *   • 'forest' (default) → no attribute on <html>
 *   • anything else      → data-theme="<value>"
 */
function ThemeScript() {
  const script = `(function(){try{var t=localStorage.getItem('ambag-theme');if(t&&t!=='forest'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

/**
 * FacebookSDKScript — loads the Facebook JS SDK asynchronously.
 *
 * • Uses your NEXT_PUBLIC_FACEBOOK_APP_ID env var so the SDK is scoped
 *   to your app (enables Insights + the official Share Dialog).
 * • Falls back gracefully if the env var is missing — the sharer.php
 *   fallback in web_share.js will still work without an App ID.
 * • xfbml=1  → auto-parses any <div class="fb-share-button"> on the page.
 * • version   → always pin to a stable Graph API version.
 */
function FacebookSDKScript() {
  const appId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID ?? '';

  const script = `
    (function(d, s, id) {
      if (d.getElementById(id)) return;
      var js = d.createElement(s);
      js.id = id;
      js.src = "https://connect.facebook.net/en_US/sdk.js";
      js.async = true;
      js.defer = true;
      d.getElementsByTagName('head')[0].appendChild(js);
    }(document, 'script', 'facebook-jssdk'));

    window.fbAsyncInit = function() {
      FB.init({
        appId:   '${appId}',
        xfbml:   true,
        version: 'v19.0',
      });
    };
  `;

  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning stops React complaining that the server-rendered
    // <html> has no data-theme but the client's blocking script may have added one.
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <head>
        {/* Theme must be first — blocks paint to prevent flash */}
        <ThemeScript />
      </head>
      <body style={{ fontFamily: 'var(--font-body)' }}>
        {/* Required empty root div for the Facebook SDK */}
        <div id="fb-root" />

        {children}

        {/* Facebook SDK — deferred, non-blocking, injected at end of body */}
        <FacebookSDKScript />
      </body>
    </html>
  );
}