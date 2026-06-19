/**
 * content_validation_model.js
 * app/utils/content_validation_model.js
 *
 * Shared configuration for trend validation.
 * Exports the Cloudinary instance (secondary account) and Anthropic client
 * used by storytrend_validation_handler.js.
 *
 * Anthropic replaces the previous Gemini setup — all prompts now use
 * claude-haiku-4-5-20251001 for cost efficiency and consistency with the
 * rest of the moderation pipeline.
 */
import { v2 as cloudinary } from 'cloudinary';
import Anthropic from '@anthropic-ai/sdk';

// ── Cloudinary configuration (secondary account) ──────────────────────────────
const cloudinaryValidation = Object.create(cloudinary);
cloudinaryValidation.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_THREE,
  api_key:    process.env.CLOUDINARY_API_KEY_THREE,
  api_secret: process.env.CLOUDINARY_API_SECRET_THREE,
  secure:     true,
});

// ── Anthropic configuration ───────────────────────────────────────────────────
const anthropicValidation = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

export { cloudinaryValidation, anthropicValidation, MODEL };