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

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const transcript = rawMessages
    .slice(-30)
    .filter(
      (m): m is { role: string; content: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
        typeof (m as { content?: unknown }).content === 'string' &&
        ((m as { content: string }).content).trim().length > 0
    )
    .map((m) => `${m.role === 'user' ? 'Person' : 'Hearth'}: ${m.content.slice(0, 2000)}`)
    .join('\n\n');

  if (!transcript) {
    sendJson(res, 400, { error: 'There are no messages in this session yet to summarize.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 500, {
      error: 'GEMINI_API_KEY is not configured in your hosting environment variables.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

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
            title: { type: 'string', description: 'A quiet, poetic 3 to 6 word session title.' },
            summary: { type: 'string', description: 'A warm 2 to 3 sentence summary capturing what felt central today.' },
            gentleTakeaway: { type: 'string', description: 'One short, compassionate sentence the person can carry with them.' },
            journalPrompt: { type: 'string', description: 'One gentle open-ended reflection question inspired by this conversation.' },
          },
          required: ['title', 'summary', 'gentleTakeaway', 'journalPrompt'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
      title?: string;
      summary?: string;
      gentleTakeaway?: string;
      journalPrompt?: string;
    };

    sendJson(res, 200, {
      title: (parsed.title || 'Quiet Reflection').slice(0, 120),
      summary: (parsed.summary || '').slice(0, 1200),
      gentleTakeaway: (parsed.gentleTakeaway || '').slice(0, 500),
      journalPrompt: (parsed.journalPrompt || '').slice(0, 400),
    });
  } catch (error) {
    console.error('Vercel /api/session/summarize error:', error);
    sendJson(res, 500, { error: 'Could not summarize this session right now.' });
  }
}
