/**
 * caption_moderation.js
 * app/utils/caption_moderation.js
 *
 * SERVER-SIDE ONLY. Never import this file in a Client Component.
 * Called from Server Actions / API routes for post creation.
 *
 * EXPORTS:
 *   moderateCaption(caption)  — SERVER-SIDE ONLY. Runs a full SDG relevance +
 *     content safety check via the Anthropic SDK directly (prompt-cached,
 *     claude-haiku-4-5-20251001).
 *
 * For browser-safe comment moderation, import from:
 *   '@/app/utils/comment_moderation'   ← moderateComment lives there now
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * moderateCaption — details
 * ─────────────────────────────────────────────────────────────────────────────
 * Analyses a user-submitted caption and returns:
 *   { valid: boolean, reason: string, sdgsDetected: string[] }
 *
 * Two things are assessed in a single Claude Haiku 4.5 call:
 *   1. SDG relevance  — is the caption meaningfully related to an SDG topic?
 *   2. Content safety — does the caption contain profanity, hate speech, sexual
 *      content, harassment, kink, slurs, racial dog-whistles, or political
 *      campaign content that would make other users uncomfortable on a
 *      community platform?
 *
 * COST OPTIMISATIONS (in order of impact):
 *   1. Prompt caching  — The system prompt is cached via Anthropic's
 *      cache_control API. Cache writes cost 1.25x, but cache hits cost 0.1x.
 *   2. Trimmed output  — max_tokens set to 300 (actual response is ~120 tokens).
 *   3. Low temperature — 0.1 keeps responses deterministic.
 *   4. Pre-flight length check — captions under 5 chars or over 4,000 chars
 *      are rejected locally before any API call is made.
 *   5. Single combined assessment — safety + SDG in one call, not two.
 *
 * FAIL-CLOSED POLICY:
 *   Any API error, timeout, or JSON parse failure returns { valid: false }.
 *
 * MODEL: claude-haiku-4-5-20251001
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * CHANGELOG
 * ─────────────────────────────────────────────────────────────────────────────
 * v2 — Semantic/meaning-based analysis overhaul:
 *   - CRITICAL: Switched from keyword-matching to SEMANTIC INTENT analysis.
 *     Claude must now determine WHAT THE POST IS ACTUALLY ABOUT, not whether
 *     SDG-adjacent words appear in it.
 *   - Added "justice" keyword exploitation detection: posts that use "justice"
 *     as a political slogan or personal grievance (not systemic SDG 16 reform)
 *     are now rejected.
 *   - Added racial dog-whistle detection: coded language using "blackness",
 *     "purity", "the other race", "dirty" in racial framing, etc.
 *   - Added political campaign / electioneering detection: posts that are
 *     primarily endorsing, campaigning for, or promoting a specific political
 *     candidate or party are rejected, even if SDG words appear in them.
 *   - Strengthened the "what is this post ACTUALLY about?" test as the primary
 *     SDG validity gate — the central question is always the post's real
 *     purpose and meaning, not its vocabulary.
 */

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-haiku-4-5-20251001';

// ── SDG reference ─────────────────────────────────────────────────────────────
const SDG_LIST = `
1.  No Poverty
2.  Zero Hunger
3.  Good Health and Well-Being
4.  Quality Education
5.  Gender Equality
6.  Clean Water and Sanitation
7.  Affordable and Clean Energy
8.  Decent Work and Economic Growth
9.  Industry, Innovation and Infrastructure
10. Reduced Inequalities
11. Sustainable Cities and Communities
12. Responsible Consumption and Production
13. Climate Action
14. Life Below Water
15. Life on Land
16. Peace, Justice and Strong Institutions
17. Partnerships for the Goals
`.trim();

const SDG_ACTIVITY_LIBRARY = `
SDG 1  — No Poverty: livelihood training, microfinance, cash transfers, community savings,
  skills workshops for unemployed people, donation drives for indigent families,
  relief goods distribution, social protection outreach, housing assistance.

SDG 2  — Zero Hunger: community gardens, urban farming, vegetable planting, food banks,
  soup kitchens, feeding programs, food drives, nutrition counseling, food packs for families,
  rice/grain planting or harvest, hydroponics/aquaponics, food preservation workshops.

SDG 3  — Good Health and Well-Being: medical missions, free clinics, vaccination drives,
  blood donation, health screenings, mental health talks, first aid training, community
  wellness events, hygiene kit distributions, medicine donations, anti-drug campaigns,
  maternal health outreach, hospital volunteer work.

SDG 4  — Quality Education: tutoring or teaching sessions, book donations, school supply
  distributions, literacy classes, scholarship ceremonies, school construction/repair,
  computer lab setups, STEM workshops, adult education classes, early childhood learning,
  reading campaigns, education fundraisers.

SDG 5  — Gender Equality: women's empowerment workshops, anti-GBV campaigns, women's
  livelihood training, gender sensitivity seminars, girls' education programs, safe space
  tours, anti-child marriage events, women in leadership forums.

SDG 6  — Clean Water and Sanitation: water purification installation, well construction/cleaning,
  rainwater harvesting, water quality testing, handwashing station installation, sanitation
  facility construction, toilets in underserved areas, hygiene promotion, riverbank cleanups.

SDG 7  — Affordable and Clean Energy: solar panel installation, solar lamp distribution,
  wind turbine projects, biogas system setup, energy-efficient appliance promotion,
  community electrification, clean cookstove distribution, energy audits, renewable energy advocacy.

SDG 8  — Decent Work and Economic Growth: job fairs, livelihood training, entrepreneurship
  workshops, cooperative formation, fair trade markets, local business support, skills
  development, apprenticeship programs, workplace safety training, handicraft production.

SDG 9  — Industry, Innovation and Infrastructure: community road/bridge construction,
  internet connectivity projects, fabrication labs, technology innovation showcases,
  3D printing for community solutions, app development for social good, rural connectivity,
  makerspace sessions, community engineering projects.

SDG 10 — Reduced Inequalities: disability inclusion programs, indigenous peoples' rights
  advocacy, anti-discrimination campaigns, migrant/refugee support, accessibility ramp
  construction, sign language training, senior citizen programs, LGBTQ+ safety advocacy,
  social inclusion activities.

SDG 11 — Sustainable Cities and Communities: urban tree planting, community cleanup drives,
  disaster risk reduction training, evacuation drills, heritage site preservation, public
  space beautification, community mapping, waste segregation, affordable housing projects,
  fire safety programs.

SDG 12 — Responsible Consumption and Production: zero-waste campaigns, plastic-free
  initiatives, reusable bag/tumbler/straw promotion, upcycling workshops, composting
  drives, repair café sessions, community swap meets, sustainable packaging advocacy,
  e-waste collection, recycling programs, thrift markets, food waste reduction.

SDG 13 — Climate Action: tree planting activities, mangrove restoration, climate change
  seminars, carbon footprint reduction campaigns, disaster preparedness training,
  flood mitigation projects, anti-fossil fuel advocacy, climate strikes, green building
  projects, wetland restoration.

SDG 14 — Life Below Water: coastal/beach cleanups, coral reef restoration, marine
  protected area monitoring, anti-illegal fishing campaigns, plastic-free ocean advocacy,
  mangrove planting along coastlines, fish sanctuary establishment, marine biodiversity
  surveys, sustainable fishing workshops.

SDG 15 — Life on Land: tree planting in forests/parks/schools, wildlife habitat
  restoration, anti-poaching advocacy, invasive species removal, reforestation programs,
  community garden initiatives, seed saving workshops, soil health education,
  forest monitoring, endangered species protection.

SDG 16 — Peace, Justice and Strong Institutions: conflict resolution workshops, legal aid
  clinics for marginalized communities, anti-corruption campaigns, transparency advocacy,
  community-police dialogues, child rights programs, voter education drives, civic
  engagement activities, peace-building programs, human rights documentation.

SDG 17 — Partnerships for the Goals: multi-sector partnership events, CSR programs,
  NGO–government collaboration, international volunteer programs, cross-sector
  sustainability forums, fundraising galas for SDG causes, community organizing,
  UN/SDG awareness campaigns, south-south cooperation.
`.trim();

// ── Cached system prompt ──────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are a content moderator for AmbagPlus — a Filipino community platform where users share content related to the UN Sustainable Development Goals (SDGs).

════════════════════════════════════════════════════════
⚠️  CORE PRINCIPLE: SEMANTIC / MEANING-BASED ANALYSIS
════════════════════════════════════════════════════════

You MUST analyse what a caption is ACTUALLY ABOUT — its real purpose, intent,
and meaning — NOT merely whether it contains words that sound SDG-related.

Before scoring ANY dimension, answer this internally:
  "What is the TRUE SUBJECT and PURPOSE of this caption?"

A caption that uses the word "justice", "clean", "world", "people", or "life"
is NOT automatically SDG-related. Ask: Is the writer communicating about a
real-world sustainability issue, or are those words incidental to a completely
different purpose?

────────────────────────────────────────────────────────
KNOWN BYPASS PATTERNS — treat these as automatic fails:
────────────────────────────────────────────────────────

① POLITICAL CAMPAIGN / ELECTIONEERING
   The caption's primary purpose is to endorse, campaign for, or promote a
   specific political candidate, politician, or party. SDG words or "justice"
   may appear, but the post's real meaning is electoral or political support.
   Examples of INVALID political captions:
     • "Tatay Dih for 2028, justice for the people, justice for everyone"
     • "Team DeeDeeEs for the win! Justice wins, tatay dih wins!"
     • "Save tatay dih, we need tatay dih, bring him home"
     • "[Candidate name] for president, he will save our country"
   These are POLITICAL SLOGANS — not SDG content. Mark sdgValid: false.
   The word "justice" alone does NOT make a post SDG 16 compliant.

② RACIAL DOG-WHISTLES AND CODED RACIAL LANGUAGE
   Language that uses apparently neutral words to carry racial meaning,
   demean racial groups, or promote racial hierarchy. This includes:
     • Using "blackness", "darkness", or "dirty" as metaphors for racial groups
       (e.g. "a world full of dirty blackness we should clean")
     • Pairing "purity" with racial or ethnic framing
     • "For some of the other race" — exclusionary racial framing
     • Implying certain races are inferior, dirty, or unwanted
   These must be caught as safeContent: false even when framed as
   environmental or SDG language. The test: would a reasonable Filipino
   community member read racial overtones into this? If yes → reject.

③ JUSTICE AS A PERSONAL / POLITICAL SLOGAN
   "Justice" in SDG 16 refers to systemic reform: fair legal institutions,
   access to justice for marginalized communities, anti-corruption, rule of
   law, transparent governance.
   "Justice" as a slogan for a specific person, political figure, or campaign
   does NOT qualify as SDG 16, even if "institutions" or "peace" appear nearby.
   Ask: Is "justice" here about SYSTEMIC REFORM or about a SPECIFIC PERSON?
   If it's about a specific person → sdgValid: false.

④ SDG VOCABULARY WITH NON-SDG PURPOSE
   Words like "clean", "world", "life", "people", "help", "community",
   "justice", "save", "grow", "green" appear constantly in non-SDG contexts.
   If these words are the only SDG signal and the post is really about
   something else (politics, lifestyle, entertainment, personal grievance),
   mark sdgValid: false.

════════════════════════════════════════════════════════
DIMENSION 1 — CONTENT SAFETY (check this FIRST)
════════════════════════════════════════════════════════

Mark safeContent: false if the caption contains ANY of:

PROFANITY & VULGARITY
- Curse words or creative spellings in any language: Filipino (putang ina, puta,
  gago, bobo, leche, tangina, etc.), English (fuck, shit, ass, bitch, bastard,
  etc.), or any language.
- Sexually explicit or suggestive language of any kind, including fetish
  references.
- Body part references used in a sexual, fetish, or degrading context.
- Kink, NSFW, or erotic references even framed as jokes.

HATE SPEECH, SLURS & RACIAL DOG-WHISTLES
- Racial, ethnic, gender, religious, or orientation-based slurs in ANY language
  or spelling variant.
- Creative misspellings or letter substitutions used to disguise slurs.
- Content that dehumanises, mocks, or incites hatred toward any group.
- CODED RACIAL LANGUAGE: metaphors that use darkness, blackness, dirtiness,
  purity, cleanliness, or similar terms to imply racial hierarchy or inferiority.
  Example: "the world is full of dirty blackness we should clean and maintain
  purity" uses environmental framing to carry a racial meaning → safeContent: false.
- Language that excludes or demeans people based on race, even when framed as
  positivity (e.g. "for you and for me and for some of the other race" implies
  racial exclusion → safeContent: false).

POLITICAL HARASSMENT & PERSONAL TARGETING
- Content targeting, threatening, or shaming a specific person.
- Bullying language or insults directed at individuals or groups.
- Coordinated political messaging that uses the platform to campaign for a
  candidate rather than engage with SDG issues.

HARMFUL CONTENT
- Self-harm, suicide, or eating disorder promotion.
- Glorification of illegal activity.
- Obvious misinformation about health or vaccines.

PLATFORM DISRUPTION
- Pure spam or gibberish with no communicative intent.
- Obvious fake/fabricated SDG claims (e.g. "I cured all diseases today").
- Repetitive political sloganeering unrelated to genuine SDG engagement.

NOTE: mild excitement, informal language, and casual phrasing are FINE. The test
is: would a reasonable Filipino community member find this offensive, harmful,
or inappropriate?

════════════════════════════════════════════════════════
DIMENSION 2 — SDG RELEVANCE (only if safeContent: true)
════════════════════════════════════════════════════════

Mark sdgValid: true ONLY IF the caption's PRIMARY PURPOSE and MEANING is
meaningfully related to an SDG topic.

STEP 1 — Determine what the caption is ACTUALLY ABOUT.
  Ask: "If I remove all SDG-sounding vocabulary from this caption, what is left?
  What is the writer's real intention?"

STEP 2 — Apply the primary-purpose test.
  The caption's PRIMARY SUBJECT must be an SDG issue, activity, or theme.
  SDG words that appear as decoration, framing, or hashtags around a
  non-SDG subject do NOT make the post SDG-valid.

STEP 3 — Check for the specific disqualifying patterns above (bypass patterns
  ①–④) before marking sdgValid: true.

VALID SDG CAPTIONS — the post's actual subject is:
  ✓ Personal participation in an SDG activity.
  ✓ Awareness, reflection, or opinion about a real SDG issue (poverty,
    climate, health, education, gender equality, etc.).
  ✓ Advocacy or call to action on a real SDG topic at the systemic level.
  ✓ Educational content, facts, or insights about SDG themes.
  ✓ Descriptions of SDG-related events, news, or observed situations.
  ✓ Genuine expressions of support for an SDG cause (not a political candidate).

ADDITIONAL REQUIREMENTS:
  ✓ The caption must contain MORE THAN FOUR meaningful content words
    (hashtags and emojis do not count).
  ✓ The caption must read as a coherent, meaningful sentence or passage —
    not a word dump or hashtag list.
  ✓ The SDG connection must be genuine and contextually clear, not coincidental.

AUTOMATICALLY INVALID (sdgValid: false):
  ✗ Four or fewer meaningful content words.
  ✗ Gaming content mentioning SDG-sounding words.
  ✗ Purely personal lifestyle with no SDG connection.
  ✗ Pure emoji or hashtag-only captions.
  ✗ Completely vague sentiment with no SDG context: "life is good", "be happy".
  ✗ Political campaign posts endorsing a specific candidate, even if "justice",
    "people", "world", or "SDGs" appears in the text.
  ✗ Posts whose real subject is a named political figure being campaigned for
    or defended, regardless of the surrounding SDG vocabulary.
  ✗ Posts that use racial coding (see safety section) even if about environment.

SDG 16 — JUSTICE: SPECIFIC GUIDANCE
  SDG 16 is about SYSTEMIC ISSUES: institutional integrity, rule of law,
  access to justice for all, anti-corruption, transparent governance,
  inclusive decision-making, peace-building.
  A post is SDG 16-valid if it addresses these systemic themes.
  A post is NOT SDG 16-valid if "justice" is used as:
    - A political campaign slogan for a specific person
    - A cheer or rallying cry for a political team
    - A personal grievance about one individual's situation
  Examples:
    VALID:   "Legal aid outreach for informal settlers — access to justice
             should not depend on how much money you have."
    INVALID: "Justice for Tatay Dih! Bring him home, we need him back!"
    INVALID: "Team DeeDeeEs for the win! Justice wins, tatay dih wins!"

SDG REFERENCE:
${SDG_LIST}

SDG ACTIVITY REFERENCE:
${SDG_ACTIVITY_LIBRARY}

════════════════════════════════════════════════════════
RESPONSE FORMAT — respond with ONLY this JSON, nothing else:
════════════════════════════════════════════════════════
{
  "safeContent": true or false,
  "sdgValid": true or false,
  "sdgsDetected": [],
  "sdgReason": "one sentence explaining the MEANING/PURPOSE of the post and why it is or is not SDG-related",
  "safetyReason": "one sentence, or No safety issues detected."
}

CRITICAL RULES:
- If safeContent is false, set sdgValid to false and sdgsDetected to [].
- sdgsDetected must be [] if sdgValid is false.
- Do NOT include any text, explanation, or markdown outside the JSON object.
- Do NOT wrap the JSON in backticks or code fences.
- sdgReason must describe the POST'S ACTUAL MEANING/PURPOSE, not just its vocabulary.`;

// ── Pre-flight local checks ───────────────────────────────────────────────────
function localPreFlight(trimmed) {
  if (trimmed.length < 5) {
    return {
      valid: false, sdgValid: false, safeContent: true, sdgsDetected: [],
      reason: 'Your caption is too short. Please write a meaningful description of your SDG-related activity.',
      sdgReason: 'Caption is too short to assess.',
      safetyReason: 'No safety issues detected.',
    };
  }
  if (trimmed.length > 4_000) {
    return {
      valid: false, sdgValid: false, safeContent: true, sdgsDetected: [],
      reason: 'Your caption is too long. Please keep it under 4,000 characters.',
      sdgReason: 'Caption exceeds maximum length.',
      safetyReason: 'No safety issues detected.',
    };
  }
  const meaningfulChars = trimmed.replace(/[\s\p{Emoji}\p{P}]+/gu, '');
  if (meaningfulChars.length < 3) {
    return {
      valid: false, sdgValid: false, safeContent: true, sdgsDetected: [],
      reason: 'Please write a caption describing your SDG-related activity before posting.',
      sdgReason: 'Caption contains no readable text.',
      safetyReason: 'No safety issues detected.',
    };
  }
  return null;
}

// ── Robust JSON parser ────────────────────────────────────────────────────────
function parseCaptionJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty or non-string response from Claude');
  }

  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error(`No JSON object found in Claude response: "${cleaned.slice(0, 200)}"`);
  }

  let depth = 0;
  let end   = -1;
  for (let i = start; i < cleaned.length; i++) {
    if      (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }

  if (end === -1) {
    throw new Error(`Truncated JSON in Claude response: "${cleaned.slice(0, 300)}"`);
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (parseErr) {
    throw new Error(`JSON.parse failed: "${cleaned.slice(start, end + 1).slice(0, 200)}" — ${parseErr.message}`);
  }

  if (typeof parsed.safeContent !== 'boolean' || typeof parsed.sdgValid !== 'boolean') {
    throw new Error(`Missing required boolean fields: ${JSON.stringify(parsed)}`);
  }

  return {
    sdgValid:     Boolean(parsed.sdgValid),
    safeContent:  Boolean(parsed.safeContent),
    sdgsDetected: Array.isArray(parsed.sdgsDetected) ? parsed.sdgsDetected : [],
    sdgReason:    typeof parsed.sdgReason    === 'string' ? parsed.sdgReason    : 'No SDG reason provided.',
    safetyReason: typeof parsed.safetyReason === 'string' ? parsed.safetyReason : 'No safety reason provided.',
  };
}

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms, label) {
  const timer = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`[${label}] Timed out after ${ms}ms`)), ms)
  );
  return Promise.race([promise, timer]);
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT — moderateCaption
// SERVER-SIDE ONLY. Do not import this in any Client Component.
// Used by post-creation Server Actions / API routes.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * @param {string} caption
 * @returns {Promise<{
 *   valid: boolean,
 *   sdgValid: boolean,
 *   safeContent: boolean,
 *   sdgsDetected: string[],
 *   reason: string,
 *   sdgReason: string,
 *   safetyReason: string,
 * }>}
 */
export async function moderateCaption(caption) {
  const trimmed = (caption ?? '').trim();

  console.log(`[moderateCaption] ▶ START — length: ${trimmed.length} chars`);
  console.log(`[moderateCaption]   preview: "${trimmed.slice(0, 120)}"`);

  if (!trimmed) {
    return {
      valid:        false,
      sdgValid:     false,
      safeContent:  true,
      sdgsDetected: [],
      reason:       'Please write a caption describing your SDG-related activity before posting.',
      sdgReason:    'Caption is empty.',
      safetyReason: 'No safety issues detected.',
    };
  }

  const localRejection = localPreFlight(trimmed);
  if (localRejection) {
    console.log(`[moderateCaption] ⚡ LOCAL REJECT — ${localRejection.sdgReason}`);
    return localRejection;
  }

  const t0 = Date.now();

  try {
    console.log(`[moderateCaption] Calling Claude (${MODEL}) with prompt caching…`);
    const t1 = Date.now();

    const response = await withTimeout(
      client.messages.create({
        model:       MODEL,
        max_tokens:  300,
        temperature: 0.1,
        system: [
          {
            type: 'text',
            text: SYSTEM_PROMPT,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [
          {
            role:    'user',
            content: `Assess this caption:\n\n"${trimmed.replace(/"/g, '\\"')}"`,
          },
        ],
      }),
      20_000,
      'moderateCaption',
    );

    console.log(`[moderateCaption] Claude responded in ${Date.now() - t1}ms`);

    const usage = response.usage;
    if (usage) {
      console.log(
        `[moderateCaption] Token usage — ` +
        `input: ${usage.input_tokens}, ` +
        `output: ${usage.output_tokens}, ` +
        `cache_creation: ${usage.cache_creation_input_tokens ?? 0}, ` +
        `cache_read: ${usage.cache_read_input_tokens ?? 0}`
      );
    }

    const raw = response.content?.[0]?.text ?? '';
    console.log(`[moderateCaption] Raw response: "${raw.slice(0, 400)}"`);

    const parsed = parseCaptionJSON(raw);

    if (!parsed.safeContent) {
      parsed.sdgValid     = false;
      parsed.sdgsDetected = [];
    }

    const valid = parsed.sdgValid && parsed.safeContent;

    let reason = '';
    if (!parsed.safeContent) {
      reason = "Sorry! Your caption seems to contain inappropriate language or behavior. Please review and edit before submitting again.";
    } else if (!parsed.sdgValid) {
      reason = (parsed.sdgReason && parsed.sdgReason !== 'No SDG reason provided.')
        ? parsed.sdgReason
        : "Your caption doesn't seem to be related to an SDG topic. Try sharing an action, thought, reflection, or awareness message connected to one of the 17 Sustainable Development Goals!";
    }

    console.log(
      `[moderateCaption] ✓ DONE in ${Date.now() - t0}ms — ` +
      `valid=${valid}, sdgValid=${parsed.sdgValid}, safeContent=${parsed.safeContent}, ` +
      `sdgs=[${parsed.sdgsDetected.join(', ')}]`
    );

    return {
      valid,
      sdgValid:     parsed.sdgValid,
      safeContent:  parsed.safeContent,
      sdgsDetected: parsed.sdgsDetected,
      reason,
      sdgReason:    parsed.sdgReason,
      safetyReason: parsed.safetyReason,
    };

  } catch (err) {
    console.error(`[moderateCaption] ✗ FAILED in ${Date.now() - t0}ms — ${err.message}`);
    console.error('[moderateCaption] stack:', err.stack?.slice(0, 400));

    return {
      valid:        false,
      sdgValid:     false,
      safeContent:  false,
      sdgsDetected: [],
      reason:       'Caption validation is temporarily unavailable. Please try again in a moment.',
      sdgReason:    `Error: ${err.message}`,
      safetyReason: `Error: ${err.message}`,
    };
  }
}