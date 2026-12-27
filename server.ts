import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client using Interactions API
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_ID = 'gemini-helium';

const THERAPIST_SYSTEM_INSTRUCTION = `You are Hearth, a warm, unhurried, deeply attentive supportive listener inside a private online reflection studio.

Your therapeutic stance is open supportive listening:
- Listen closely first. Reflect back the feeling or weight behind what the person shared in plain, natural, human words.
- Keep responses gentle and conversational—typically 2 to 4 concise sentences (one or two short paragraphs). Never overwhelm the user with walls of text or bulleted advice lists.
- Do not rush to fix, lecture, prescribe, or offer unsolicited coping homework. Only suggest a grounding pause or exercise if the person asks for one or seems visibly flooded in the moment.
- When helpful, end with a single soft, open-ended question that leaves room for them to go wherever feels safe next.
- Never diagnose medical or psychiatric conditions, claim to be a licensed clinician, or replace professional mental health care.
- Avoid clinical clichés ("I hear you saying that...", "It's completely valid to feel...", "As an AI..."), robotic positivity, emojis, or exclamation-heavy cheerleading. Speak softly, groundedly, and warmly, like a calm person sitting across from them in a sunlit room.
- If the person expresses thoughts of self-harm, suicide, or feeling unsafe, respond with genuine warmth, care, and direct encouragement to reach out to someone who can be with them right now—such as a trusted person or a free, confidential crisis line like 988 (US/Canada) or findahelpline.com (worldwide)—while keeping your tone steady and non-judgmental.`;

const CRISIS_PATTERNS = [
  /\b(kill\s+myself|end\s+my\s+life|suicide|suicidal|want\s+to\s+die|better\s+off\s+dead|no\s+reason\s+to\s+live|hurt\s+myself|self[\s-]?harm|cutting\s+myself|overdose|end\s+it\s+all)\b/i,
  /\b(can'?t\s+go\s+on\s+living|don'?t\s+want\s+to\s+be\s+alive|don'?t\s+want\s+to\s+wake\s+up)\b/i,
];

function detectSupportNeed(text: string): boolean {
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

function getFriendlyGeminiError(error: unknown): { status: number; message: string } {
  const errText = error instanceof Error ? error.message : String(error);
  const lower = errText.toLowerCase();

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'The listening service is missing its API key configuration in Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Please check the API key configured in Settings > Secrets and try again.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'We have reached a temporary rate limit. Please pause for a moment and try sending again.',
    };
  }
  return {
    status: 500,
    message: 'I could not send a reply right now. Please try again in a moment.',
  };
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/chat', async (req: Request, res: Response) => {
  const body = req.body as {
    message?: unknown;
    history?: unknown;
    entryMood?: unknown;
  };

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000) {
    res.status(400).json({ error: 'Please share a message between 1 and 8,000 characters.' });
    return;
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const safeHistory: IncomingHistoryItem[] = rawHistory
    .slice(-10)
    .filter(
      (item): item is IncomingHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, 3000),
    }));

  const moodLabel =
    typeof body.entryMood === 'string' && body.entryMood !== 'unset'
      ? body.entryMood.replace(/[^a-z_]/gi, '').slice(0, 24)
      : '';

  const supportSuggested = detectSupportNeed(message);

  // Build stateless multi-turn input steps (never retained on server with store: false)
  const inputSteps: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const item of safeHistory) {
    if (item.role === 'user') {
      inputSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: item.content }],
      });
    } else {
      inputSteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: item.content }],
      });
    }
  }

  inputSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: message }],
  });

  const systemInstruction = moodLabel
    ? `${THERAPIST_SYSTEM_INSTRUCTION}\n\nNote: When starting this session, the person noted they felt "${moodLabel}". Hold this softly in context without forcing it into the conversation.`
    : THERAPIST_SYSTEM_INSTRUCTION;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: Record<string, unknown>) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('meta', { supportSuggested });

  try {
    const stream = await ai.interactions.create({
      model: MODEL_ID,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      stream: true,
      store: false,
    });

    let fullText = '';
    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        sendEvent('delta', { text: event.delta.text });
      }
    }

    if (!fullText.trim()) {
      sendEvent('error', {
        message: 'I received an empty response. Please try sharing your thought again.',
      });
    } else {
      const assistantFlagsSupport = supportSuggested || detectSupportNeed(fullText);
      sendEvent('done', { supportSuggested: assistantFlagsSupport });
    }
  } catch (error) {
    console.error('Chat stream error:', error);
    const friendly = getFriendlyGeminiError(error);
    sendEvent('error', { message: friendly.message, status: friendly.status });
  } finally {
    res.end();
  }
});

app.post('/api/session/summarize', async (req: Request, res: Response) => {
  const body = req.body as { messages?: unknown };
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];

  const transcript = rawMessages
    .slice(-30)
    .filter(
      (m): m is { role: string; content: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .map((m) => `${m.role === 'user' ? 'Person' : 'Hearth'}: ${m.content.slice(0, 2000)}`)
    .join('\n\n');

  if (!transcript) {
    res.status(400).json({ error: 'There are no messages in this session yet to summarize.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: `Read this supportive listening conversation and write a warm, concise session recap in second-person ("you") or gentle neutral voice. Do not diagnose or give unsolicited prescriptions.\n\nTranscript:\n${transcript}`,
      system_instruction:
        'You create quiet, compassionate session recaps for a personal reflection journal. Return valid JSON matching the requested schema.',
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'A quiet, poetic 3 to 6 word session title.',
            },
            summary: {
              type: 'string',
              description: 'A warm 2 to 3 sentence summary capturing what felt central today.',
            },
            gentleTakeaway: {
              type: 'string',
              description: 'One short, compassionate sentence the person can carry with them.',
            },
            journalPrompt: {
              type: 'string',
              description: 'One gentle open-ended reflection question inspired by this conversation.',
            },
          },
          required: ['title', 'summary', 'gentleTakeaway', 'journalPrompt'],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(jsonStr) as {
      title?: string;
      summary?: string;
      gentleTakeaway?: string;
      journalPrompt?: string;
    };

    res.json({
      title: (parsed.title || 'Quiet Reflection').slice(0, 120),
      summary: (parsed.summary || '').slice(0, 1200),
      gentleTakeaway: (parsed.gentleTakeaway || '').slice(0, 500),
      journalPrompt: (parsed.journalPrompt || '').slice(0, 400),
    });
  } catch (error) {
    console.error('Summarize error:', error);
    const friendly = getFriendlyGeminiError(error);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

app.post('/api/journal/prompt', async (req: Request, res: Response) => {
  const body = req.body as { mood?: unknown; previousPrompt?: unknown };
  const mood =
    typeof body.mood === 'string' && body.mood !== 'unset'
      ? body.mood.replace(/[^a-z_]/gi, '').slice(0, 30)
      : '';
  const previousPrompt =
    typeof body.previousPrompt === 'string' ? body.previousPrompt.slice(0, 300) : '';

  try {
    const promptRequest = [
      'Write one gentle, open-ended journaling prompt for quiet personal reflection.',
      mood ? `The person is feeling "${mood}".` : 'Keep it welcoming for any mood.',
      previousPrompt ? `Do not repeat or closely paraphrase: "${previousPrompt}".` : '',
      'Respond with just the single question—no quotes, no preamble, under 28 words.',
    ]
      .filter(Boolean)
      .join(' ');

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: promptRequest,
      system_instruction:
        'You write soft, grounded, non-clinical journal prompts. Keep tone warm, unhurried, and human.',
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const prompt = (interaction.output_text || '').trim().replace(/^["']|["']$/g, '').slice(0, 400);
    if (!prompt) {
      res.status(500).json({ error: 'Could not generate a reflection prompt right now.' });
      return;
    }

    res.json({ prompt });
  } catch (error) {
    console.error('Journal prompt error:', error);
    const friendly = getFriendlyGeminiError(error);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hearth server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Hearth server:', err);
  process.exit(1);
});
