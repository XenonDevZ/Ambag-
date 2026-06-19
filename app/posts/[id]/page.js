// app/posts/[id]/page.js
//
// WHY NO redirect():
// Facebook's scraper follows HTTP redirects and scrapes the *final* URL.
// A server-side redirect() here meant FB scraped /feed_page instead of this
// route, so none of our OG tags were ever read.
//
// FIX: Render a real HTML page with all OG meta tags in <head>, then use a
// client-side <meta http-equiv="refresh"> + JS to send human visitors to the
// feed. Facebook's bot does not execute JS or follow meta-refresh, so it stays
// on this page and reads the tags. Real users are forwarded instantly.

import { notFound }          from 'next/navigation';
import { cache }             from 'react';
import { getAdminFirestore } from '@/app/lib/firebase-admin';

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://ambag-plus.vercel.app';

export const revalidate = 60;

// ── Cached fetch via Admin SDK ────────────────────────────────────────────────
const getPost = cache(async (id) => {
  try {
    const adminDb = getAdminFirestore();
    const snap    = await adminDb.collection('posts').doc(id).get();
    if (snap.exists) return { id: snap.id, ...snap.data() };
  } catch (err) {
    console.error(`[PostPage] Firestore Admin error for post ${id}:`, err.message);
  }
  return null;
});

// ── OG image builder ──────────────────────────────────────────────────────────
function buildOgImage(firstMedia) {
  if (!firstMedia) return `${BASE_URL}/og-default.png`;

  const rawUrl =
    firstMedia.url         ??
    firstMedia.uri         ??
    firstMedia.src         ??
    firstMedia.downloadURL ??
    null;

  if (!rawUrl) return `${BASE_URL}/og-default.png`;

  try {
    const resourceType = firstMedia.resourceType ?? firstMedia.type ?? '';
    const mimeType     = firstMedia.mimeType ?? '';
    const isVideo      = resourceType === 'video' || mimeType.startsWith('video/');

    if (isVideo) {
      return rawUrl
        .replace('/video/upload/', '/video/upload/so_0,f_jpg/')
        .replace(/\.[^.]+$/, '.jpg');
    }

    if (rawUrl.includes('cloudinary.com')) {
      return rawUrl.replace(
        '/image/upload/',
        '/image/upload/c_fill,w_1200,h_630,f_jpg,q_auto/'
      );
    }

    return rawUrl;
  } catch {
    return `${BASE_URL}/og-default.png`;
  }
}

function resolveFirstMedia(post) {
  const arr =
    (Array.isArray(post.mediaItems) && post.mediaItems.length > 0 ? post.mediaItems : null) ??
    (Array.isArray(post.media)      && post.media.length      > 0 ? post.media      : null) ??
    [];
  return arr[0] ?? null;
}

// ── Metadata (Next.js <head> injection) ───────────────────────────────────────
export async function generateMetadata({ params }) {
  const { id } = await params;
  const post   = await getPost(id);

  if (!post) {
    return {
      title:       'Post not found · Ambag+',
      description: 'This post may have been removed.',
    };
  }

  const firstMedia   = resolveFirstMedia(post);
  const rawText      = (post.text ?? '').trim();
  const authorName   =
    [post.user?.firstName, post.user?.lastName].filter(Boolean).join(' ') ||
    'An Ambag+ contributor';
  const hashtags     = (post.hashtags ?? [])
    .map(h => h.startsWith('#') ? h : `#${h}`)
    .join(' ');

  // The post caption is the primary content — always show it first.
  const captionFull  = rawText || hashtags || 'Check out this SDG contribution on Ambag+.';
  const captionShort = captionFull.length > 200
    ? captionFull.slice(0, 199) + '…'
    : captionFull;

  // og:title → post caption (Facebook bold headline in link preview)
  const ogTitleCaption = captionFull.length > 80
    ? captionFull.slice(0, 79) + '…'
    : captionFull;
  const ogTitle = `${ogTitleCaption} · Ambag+`;

  // og:description → full caption + hashtags (body text under headline)
  let ogDescription = captionShort;
  if (rawText && hashtags) {
    const withTags = `${captionShort}\n${hashtags}`;
    ogDescription  = withTags.length <= 300 ? withTags : captionShort;
  }

  const ogImage  = buildOgImage(firstMedia);
  const postUrl  = `${BASE_URL}/posts/${id}`;
  const pageTitle = rawText
    ? `${authorName}: "${ogTitleCaption}" · Ambag+`
    : `${authorName} on Ambag+ · ${hashtags || 'SDG Contribution'}`;

  return {
    title:       pageTitle,
    description: ogDescription,
    openGraph: {
      type:        'article',
      url:         postUrl,
      title:       ogTitle,
      description: ogDescription,
      images: [
        {
          url:    ogImage,
          width:  1200,
          height: 630,
          alt:    captionShort || 'Ambag+ post',
        },
      ],
      siteName: 'Ambag+',
    },
    twitter: {
      card:        'summary_large_image',
      title:       ogTitle,
      description: ogDescription,
      images:      [ogImage],
    },
    alternates: {
      canonical: postUrl,
    },
  };
}

// ── Page component ────────────────────────────────────────────────────────────
// Renders a minimal "redirecting…" page.
// - <meta http-equiv="refresh"> handles browsers with JS disabled.
// - The inline <script> immediately sends JS-enabled users to the feed.
// - Facebook's crawler does NOT execute JS or follow meta-refresh, so it
//   stays here and reads the OG tags injected by generateMetadata() above.
export default async function PostPage({ params }) {
  const { id } = await params;
  const post   = await getPost(id);
  if (!post) notFound();

  const feedUrl = `/feed_page?tab=feed&postId=${id}`;

  return (
    <>
      {/* meta-refresh fallback for no-JS browsers */}
      <meta httpEquiv="refresh" content={`0;url=${feedUrl}`} />

      {/* JS redirect for real users — executes immediately */}
      <script
        dangerouslySetInnerHTML={{
          __html: `window.location.replace(${JSON.stringify(feedUrl)});`,
        }}
      />

      {/* Visible content while redirect is in flight */}
      <div style={{
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        height:         '100vh',
        fontFamily:     'sans-serif',
        color:          '#555',
        gap:            '1rem',
      }}>
        <p style={{ fontSize: '1.1rem', margin: 0 }}>Redirecting to post…</p>
        <a
          href={feedUrl}
          style={{ color: '#4db89a', fontSize: '0.9rem' }}
        >
          Click here if you are not redirected
        </a>
      </div>
    </>
  );
}