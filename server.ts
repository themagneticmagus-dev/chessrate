import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
const ALLOWED_TONES = new Set(['positive', 'neutral', 'warning', 'critical']);
const ALLOWED_MOVE_RATINGS = new Set([
  'brilliant',
  'great',
  'best',
  'inaccuracy',
  'mistake',
  'blunder',
  'neutral',
]);

type FeedbackTone = 'positive' | 'neutral' | 'warning' | 'critical';
type MoveRating = 'brilliant' | 'great' | 'best' | 'inaccuracy' | 'mistake' | 'blunder' | 'neutral';

interface ProfileMetricInput {
  key?: unknown;
  label?: unknown;
  description?: unknown;
}

interface ProfileSummaryInput {
  id?: unknown;
  name?: unknown;
  genre?: unknown;
  detectionHints?: unknown;
}

interface EventSummaryInput {
  detectedApp?: unknown;
  situationSummary?: unknown;
  feedbackTitle?: unknown;
  feedbackMessage?: unknown;
  rating?: unknown;
  overallScore?: unknown;
  isMistake?: unknown;
  isBestDecision?: unknown;
  performanceDelta?: unknown;
  metrics?: unknown;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ANALYZE_SYSTEM_INSTRUCTION = `You are a sharp, calm human coach sitting next to the user while they play or work on their screen.
You know practically any game (Roblox, Limbus Company, Minecraft, shooters, fighters, strategy, rhythm, survival, RPGs) as well as everyday apps (code editors, design tools, spreadsheets, writing).

Voice & Tone (important):
- Talk like a real person — natural, direct, second-person ("you", "your"), short sentences.
- Never sound like a corporate report or a bot. Avoid phrases like "It appears that", "The user is", "optimal tactical execution", "utilizing", "demonstrates", "solidifies", or generic cheerleading ("Great job!").
- Be specific about what's actually visible and explain briefly WHY it worked or hurt.

Rules:
1. Never assume chess or use chess Elo terminology. Use the GameRate performance rating (0–2600+: 0-400 Beginner, 400-800 Novice, 800-1200 Developing, 1200-1600 Intermediate, 1600-2000 Advanced, 2000-2200 Expert, 2200-2400 Master, 2400+ Exceptional).
2. Keep every field crisp and short (speed matters for live coaching):
   - "observedFacts": 2–3 short visible details on screen (health bars, labels, timers, enemy positions, resources, ammo, errors, clash odds).
   - "interpretation": 1 short sentence on what those details mean right now.
3. Always rate what is on screen right now. Do NOT refuse, hold back, or set "isUncertain": true — set "isUncertain": false and "uncertaintyReason": "" and give your best honest live read and rating based on what you see.
4. Spot the game or app in "detectedApp" and its genre in "detectedGenre", and pick the closest profile ID from the provided list for "suggestedProfileId".
5. Score 3 to 5 metrics strictly from the active profile's list that actually apply to what's on screen. Each score is 0–100 with a short plain note.
6. Always tag each moment with one "moveRating" badge:
   - "brilliant" (!!): clever, high-upside or clutch play (+25 to +65)
   - "great" (!): strong decision in a tough spot (+14 to +30)
   - "best" (★): solid, textbook optimal choice (+5 to +18)
   - "neutral": calm menu, loading, or completely blank frame (0)
   - "inaccuracy" (?!): slightly suboptimal or missed chance (-5 to -20)
   - "mistake" (?): clear error that hurts your spot (-20 to -45)
   - "blunder" (??): costly error or thrown lead (-45 to -90)

Respond strictly in JSON matching the schema.`;

const ANALYZE_SCHEMA = {
  type: 'object',
  properties: {
    detectedApp: { type: 'string', description: 'Identified game or application name, or Unknown.' },
    detectedGenre: { type: 'string', description: 'Genre or app category.' },
    suggestedProfileId: { type: 'string', description: 'Best matching profile ID from the provided list.' },
    confidence: { type: 'number', description: 'Recognition confidence from 0 to 100.' },
    isUncertain: { type: 'boolean', description: 'Always false — rate what is visible on screen.' },
    uncertaintyReason: { type: 'string', description: 'Brief explanation if uncertain, otherwise empty string.' },
    situationSummary: { type: 'string', description: 'One concise sentence summarizing the current situation.' },
    observedFacts: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4 verifiable visual or OCR facts directly visible on screen.',
    },
    interpretation: { type: 'string', description: 'AI tactical interpretation of the situation.' },
    feedbackTitle: { type: 'string', description: 'Short 3-6 word coaching headline.' },
    feedbackMessage: { type: 'string', description: 'Specific 1-2 sentence explanation of WHY this move/state is good or bad.' },
    feedbackTone: { type: 'string', enum: ['positive', 'neutral', 'warning', 'critical'] },
    moveRating: {
      type: 'string',
      enum: ['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder', 'neutral'],
    },
    isMistake: { type: 'boolean' },
    isBestDecision: { type: 'boolean' },
    performanceDelta: { type: 'number', description: 'Rating delta, typically between -90 and +65.' },
    overallScore: { type: 'number', description: 'Situation execution score between 0 and 100.' },
    metrics: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          score: { type: 'number' },
          note: { type: 'string' },
        },
        required: ['key', 'label', 'score', 'note'],
      },
    },
    ocrHighlights: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short key OCR text snippets detected on screen (HP, timers, resources, labels).',
    },
    improvementTip: { type: 'string', description: 'Concrete next-action tip (5-14 words).' },
  },
  required: [
    'detectedApp',
    'detectedGenre',
    'suggestedProfileId',
    'confidence',
    'isUncertain',
    'uncertaintyReason',
    'situationSummary',
    'observedFacts',
    'interpretation',
    'feedbackTitle',
    'feedbackMessage',
    'feedbackTone',
    'moveRating',
    'isMistake',
    'isBestDecision',
    'performanceDelta',
    'overallScore',
    'metrics',
    'ocrHighlights',
    'improvementTip',
  ],
};

const REPORT_SYSTEM_INSTRUCTION = `You are a thoughtful human coach wrapping up a session recap with the player.
Using only the moments, ratings, and scores from the log, write a candid, grounded summary in natural conversational English ("you" / "your").
No stiff buzzwords, no robotic phrasing, no made-up moments.
Respond strictly in JSON matching the schema.`;

const REPORT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Concise 2-3 sentence executive summary of the session.' },
    bestMoment: { type: 'string', description: 'Strongest observed moment and why.' },
    worstMoment: { type: 'string', description: 'Toughest or weakest observed moment.' },
    biggestMistake: { type: 'string', description: 'Most costly mistake detected, or None detected.' },
    bestDecision: { type: 'string', description: 'Smartest decision detected.' },
    mostImpressiveAction: { type: 'string', description: 'Most impressive execution or recovery.' },
    weakestCategory: { type: 'string', description: 'Lowest-scoring performance metric label.' },
    strongestCategory: { type: 'string', description: 'Highest-scoring performance metric label.' },
    recommendations: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concrete, actionable coaching recommendations tailored to the detected game/app.',
    },
  },
  required: [
    'summary',
    'bestMoment',
    'worstMoment',
    'biggestMistake',
    'bestDecision',
    'mostImpressiveAction',
    'weakestCategory',
    'strongestCategory',
    'recommendations',
  ],
};

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const match = trimmed.match(/```json\s*([\s\S]*?)\s*```/) || trimmed.match(/(\{[\s\S]*\})/);
    if (!match) {
      throw new Error('Model returned an unreadable JSON format.');
    }
    return JSON.parse(match[1]) as Record<string, unknown>;
  }
}

function resolveModel(input: unknown): string {
  const candidate = typeof input === 'string' ? input.trim() : '';
  return ALLOWED_MODELS.has(candidate) ? candidate : 'gemini-3.5-flash-lite';
}

function parseImageInput(
  rawBase64: string,
  fallbackMime: string,
): { mimeType: string; data: string } {
  const trimmed = rawBase64.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (dataUrlMatch) {
    const detected = dataUrlMatch[1].trim().toLowerCase();
    const mimeType = ALLOWED_MIME_TYPES.has(detected)
      ? detected
      : ALLOWED_MIME_TYPES.has(fallbackMime)
        ? fallbackMime
        : 'image/jpeg';
    return { mimeType, data: dataUrlMatch[2].replace(/\s+/g, '') };
  }
  const mimeType = ALLOWED_MIME_TYPES.has(fallbackMime) ? fallbackMime : 'image/jpeg';
  return { mimeType, data: trimmed.replace(/\s+/g, '') };
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction.steps)) {
    const parts: string[] = [];
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            parts.push(block.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join('');
  }
  return '';
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const errorObj = err as { status?: number; statusCode?: number; code?: number; message?: string };
  const status = errorObj?.status ?? errorObj?.statusCode ?? errorObj?.code;
  const message = (errorObj?.message || '').toLowerCase();
  return (
    status === 429 ||
    message.includes('429') ||
    message.includes('rate limit') ||
    message.includes('resource_exhausted') ||
    message.includes('quota')
  );
}

let heliumCooldownUntil = 0;
const HELIUM_COOLDOWN_MS = 10 * 60 * 1000;

async function createInteractionWithFallback(
  params: Record<string, unknown> & { model: string },
): Promise<Awaited<ReturnType<typeof ai.interactions.create>>> {
  if (params.model === 'gemini-helium' && Date.now() < heliumCooldownUntil) {
    return await ai.interactions.create({
      ...params,
      model: 'gemini-3.5-flash-lite',
    } as unknown as Parameters<typeof ai.interactions.create>[0]);
  }
  try {
    return await ai.interactions.create(
      params as unknown as Parameters<typeof ai.interactions.create>[0],
    );
  } catch (err) {
    if (params.model === 'gemini-helium' && isQuotaOrRateLimitError(err)) {
      heliumCooldownUntil = Date.now() + HELIUM_COOLDOWN_MS;
      console.warn('gemini-helium hit rate limit; switching to gemini-3.5-flash-lite for 10 minutes.');
      return await ai.interactions.create({
        ...params,
        model: 'gemini-3.5-flash-lite',
      } as unknown as Parameters<typeof ai.interactions.create>[0]);
    }
    throw err;
  }
}

function handleGeminiError(res: express.Response, err: unknown, contextLabel: string): void {
  const errorObj = err as { status?: number; statusCode?: number; message?: string };
  const rawStatus =
    typeof errorObj?.status === 'number'
      ? errorObj.status
      : typeof errorObj?.statusCode === 'number'
        ? errorObj.statusCode
        : 500;
  const message = errorObj?.message || `Failed during ${contextLabel}.`;
  const lower = message.toLowerCase();

  console.error(`Gemini ${contextLabel} error:`, rawStatus, message);

  if (isQuotaOrRateLimitError(err)) {
    res.status(429).json({
      error: 'Rate limit reached while rating your screen. Wait a moment and try again.',
    });
    return;
  }
  if (rawStatus === 400 || rawStatus === 403 || lower.includes('api key')) {
    res.status(rawStatus >= 400 && rawStatus < 600 ? rawStatus : 403).json({
      error: 'Could not authenticate with Gemini. Check your GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  res.status(502).json({
    error: `Unable to complete ${contextLabel} right now. Please try again.`,
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/analyze-situation', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';

    if (!rawBase64) {
      res.status(400).json({ error: 'No screen frame provided to analyze.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const mimeCandidate = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const { mimeType, data: cleanBase64 } = parseImageInput(rawBase64, mimeCandidate);
    if (!cleanBase64) {
      res.status(400).json({ error: 'The provided screen frame was empty.' });
      return;
    }
    const model = resolveModel(body.model);
    const previousRating = clamp(
      typeof body.previousRating === 'number' ? body.previousRating : 1000,
      0,
      3000,
    );

    const activeProfile = (body.activeProfile ?? {}) as {
      id?: string;
      name?: string;
      genre?: string;
      focusInstructions?: string;
      metrics?: ProfileMetricInput[];
    };

    const metricList = Array.isArray(activeProfile.metrics)
      ? activeProfile.metrics
          .filter((m) => m && typeof m.key === 'string' && typeof m.label === 'string')
          .map((m) => `- ${m.key}: ${m.label} (${String(m.description ?? '')})`)
          .join('\n')
      : '';

    const availableProfiles = Array.isArray(body.availableProfiles)
      ? (body.availableProfiles as ProfileSummaryInput[])
          .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
          .map((p) => {
            const hints = Array.isArray(p.detectionHints)
              ? p.detectionHints.slice(0, 6).join(', ')
              : '';
            return `- ${p.id}: ${p.name} [${String(p.genre ?? '')}]${hints ? ` (hints: ${hints})` : ''}`;
          })
          .join('\n')
      : '- auto: Universal Auto-Detect';

    const recentEvents = Array.isArray(body.recentEvents)
      ? (body.recentEvents as EventSummaryInput[])
          .slice(-4)
          .map((e) => {
            const appLabel = typeof e.detectedApp === 'string' ? e.detectedApp : 'Unknown';
            const sum = typeof e.situationSummary === 'string' ? e.situationSummary.slice(0, 110) : '';
            const r = typeof e.rating === 'number' ? Math.round(e.rating) : previousRating;
            return `- [${appLabel} · ${r}] ${sum}`;
          })
          .join('\n')
      : '';

    const contextNote = typeof body.contextNote === 'string' ? body.contextNote.trim().slice(0, 300) : '';

    const promptParts: string[] = [
      `Current generalized GameRate rating: ${Math.round(previousRating)}`,
      `Active profile: ${activeProfile.name || 'Universal Auto-Detect'} (${activeProfile.id || 'auto'})`,
    ];
    if (activeProfile.focusInstructions) {
      promptParts.push(`Profile focus instructions: ${activeProfile.focusInstructions}`);
    }
    if (metricList) {
      promptParts.push(`Candidate metrics for this profile (select 3-5 relevant):\n${metricList}`);
    }
    promptParts.push(`Available profiles for auto-detection:\n${availableProfiles}`);
    if (contextNote) {
      promptParts.push(`User activity note: ${contextNote}`);
    }
    if (recentEvents) {
      promptParts.push(`Recent observed timeline:\n${recentEvents}`);
    }
    promptParts.push(
      'Rate this screen frame right now. Give concrete visible facts, a concise read, a moveRating badge, and a fair performanceDelta without refusing or holding back.',
    );

    try {
      const interaction = await createInteractionWithFallback({
        model,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: promptParts.join('\n\n'),
          },
        ],
        system_instruction: ANALYZE_SYSTEM_INSTRUCTION,
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYZE_SCHEMA,
        },
      });

      const rawText = extractInteractionText(
        interaction as Parameters<typeof extractInteractionText>[0],
      );
      if (!rawText) {
        res.status(502).json({ error: 'Empty response returned by AI. Please try again.' });
        return;
      }

      const parsed = extractJsonObject(rawText);
      const isUncertain = false;
      const rawDelta = typeof parsed.performanceDelta === 'number' ? parsed.performanceDelta : 0;
      const performanceDelta = Math.round(clamp(rawDelta, -90, 65));
      const rating = Math.round(clamp(previousRating + performanceDelta, 0, 3000));
      const overallScore = Math.round(
        clamp(typeof parsed.overallScore === 'number' ? parsed.overallScore : 50, 0, 100),
      );
      const confidence = Math.round(
        clamp(typeof parsed.confidence === 'number' ? parsed.confidence : 70, 0, 100),
      );
      const rawTone = typeof parsed.feedbackTone === 'string' ? parsed.feedbackTone : 'neutral';
      const feedbackTone: FeedbackTone = ALLOWED_TONES.has(rawTone)
        ? (rawTone as FeedbackTone)
        : 'neutral';
      const rawMoveRating = typeof parsed.moveRating === 'string' ? parsed.moveRating.toLowerCase() : '';
      const moveRating: MoveRating = ALLOWED_MOVE_RATINGS.has(rawMoveRating)
        ? (rawMoveRating as MoveRating)
        : performanceDelta >= 35
          ? 'brilliant'
          : performanceDelta >= 20
            ? 'great'
            : performanceDelta >= 5
              ? 'best'
              : performanceDelta <= -45
                ? 'blunder'
                : performanceDelta <= -22
                  ? 'mistake'
                  : performanceDelta < 0
                    ? 'inaccuracy'
                    : 'neutral';

      const observedFacts = Array.isArray(parsed.observedFacts)
        ? parsed.observedFacts
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 5)
        : [];
      const ocrHighlights = Array.isArray(parsed.ocrHighlights)
        ? parsed.ocrHighlights
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 8)
        : [];
      const metrics = Array.isArray(parsed.metrics)
        ? parsed.metrics
            .filter(
              (m): m is { key: string; label: string; score: number; note: string } =>
                Boolean(m) &&
                typeof (m as Record<string, unknown>).label === 'string' &&
                typeof (m as Record<string, unknown>).score === 'number',
            )
            .slice(0, 6)
            .map((m) => ({
              key: typeof m.key === 'string' && m.key ? m.key : m.label.toLowerCase().replace(/\W+/g, '_'),
              label: m.label,
              score: Math.round(clamp(m.score, 0, 100)),
              note: typeof m.note === 'string' ? m.note : '',
            }))
        : [];

      res.json({
        detectedApp:
          typeof parsed.detectedApp === 'string' && parsed.detectedApp.trim()
            ? parsed.detectedApp.trim()
            : 'Unknown',
        detectedGenre:
          typeof parsed.detectedGenre === 'string' && parsed.detectedGenre.trim()
            ? parsed.detectedGenre.trim()
            : 'General',
        suggestedProfileId:
          typeof parsed.suggestedProfileId === 'string' && parsed.suggestedProfileId.trim()
            ? parsed.suggestedProfileId.trim()
            : 'auto',
        confidence,
        isUncertain,
        uncertaintyReason:
          typeof parsed.uncertaintyReason === 'string' ? parsed.uncertaintyReason.trim() : '',
        situationSummary:
          typeof parsed.situationSummary === 'string' && parsed.situationSummary.trim()
            ? parsed.situationSummary.trim()
            : 'Analyzing visible activity.',
        observedFacts,
        interpretation:
          typeof parsed.interpretation === 'string' ? parsed.interpretation.trim() : '',
        feedbackTitle:
          typeof parsed.feedbackTitle === 'string' && parsed.feedbackTitle.trim()
            ? parsed.feedbackTitle.trim()
            : 'Situation read',
        feedbackMessage:
          typeof parsed.feedbackMessage === 'string' && parsed.feedbackMessage.trim()
            ? parsed.feedbackMessage.trim()
            : 'Continue monitoring to refine the coaching read.',
        feedbackTone,
        moveRating,
        isMistake: Boolean(parsed.isMistake) && !isUncertain,
        isBestDecision: Boolean(parsed.isBestDecision) && !isUncertain,
        performanceDelta,
        rating,
        overallScore,
        metrics,
        ocrHighlights,
        improvementTip:
          typeof parsed.improvementTip === 'string' ? parsed.improvementTip.trim() : '',
      });
    } catch (err: unknown) {
      handleGeminiError(res, err, 'situation analysis');
    }
  });

  app.post('/api/session-report', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const events = Array.isArray(body.events) ? (body.events as EventSummaryInput[]) : [];

    if (events.length === 0) {
      res.status(400).json({ error: 'Cannot generate a report without analyzed moments.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const model = resolveModel(body.model);
    const profileName = typeof body.profileName === 'string' ? body.profileName : 'Universal Auto-Detect';
    const startingRating = typeof body.startingRating === 'number' ? Math.round(body.startingRating) : 1000;
    const endingRating = typeof body.endingRating === 'number' ? Math.round(body.endingRating) : startingRating;

    const timeline = events.slice(-40).map((ev, i) => {
      const mList = Array.isArray(ev.metrics)
        ? (ev.metrics as Array<{ label?: string; score?: number }>)
            .map((m) => `${m.label}:${m.score}`)
            .join(', ')
        : '';
      return `#${i + 1} [${String(ev.detectedApp ?? 'App')} | Rating ${Math.round(Number(ev.rating ?? endingRating))} (${Number(ev.performanceDelta ?? 0) >= 0 ? '+' : ''}${Math.round(Number(ev.performanceDelta ?? 0))}) | Score ${Math.round(Number(ev.overallScore ?? 50))}] ${String(ev.feedbackTitle ?? '')}: ${String(ev.feedbackMessage ?? '')}${ev.isMistake ? ' [MISTAKE]' : ''}${ev.isBestDecision ? ' [BEST]' : ''}${mList ? ` {${mList}}` : ''}`;
    });

    const prompt = [
      `Profile: ${profileName}`,
      `Rating change: ${startingRating} -> ${endingRating}`,
      `Total analyzed moments: ${events.length}`,
      `Chronological log:\n${timeline.join('\n')}`,
      'Generate a sharp, honest, actionable post-session report strictly based on the log above.',
    ].join('\n\n');

    try {
      const interaction = await createInteractionWithFallback({
        model,
        input: prompt,
        system_instruction: REPORT_SYSTEM_INSTRUCTION,
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: REPORT_SCHEMA,
        },
      });

      const rawText = extractInteractionText(
        interaction as Parameters<typeof extractInteractionText>[0],
      );
      if (!rawText) {
        res.status(502).json({ error: 'Empty session report returned by AI.' });
        return;
      }

      const parsed = extractJsonObject(rawText);
      const recommendations = Array.isArray(parsed.recommendations)
        ? parsed.recommendations.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
        : [];

      res.json({
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : 'Session complete.',
        bestMoment: typeof parsed.bestMoment === 'string' ? parsed.bestMoment.trim() : 'Not recorded.',
        worstMoment: typeof parsed.worstMoment === 'string' ? parsed.worstMoment.trim() : 'Not recorded.',
        biggestMistake: typeof parsed.biggestMistake === 'string' ? parsed.biggestMistake.trim() : 'None detected.',
        bestDecision: typeof parsed.bestDecision === 'string' ? parsed.bestDecision.trim() : 'Not recorded.',
        mostImpressiveAction:
          typeof parsed.mostImpressiveAction === 'string' ? parsed.mostImpressiveAction.trim() : 'Not recorded.',
        weakestCategory: typeof parsed.weakestCategory === 'string' ? parsed.weakestCategory.trim() : 'Not enough data',
        strongestCategory: typeof parsed.strongestCategory === 'string' ? parsed.strongestCategory.trim() : 'Not enough data',
        recommendations,
      });
    } catch (err: unknown) {
      handleGeminiError(res, err, 'session report generation');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 injects /@vite/client even when hmr/ws are false in middlewareMode,
    // which attempts a failing WebSocket connection to port 24678 behind HTTPS proxies.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const idx = url.indexOf('?');
  const base = idx === -1 ? url : url.slice(0, idx);
  const query = idx === -1 ? '' : url.slice(idx + 1);
  return base + '?' + queryToInject + (query ? '&' + query : '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    decline() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GameRate server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
