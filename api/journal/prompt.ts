import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

const MODEL_ID = 'gemini-helium';

function sendJson(res: ServerResponse, statusCode: number, data: Record<string, unknown>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function parseBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await parseBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid request payload.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 500, {
      error: 'GEMINI_API_KEY is not configured in your hosting environment variables.',
    });
    return;
  }

  const mood =
    typeof body.mood === 'string' && body.mood !== 'unset'
      ? body.mood.replace(/[^a-z_]/gi, '').slice(0, 30)
      : '';
  const previousPrompt =
    typeof body.previousPrompt === 'string' ? body.previousPrompt.slice(0, 300) : '';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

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
      sendJson(res, 500, { error: 'Could not generate a reflection prompt right now.' });
      return;
    }

    sendJson(res, 200, { prompt });
  } catch (error) {
    console.error('Vercel /api/journal/prompt error:', error);
    sendJson(res, 500, { error: 'Could not load a new prompt right now.' });
  }
}
