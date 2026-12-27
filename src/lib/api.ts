import type { SessionMood } from './types';

export interface StreamHandlers {
  onMeta?: (meta: { supportSuggested: boolean }) => void;
  onDelta: (text: string) => void;
  onDone: (info: { supportSuggested: boolean }) => void;
  onError: (message: string) => void;
}

export async function streamSupportiveReply(
  params: {
    message: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    entryMood?: SessionMood;
    signal?: AbortSignal;
  },
  handlers: StreamHandlers
): Promise<void> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      entryMood: params.entryMood,
    }),
    signal: params.signal,
  });

  if (!response.ok || !response.body) {
    let message =
      response.status === 404
        ? 'The listening service endpoint (/api/chat) was not found. Make sure API routes are deployed and GEMINI_API_KEY is set.'
        : 'I could not reach the listening service right now. Please try again.';
    try {
      const errData = (await response.json()) as { error?: string };
      if (errData.error) message = errData.error;
    } catch {
      // Non-JSON response; keep status-aware fallback message
    }
    handlers.onError(message);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventType = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(dataStr) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (eventType === 'meta') {
        handlers.onMeta?.({ supportSuggested: Boolean(parsed.supportSuggested) });
      } else if (eventType === 'delta' && typeof parsed.text === 'string') {
        handlers.onDelta(parsed.text);
      } else if (eventType === 'done') {
        finished = true;
        handlers.onDone({ supportSuggested: Boolean(parsed.supportSuggested) });
      } else if (eventType === 'error') {
        finished = true;
        handlers.onError(
          typeof parsed.message === 'string'
            ? parsed.message
            : 'I could not finish that thought. Please try again.'
        );
      }
    }
  }

  if (!finished) {
    handlers.onDone({ supportSuggested: false });
  }
}

export async function summarizeSession(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<{
  title: string;
  summary: string;
  gentleTakeaway: string;
  journalPrompt: string;
}> {
  const response = await fetch('/api/session/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });

  let data: {
    title?: string;
    summary?: string;
    gentleTakeaway?: string;
    journalPrompt?: string;
    error?: string;
  } = {};
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error(
      response.status === 404
        ? 'The session summary endpoint (/api/session/summarize) was not found.'
        : 'Could not summarize this session right now.'
    );
  }

  if (!response.ok) {
    throw new Error(data.error || 'Could not summarize this session right now.');
  }

  return {
    title: data.title || 'Quiet Reflection',
    summary: data.summary || '',
    gentleTakeaway: data.gentleTakeaway || '',
    journalPrompt: data.journalPrompt || '',
  };
}

export async function fetchJournalPrompt(
  mood?: string,
  previousPrompt?: string
): Promise<string> {
  const response = await fetch('/api/journal/prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mood, previousPrompt }),
  });

  let data: { prompt?: string; error?: string } = {};
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error(
      response.status === 404
        ? 'The journal prompt endpoint (/api/journal/prompt) was not found.'
        : 'Could not load a new prompt right now.'
    );
  }
  if (!response.ok || !data.prompt) {
    throw new Error(data.error || 'Could not load a new prompt right now.');
  }
  return data.prompt;
}
