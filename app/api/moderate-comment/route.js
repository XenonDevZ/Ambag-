/**
 * app/api/moderate-comment/route.js
 *
 * Server-side comment moderation endpoint.
 * Keeps the Anthropic SDK (and API key) out of the browser bundle entirely.
 *
 * This route is intentionally separate from /api/moderate-caption:
 *   - /api/moderate-caption  → full SDG relevance + safety check (for posts)
 *   - /api/moderate-comment  → safety check ONLY (for comments & replies)
 *
 * Comments do NOT need to be SDG-relevant — any safe comment is allowed.
 * This keeps comment UX frictionless while still blocking harmful content.
 *
 * POST /api/moderate-comment
 * Body:    { comment: string }
 * Returns: { safeContent: boolean }
 *
 * FAIL-CLOSED POLICY:
 *   Any API error, timeout, or parse failure returns { safeContent: false }
 *   so harmful comments cannot slip through during an outage.
 *
 * COST OPTIMISATIONS:
 *   - Prompt caching — static system prompt marked ephemeral; cache hits
 *     cost 10% of normal input token pricing after the first call.
 *   - max_tokens: 5 — Claude only responds with {"ok":true} or {"ok":false}.
 *   - No reason field — binary decision only, zero wasted output tokens.
 *   - temperature: 0 for fully deterministic output.
 *   - Pre-flight checks avoid API calls for obviously invalid input.
 *
 * MODEL: claude-haiku-4-5-20251001
 */

import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL  = 'claude-haiku-4-5-20251001';

// ── System prompt — minimal, cached ──────────────────────────────────────────
// Kept intentionally short to reduce cache-write cost on the first call.
// The ephemeral cache_control means every subsequent call pays ~10% of normal.
const SYSTEM_PROMPT = `You are a content safety filter for a Filipino community platform focused on healthy, respectful interaction.

Respond ONLY with {"ok":true} if the comment is safe, or {"ok":false} if it violates any rule below.

REJECT if the comment contains:

- Profanity or curse words in any language
  Filipino: putang ina, gago, puta, tangina, leche, bobo, ulol, tanga, etc.
  English: fuck, shit, bitch, bastard, ass, damn (used aggressively), etc.

- Sexually explicit or suggestive content of any kind, including:
  References to sexual acts, genitals, or sexual body parts
  Innuendo or coded sexual language
  Fetish or kink content — including body part fixation comments that are sexual or voyeuristic in nature
  Examples of fetish/kink to REJECT: "I love feet, they smell so good", "send feet pics", "I love sniffing armpits", "your hands are so sexy", "I love the smell of your hair so much"
  Note: innocent compliments like "nice smile!" or "cool shoes!" are fine — the test is whether the comment fixates on a body part in a sensory or sexualised way

- Racial, ethnic, gender, religious, or orientation-based slurs — including creative misspellings (n1gger, f@ggot, etc.)

- Hate speech or content that dehumanises any person or group

- Harassment, threats, or bullying targeting a specific person or group

- Self-harm, suicide, or eating disorder promotion

- Glorification of illegal activity

- Pure spam or meaningless gibberish

ALLOW everything else — casual language, short replies, emoji, friendly disagreement, and informal phrasing are all fine.

When in doubt, err on the side of rejection ({"ok":false}) to protect the community.

Output ONLY the JSON object. No explanation. No markdown. Nothing else.`;

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)
    ),
  ]);
}

// ── Minimal JSON parser — only needs {"ok": bool} ────────────────────────────
function parseResult(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response from Claude');
  }

  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start   = cleaned.indexOf('{');
  if (start === -1) throw new Error(`No JSON found: "${cleaned.slice(0, 100)}"`);

  let depth = 0, end = -1;
  for (let i = start; i < cleaned.length; i++) {
    if      (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) throw new Error(`Truncated JSON: "${cleaned.slice(0, 100)}"`);

  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (typeof parsed.ok !== 'boolean') {
    throw new Error(`Missing "ok" boolean: ${JSON.stringify(parsed)}`);
  }

  return parsed.ok;
}

// ── Route handler ─────────────────────────────────────────────────────────────
export async function POST(request) {
  const t0 = Date.now();

  let comment;
  try {
    const body = await request.json();
    comment = (body?.comment ?? '').trim();
  } catch {
    return NextResponse.json({ safeContent: false }, { status: 400 });
  }

  // Pre-flight — reject locally, zero API cost
  if (!comment || comment.length > 2_000) {
    return NextResponse.json({ safeContent: false }, { status: 400 });
  }

  console.log(`[moderate-comment] ▶ START — ${comment.length} chars`);

  try {
    const response = await withTimeout(
      client.messages.create({
        model:       MODEL,
        max_tokens:  5,
        temperature: 0,
        system: [
          {
            type:          'text',
            text:          SYSTEM_PROMPT,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [
          {
            role:    'user',
            content: `"${comment.replace(/"/g, '\\"')}"`,
          },
        ],
      }),
      12_000,
    );

    const usage = response.usage;
    if (usage) {
      console.log(
        `[moderate-comment] tokens — ` +
        `in: ${usage.input_tokens}, out: ${usage.output_tokens}, ` +
        `cache_write: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw         = response.content?.[0]?.text ?? '';
    const safeContent = parseResult(raw);

    console.log(`[moderate-comment] ✓ ${Date.now() - t0}ms — safeContent=${safeContent}`);
    return NextResponse.json({ safeContent });

  } catch (err) {
    console.error(`[moderate-comment] ✗ FAILED ${Date.now() - t0}ms — ${err.message}`);
    // Fail closed — block the comment on any error
    return NextResponse.json({ safeContent: false }, { status: 500 });
  }
}