/**
 * slide_navigate.js
 * Ambag+ — Shared page transition utility
 * Path: app/lib/slide_navigate.js
 *
 * Slides a full-screen green overlay in, waits for it to fully cover the
 * screen, THEN navigates — preventing the destination page from flashing
 * through underneath the animation.
 *
 * WHY THIS MATTERS FOR THE BADGE MODAL:
 *   The Spark badge relies on `isNewUser` being present in sessionStorage
 *   when the feed page mounts. If router.push() fires before the overlay
 *   is fully opaque, the feed page mounts once (reads + removes isNewUser,
 *   sets sparkPendingRef = true), then the overlay finishes and calls
 *   router.push() a second time — mounting the feed page again with isNewUser
 *   already gone. slideAndNavigate prevents this by ensuring router.push()
 *   fires exactly once, only after the screen is fully covered.
 *
 * Usage:
 *   import { slideAndNavigate } from '@/app/lib/slide_navigate';
 *   slideAndNavigate(router, '/feed_page');
 */

// Module-level guard: if a slide is already in flight (e.g. onAuthStateChanged
// firing while the user is mid-click on "Head to feed"), drop the duplicate.
let _navigating = false;

/**
 * Animates a full-screen overlay sliding in from the right, navigates to
 * the destination once the overlay is fully covering the screen, then slides
 * the overlay out to the left.
 *
 * Safe to call multiple times concurrently — subsequent calls while an
 * animation is already in flight are silently dropped.
 *
 * @param {import('next/navigation').AppRouterInstance} router
 * @param {string} href - Destination path (e.g. '/feed_page')
 */
export function slideAndNavigate(router, href) {
  if (_navigating) return;
  _navigating = true;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 9999;
    background-color: #1a6b3c;
    transform: translateX(100%);
    transition: transform 0.45s cubic-bezier(0.7, 0, 0.3, 1);
    pointer-events: all;
  `;
  document.body.appendChild(overlay);

  // Force a reflow so the browser registers the initial transform before
  // the transition starts. More reliable than double-rAF across browsers.
  overlay.getBoundingClientRect();

  // Slide IN — overlay moves from right edge to fully covering the screen
  overlay.style.transform = 'translateX(0%)';

  overlay.addEventListener('transitionend', () => {
    // Overlay is now fully opaque — safe to navigate without any flash
    router.push(href);

    // Wait for the new page to mount before sliding out
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        overlay.style.transform = 'translateX(-100%)';
        overlay.addEventListener(
          'transitionend',
          () => {
            overlay.remove();
            _navigating = false;
          },
          { once: true },
        );
      });
    });
  }, { once: true });
}