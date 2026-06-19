/**
 * content_validation_model.js
 * app/utils/content_validation_model.js
 *
 * Server-side only — never import this in a Client Component.
 *
 * Shared Anthropic client and model constant used by:
 *   - storytrend_validation_handler.js
 *   - task_validation_helpers.js
 *
 * ── CLOUDINARY REMOVED ────────────────────────────────────────────────────────
 * Cloudinary instances and account declarations have been consolidated into
 * app/lib/cloudinary.js, which manages all 3 accounts via a captioning load
 * balancer. Import uploadForValidation() and getVideoKeyframeUrls() from there.
 *
 * ── ANTHROPIC ─────────────────────────────────────────────────────────────────
 * A single Anthropic client is shared across all validation handlers.
 * All calls use claude-haiku-4-5-20251001 with prompt caching for cost efficiency.
 */

import Anthropic from '@anthropic-ai/sdk';

const anthropicValidation = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

export { anthropicValidation, MODEL };