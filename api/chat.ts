import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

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

function sendJson(res: ApiResponse, statusCode: number, data: Record<string, unknown>) {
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

function getFriendlyError(error: unknown, hasKey: boolean): { status: number; message: string } {
  if (!hasKey) {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is missing in your server environment variables.',
    };
  }
  const lower = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'The API key was rejected. Please verify GEMINI_API_KEY in your environment settings.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'We have reached a temporary rate limit. Please pause for a moment and try again.',
    };
  }
  return {
    status: 500,
    message: 'I could not send a reply right now. Please try again in a moment.',
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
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

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000) {
    sendJson(res, 400, { error: 'Please share a message between 1 and 8,000 characters.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 500, {
      error: 'GEMINI_API_KEY is not configured in your hosting environment variables.',
    });
    return;
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const safeHistory = rawHistory
    .slice(-10)
    .filter(
      (item): item is { role: 'user' | 'assistant'; content: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
        typeof (item as { content?: unknown }).content === 'string' &&
        ((item as { content: string }).content).trim().length > 0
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

  const inputSteps: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const item of safeHistory) {
    inputSteps.push(
      item.role === 'user'
        ? { type: 'user_input', content: [{ type: 'text', text: item.content }] }
        : { type: 'model_output', content: [{ type: 'text', text: item.content }] }
    );
  }
  inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: message }] });

  const systemInstruction = moodLabel
    ? `${THERAPIST_SYSTEM_INSTRUCTION}\n\nNote: When starting this session, the person noted they felt "${moodLabel}". Hold this softly in context without forcing it into the conversation.`
    : THERAPIST_SYSTEM_INSTRUCTION;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: Record<string, unknown>) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('meta', { supportSuggested });

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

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
      sendEvent('done', { supportSuggested: supportSuggested || detectSupportNeed(fullText) });
    }
  } catch (error) {
    console.error('Vercel /api/chat error:', error);
    const friendly = getFriendlyError(error, Boolean(apiKey));
    sendEvent('error', { message: friendly.message, status: friendly.status });
  } finally {
    res.end();
  }
}
