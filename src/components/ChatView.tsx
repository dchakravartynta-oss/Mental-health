import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Wind,
  BookOpen,
  FileText,
  Menu,
  HeartHandshake,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  formatTime,
  MOOD_LABELS,
  SESSION_MOOD_OPTIONS,
  type JournalMood,
  type SessionMessage,
  type SessionMood,
  type TherapySession,
} from '../lib/types';

interface ChatViewProps {
  session: TherapySession | null;
  messages: SessionMessage[];
  loadingMessages: boolean;
  streamingText: string;
  streamingSupport: boolean;
  isStreaming: boolean;
  chatError: string | null;
  onRetryLast: () => void;
  onSendMessage: (content: string, mood?: SessionMood) => Promise<void>;
  onUpdateMood: (mood: SessionMood) => Promise<void>;
  onRenameSession: (title: string) => Promise<void>;
  onSummarizeSession: () => Promise<void>;
  summarizing: boolean;
  onSaveToJournal: (draft: {
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
    linkedSessionId?: string;
  }) => void;
  onOpenGrounding: () => void;
  onOpenSupport: () => void;
  onOpenMobileMenu: () => void;
  suggestedJournalPrompt: string | null;
}

const STARTER_OPENINGS = [
  'I have been carrying a lot on my mind lately and just want to talk it through.',
  'Today felt heavier than I expected, and I am not quite sure why.',
  'My head feels crowded and I could use a quiet place to sort out what matters.',
];

export function ChatView({
  session,
  messages,
  loadingMessages,
  streamingText,
  streamingSupport,
  isStreaming,
  chatError,
  onRetryLast,
  onSendMessage,
  onUpdateMood,
  onRenameSession,
  onSummarizeSession,
  summarizing,
  onSaveToJournal,
  onOpenGrounding,
  onOpenSupport,
  onOpenMobileMenu,
  suggestedJournalPrompt,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(session?.title || 'New conversation');
  const [showRecap, setShowRecap] = useState(false);
  const [selectedPreMood, setSelectedPreMood] = useState<SessionMood>(session?.entryMood || 'unset');

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setTitleInput(session?.title || 'New conversation');
    setSelectedPreMood(session?.entryMood || 'unset');
    setEditingTitle(false);
    setShowRecap(Boolean(session?.summary));
  }, [session?.id, session?.title, session?.entryMood, session?.summary]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, streamingText, isStreaming]);

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || isStreaming) return;
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSendMessage(text, selectedPreMood);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleMoodPick = async (mood: SessionMood) => {
    const nextMood: SessionMood = selectedPreMood === mood ? 'unset' : mood;
    setSelectedPreMood(nextMood);
    if (session) {
      await onUpdateMood(nextMood);
    }
  };

  const handleSaveTitle = async () => {
    const cleaned = titleInput.trim();
    setEditingTitle(false);
    if (!cleaned || cleaned === session?.title) {
      setTitleInput(session?.title || 'New conversation');
      return;
    }
    await onRenameSession(cleaned);
  };

  const handleJournalFromSession = () => {
    const bodyLines: string[] = [];
    if (session?.summary) {
      bodyLines.push(session.summary);
    }
    if (session?.gentleTakeaway) {
      bodyLines.push(`\nWhat I want to keep with me:\n${session.gentleTakeaway}`);
    }
    if (bodyLines.length === 0 && messages.length > 0) {
      const userNotes = messages
        .filter((m) => m.role === 'user')
        .slice(-3)
        .map((m) => m.content)
        .join('\n\n');
      bodyLines.push(userNotes);
    }

    onSaveToJournal({
      title: session?.title && session.title !== 'New conversation' ? session.title : 'After our conversation',
      content: bodyLines.join('\n').trim(),
      mood: (session?.entryMood && session.entryMood !== 'unset' ? session.entryMood : 'unset') as JournalMood,
      promptUsed: suggestedJournalPrompt || undefined,
      linkedSessionId: session?.id,
    });
  };

  const isFresh = messages.length === 0 && !isStreaming;

  return (
    <div className="flex flex-col h-full bg-[#FAF5EF] min-w-0">
      {/* Slim Workspace Header */}
      <header className="h-16 px-4 md:px-8 border-b border-[#E3D5C5] flex items-center justify-between gap-4 shrink-0 bg-[#FAF5EF]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {editingTitle && session ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveTitle();
                  if (e.key === 'Escape') {
                    setTitleInput(session.title);
                    setEditingTitle(false);
                  }
                }}
                maxLength={120}
                autoFocus
                className="px-2.5 py-1 rounded-md border border-[#D4C1AC] bg-[#FCF9F5] text-sm font-medium text-[#2E231D] focus:outline-none focus:border-[#B85D43] w-52 sm:w-72"
              />
              <button
                type="button"
                onClick={() => void handleSaveTitle()}
                aria-label="Save title"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#6A7E66] hover:bg-[#E6ECE4] cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleInput(session.title);
                  setEditingTitle(false);
                }}
                aria-label="Cancel rename"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (session) setEditingTitle(true);
                }}
                title={session ? 'Click to rename conversation' : undefined}
                className={`font-display text-lg font-medium text-[#2E231D] truncate block text-left ${
                  session ? 'hover:text-[#B85D43] transition-colors cursor-pointer' : ''
                }`}
              >
                {session?.title || 'New conversation'}
              </button>
              {selectedPreMood !== 'unset' && (
                <div className="text-xs text-[#6E5A4E] truncate">
                  Starting mood: {MOOD_LABELS[selectedPreMood]}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenGrounding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#6E5A4E] hover:text-[#2E231D] hover:bg-[#F4ECE2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wind className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Ground</span>
          </button>

          {messages.length >= 2 && (
            <>
              <button
                type="button"
                onClick={() => void onSummarizeSession()}
                disabled={summarizing || isStreaming}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#6E5A4E] hover:text-[#2E231D] hover:bg-[#F4ECE2] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{summarizing ? 'Summarizing...' : 'Recap'}</span>
              </button>
              <button
                type="button"
                onClick={handleJournalFromSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#B85D43] hover:bg-[#F1DFD7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Journal</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main message canvas */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8">
        <div className="max-w-[740px] mx-auto py-8 md:py-10 space-y-7">
          {/* Gentle Session Recap Card */}
          {session?.summary && showRecap && (
            <div className="bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl p-6 animate-settle">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="text-xs text-[#6E5A4E]">Session reflection</div>
                <button
                  type="button"
                  onClick={() => setShowRecap(false)}
                  aria-label="Hide recap"
                  className="text-[#6E5A4E] hover:text-[#2E231D] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[15px] leading-[1.65] text-[#2E231D] mb-3">{session.summary}</p>
              {session.gentleTakeaway && (
                <p className="font-display italic text-[16px] text-[#6E5A4E] leading-relaxed">
                  “{session.gentleTakeaway}”
                </p>
              )}
              <div className="mt-4 pt-3 border-t border-[#E3D5C5] flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleJournalFromSession}
                  className="text-xs font-medium text-[#B85D43] hover:text-[#9F4C35] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Save this reflection to Journal
                </button>
              </div>
            </div>
          )}

          {loadingMessages ? (
            <div className="space-y-6 py-8" aria-label="Loading conversation">
              <div className="h-4 w-2/3 bg-[#EDE3D7] rounded animate-pulse" />
              <div className="h-4 w-1/2 bg-[#EDE3D7] rounded animate-pulse" />
              <div className="h-4 w-3/5 bg-[#EDE3D7] rounded animate-pulse ml-auto" />
            </div>
          ) : isFresh ? (
            <div className="py-8 md:py-14 space-y-8 animate-settle">
              <div className="space-y-3 max-w-xl">
                <h1
                  className="font-display text-3xl md:text-[38px] font-normal text-[#2E231D] leading-[1.18] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Take your time. What feels present today?
                </h1>
                <p className="text-[15px] leading-[1.68] text-[#6E5A4E]">
                  There is no right way to start here. Share as little or as much as you want—I am
                  here to listen without rushing you.
                </p>
              </div>

              {/* Optional starting mood selector */}
              <div className="space-y-2.5">
                <div className="text-xs text-[#6E5A4E]">How are you arriving? (optional)</div>
                <div className="flex flex-wrap gap-2">
                  {SESSION_MOOD_OPTIONS.map((opt) => {
                    const active = selectedPreMood === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => void handleMoodPick(opt.value)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#B85D43] text-white border-[#B85D43]'
                            : 'bg-[#FCF9F5] text-[#6E5A4E] border-[#E3D5C5] hover:border-[#D4C1AC] hover:text-[#2E231D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gentle opening lines */}
              <div className="pt-4 border-t border-[#E3D5C5] space-y-2">
                <div className="text-xs text-[#6E5A4E]">Or begin with a thought</div>
                <div className="divide-y divide-[#E3D5C5]">
                  {STARTER_OPENINGS.map((opening) => (
                    <button
                      key={opening}
                      type="button"
                      onClick={() => void onSendMessage(opening, selectedPreMood)}
                      className="w-full py-3.5 text-left text-[15px] text-[#2E231D]/90 hover:text-[#B85D43] transition-colors cursor-pointer"
                    >
                      {opening}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`animate-settle ${
                    msg.role === 'user' ? 'flex justify-end' : 'flex flex-col items-start'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[82%] bg-[#F4ECE2] border border-[#E3D5C5] rounded-2xl rounded-br-md px-5 py-3.5">
                      <p className="text-[15px] leading-[1.65] text-[#2E231D] whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <div className="mt-1.5 text-[11px] text-[#6E5A4E] text-right tabular-nums">
                        {formatTime(msg.createdAt)}
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-[66ch] space-y-2">
                      <div className="text-xs text-[#6E5A4E]">
                        Hearth · <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                      </div>
                      <p className="text-[15.5px] leading-[1.72] text-[#2E231D] whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      {msg.supportSuggested && (
                        <div className="mt-4 bg-[#F6E4E1]/70 border border-[#E3C1BA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <HeartHandshake
                              className="w-4 h-4 text-[#A63D33] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <p className="text-xs leading-relaxed text-[#2E231D]">
                              You do not have to carry this alone. Free, confidential human support
                              is available anytime—call or text 988 (US/Canada) or find local lines.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={onOpenSupport}
                            className="px-3.5 py-2 rounded-lg bg-[#A63D33] hover:bg-[#8E332A] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            View Support Lines
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Active streaming reply */}
              {isStreaming && (
                <div className="flex flex-col items-start animate-settle">
                  <div className="max-w-[66ch] space-y-2">
                    <div className="text-xs text-[#6E5A4E]">Hearth</div>
                    {streamingText ? (
                      <p className="text-[15.5px] leading-[1.72] text-[#2E231D] whitespace-pre-wrap break-words">
                        {streamingText}
                      </p>
                    ) : (
                      <p className="text-sm text-[#6E5A4E] italic">Listening…</p>
                    )}
                    {streamingSupport && (
                      <div className="mt-3 bg-[#F6E4E1]/70 border border-[#E3C1BA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs leading-relaxed text-[#2E231D]">
                          If you are in distress or thinking about self-harm, free human support is
                          here for you right now.
                        </p>
                        <button
                          type="button"
                          onClick={onOpenSupport}
                          className="px-3.5 py-2 rounded-lg bg-[#A63D33] hover:bg-[#8E332A] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          View Support Lines
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {chatError && (
            <div
              role="alert"
              className="bg-[#F6E4E1] border border-[#E6C5BF] rounded-xl px-4 py-3.5 flex items-center justify-between gap-4"
            >
              <p className="text-sm text-[#A63D33]">{chatError}</p>
              <button
                type="button"
                onClick={onRetryLast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E6C5BF] text-xs font-medium text-[#2E231D] hover:bg-[#FCF9F5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Try again</span>
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="px-4 md:px-8 pb-5 pt-3 bg-[#FAF5EF] border-t border-[#E3D5C5]/70 shrink-0">
        <form onSubmit={(e) => void handleSubmit(e)} className="max-w-[740px] mx-auto">
          <div className="flex items-end gap-2 bg-[#FCF9F5] border border-[#D4C1AC] focus-within:border-[#B85D43] rounded-2xl px-4 py-2.5 transition-colors">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                resizeTextarea(e.target);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Write whatever is on your mind…"
              rows={1}
              maxLength={8000}
              disabled={isStreaming}
              aria-label="Message"
              className="flex-1 bg-transparent resize-none text-[15px] leading-relaxed text-[#2E231D] placeholder:text-[#6E5A4E]/75 focus:outline-none py-1 max-h-[160px]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || isStreaming}
              aria-label="Send message"
              className="w-10 h-10 rounded-xl bg-[#B85D43] hover:bg-[#9F4C35] disabled:bg-[#E3D5C5] disabled:text-[#6E5A4E] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-[#6E5A4E]">
            Press Enter to send · Shift+Enter for a new line · Private to your account
          </p>
        </form>
      </div>
    </div>
  );
}
