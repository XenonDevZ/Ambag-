/**
 * route.js
 * app/api/suggest-topics/route.js
 *
 * GET /api/suggest-topics
 *
 * Returns AI-generated SDG topic suggestions:
 *   { trending: {...}, interesting: [...] }
 *
 * Backed by app/utils/ai_topic_suggestion.js (Anthropic Haiku 4.5).
 * The util handles its own caching logic (6h rotation seed in prompt).
 * This route adds a server-side in-memory cache so rapid successive
 * requests (e.g. multiple users opening the modal at once) don't
 * each fire a separate API call.
 *
 * Server-side cache TTL: 6 hours (matches the 6h seed rotation).
 */

import { NextResponse } from 'next/server';
import { generateTopicSuggestions } from '@/app/utils/ai_topic_suggestion';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

let _serverCache       = null;
let _serverCacheExpiry = 0;

export async function GET() {
  try {
    // Serve from server-side cache if still fresh
    if (_serverCache && Date.now() < _serverCacheExpiry) {
      return NextResponse.json(_serverCache, {
        headers: { 'X-Cache': 'HIT' },
      });
    }

    const topics = await generateTopicSuggestions();

    _serverCache       = topics;
    _serverCacheExpiry = Date.now() + CACHE_TTL_MS;

    return NextResponse.json(topics, {
      headers: { 'X-Cache': 'MISS' },
    });

  } catch (err) {
    console.error('[/api/suggest-topics] Unhandled error:', err.message);
    return NextResponse.json(
      { error: 'Topic suggestions temporarily unavailable.' },
      { status: 500 }
    );
  }
}