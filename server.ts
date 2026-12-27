import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_RATINGS = new Set([
  'brilliant',
  'great',
  'best',
  'inaccuracy',
  'mistake',
  'blunder',
]);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

type ValidRating = 'brilliant' | 'great' | 'best' | 'inaccuracy' | 'mistake' | 'blunder';

interface EvalHistoryEntry {
  action?: unknown;
  rating?: unknown;
  evalScore?: unknown;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SYSTEM_INSTRUCTION = `You are Tempo, a sharp, entertaining live-stream AI Move Evaluator.
You are watching a live shared screen (could be a game, coding editor, spreadsheet, design canvas, browser tab, email draft, video call, slide deck, or anything else).
Inspect what the user is currently doing or just did on screen and assign EXACTLY ONE chess classification:

- "brilliant" (!!): A clever, non-obvious sacrifice, bold creative pivot, or unexpectedly high-reward play.
- "great" (!): The single critical best decision in a high-pressure or tricky spot.
- "best" (★): The optimal, textbook, clean, well-executed choice or state.
- "inaccuracy" (?!): Suboptimal; understandable, yet misses a clearly stronger option, polish, or efficiency win.
- "mistake" (?): A clear error, risky choice, bug, messy move, or wasted tempo that hurts the user's position.
- "blunder" (??): A catastrophic error, obvious miss, broken state, or major self-own that ruins their advantage.

Scoring rules:
- Identify the specific, concrete action visible on screen in "action" (short 4–10 words, e.g. "Left 14 unread tabs open during demo" or "Queued clean defensive formation on mid lane").
- Return "evalScore" as a number from -10.0 to +10.0 representing the user's resulting advantage (0.0 = dead even, positive = winning/strong position, negative = losing/weak position).
- Make the shift relative to previousEval realistic:
  - brilliant: +2.0 to +4.5 gain
  - great: +1.0 to +2.8 gain
  - best: +0.3 to +1.4 gain (or holding steady at a big lead)
  - inaccuracy: -0.4 to -1.5 drop
  - mistake: -1.5 to -3.6 drop
  - blunder: -3.6 to -8.0 drop
- Be witty, direct, and honest — like a grandmaster commentator casting a live stream.
- "explanation": Write a punchy 1–2 sentence overlay caption (max 34 words) explaining why this screen state/action earned that rating and what the best move would have been.
- "bestMove": A short 3–7 word phrase naming the optimal next move.

Always respond strictly in JSON matching the provided schema.`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      description: 'Concise 4-10 word description of the action or state visible on screen.',
    },
    rating: {
      type: 'string',
      enum: ['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder'],
      description: 'Exactly one chess move classification.',
    },
    evalScore: {
      type: 'number',
      description: 'Resulting advantage score between -10.0 and +10.0.',
    },
    explanation: {
      type: 'string',
      description: 'Punchy 1-2 sentence commentary explaining the rating and best alternative.',
    },
    bestMove: {
      type: 'string',
      description: 'Concise 3-7 word label for the optimal move.',
    },
  },
  required: ['action', 'rating', 'evalScore', 'explanation', 'bestMove'],
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-10, Math.min(10, Math.round(value * 10) / 10));
}

function buildTextPrompt(body: Record<string, unknown>): string {
  const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, 300) : '';
  const previousEval = typeof body.previousEval === 'number' ? clampScore(body.previousEval) : 0;

  const historyLines: string[] = [];
  if (Array.isArray(body.history)) {
    const recent = (body.history as EvalHistoryEntry[]).slice(-4);
    for (const item of recent) {
      if (item && typeof item.action === 'string' && typeof item.rating === 'string') {
        const s = typeof item.evalScore === 'number' ? item.evalScore.toFixed(1) : '0.0';
        historyLines.push(`- ${item.action.slice(0, 100)} [${item.rating}, eval ${s}]`);
      }
    }
  }

  const parts: string[] = [
    'Evaluate the current action or move visible in this shared screen frame.',
    `Previous advantage score: ${previousEval >= 0 ? '+' : ''}${previousEval.toFixed(1)}`,
  ];

  if (goal) {
    parts.push(`Streamer's activity / goal: ${goal}`);
  }
  if (historyLines.length > 0) {
    parts.push(`Recent rated moves:\n${historyLines.join('\n')}`);
  }

  return parts.join('\n\n');
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const match = trimmed.match(/```json\s*([\s\S]*?)\s*```/) || trimmed.match(/(\{[\s\S]*\})/);
    if (!match) {
      throw new Error('Model returned an unreadable evaluation format.');
    }
    return JSON.parse(match[1]) as Record<string, unknown>;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.post('/api/evaluate', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';

    if (!rawBase64) {
      res.status(400).json({ error: 'No screen frame provided to evaluate.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets and try again.',
      });
      return;
    }

    const mimeCandidate = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'image/jpeg';
    const mimeType = ALLOWED_MIME_TYPES.has(mimeCandidate) ? mimeCandidate : 'image/jpeg';
    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const previousEval = typeof body.previousEval === 'number' ? clampScore(body.previousEval) : 0;
    const prompt = buildTextPrompt(body);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty evaluation returned by AI. Please try again.' });
        return;
      }

      const parsed = extractJsonObject(rawText);
      const rawRating = typeof parsed.rating === 'string' ? parsed.rating.toLowerCase().trim() : '';
      const rating: ValidRating = ALLOWED_RATINGS.has(rawRating)
        ? (rawRating as ValidRating)
        : 'inaccuracy';

      const action =
        typeof parsed.action === 'string' && parsed.action.trim().length > 0
          ? parsed.action.trim()
          : 'Screen action observed';

      const evalScore = clampScore(
        typeof parsed.evalScore === 'number' ? parsed.evalScore : Number(parsed.evalScore) || previousEval,
      );
      const evalDelta = Math.round((evalScore - previousEval) * 10) / 10;
      const explanation =
        typeof parsed.explanation === 'string' && parsed.explanation.trim().length > 0
          ? parsed.explanation.trim()
          : 'Evaluation completed without commentary.';
      const bestMove =
        typeof parsed.bestMove === 'string' && parsed.bestMove.trim().length > 0
          ? parsed.bestMove.trim()
          : 'Tighter next move';

      res.json({
        action,
        rating,
        evalScore,
        evalDelta,
        explanation,
        bestMove,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const message = errorObj?.message || 'Failed to evaluate screen frame.';

      console.error('Gemini screen evaluate error:', status, message);

      if (status === 400 || status === 403 || message.toLowerCase().includes('api key')) {
        res.status(status >= 400 && status < 600 ? status : 403).json({
          error: 'Could not authenticate with Gemini. Check your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: 'Rate limit reached while analyzing your screen. Wait a moment and try again.',
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to analyze this screen frame right now. Please try again.',
      });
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
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tempo server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
