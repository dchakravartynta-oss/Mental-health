import { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  RefreshCw,
  Check,
  Menu,
  X,
} from 'lucide-react';
import {
  FALLBACK_PROMPTS,
  formatFullDate,
  JOURNAL_MOOD_OPTIONS,
  MOOD_LABELS,
  STUDIO_IMAGES,
  type JournalEntry,
  type JournalMood,
} from '../lib/types';
import { fetchJournalPrompt } from '../lib/api';

interface JournalDraft {
  title: string;
  content: string;
  mood: JournalMood;
  promptUsed?: string;
  linkedSessionId?: string;
}

interface JournalViewProps {
  entries: JournalEntry[];
  loading: boolean;
  initialDraft: JournalDraft | null;
  onClearInitialDraft: () => void;
  onCreateEntry: (draft: JournalDraft) => Promise<JournalEntry>;
  onUpdateEntry: (id: string, draft: Omit<JournalDraft, 'linkedSessionId'>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onOpenMobileMenu: () => void;
  focusEntryId?: string | null;
  onClearFocusEntry?: () => void;
}

export function JournalView({
  entries,
  loading,
  initialDraft,
  onClearInitialDraft,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
  onOpenMobileMenu,
  focusEntryId,
  onClearFocusEntry,
}: JournalViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<JournalMood>('unset');
  const [promptUsed, setPromptUsed] = useState<string | undefined>(undefined);
  const [linkedSessionId, setLinkedSessionId] = useState<string | undefined>(undefined);

  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<string>('all');

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Incoming draft handed off from a listening session
  useEffect(() => {
    if (!initialDraft) return;
    setSelectedId(null);
    setIsCreatingNew(true);
    setTitle(initialDraft.title);
    setContent(initialDraft.content);
    setMood(initialDraft.mood);
    setPromptUsed(initialDraft.promptUsed);
    setLinkedSessionId(initialDraft.linkedSessionId);
    setConfirmDelete(false);
    setSaveMessage(null);
    onClearInitialDraft();
  }, [initialDraft, onClearInitialDraft]);

  // Opening a specific entry from History
  useEffect(() => {
    if (!focusEntryId) return;
    const match = entries.find((e) => e.id === focusEntryId);
    if (match) {
      setSelectedId(match.id);
      setIsCreatingNew(false);
      setTitle(match.title);
      setContent(match.content);
      setMood(match.mood);
      setPromptUsed(match.promptUsed);
      setLinkedSessionId(match.linkedSessionId);
      setConfirmDelete(false);
    }
    onClearFocusEntry?.();
  }, [focusEntryId, entries, onClearFocusEntry]);

  const startNewEntry = (withPrompt?: string) => {
    setSelectedId(null);
    setIsCreatingNew(true);
    setTitle('');
    setContent('');
    setMood('unset');
    setPromptUsed(withPrompt);
    setLinkedSessionId(undefined);
    setConfirmDelete(false);
    setSaveMessage(null);
    setPromptError(null);
  };

  const openEntry = (entry: JournalEntry) => {
    setSelectedId(entry.id);
    setIsCreatingNew(false);
    setTitle(entry.title);
    setContent(entry.content);
    setMood(entry.mood);
    setPromptUsed(entry.promptUsed);
    setLinkedSessionId(entry.linkedSessionId);
    setConfirmDelete(false);
    setSaveMessage(null);
    setPromptError(null);
  };

  const handleSave = async () => {
    if (!content.trim()) {
      setSaveMessage('Write a few words before saving.');
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    try {
      if (selectedId) {
        await onUpdateEntry(selectedId, {
          title: title.trim() || 'Untitled reflection',
          content: content.trim(),
          mood,
          promptUsed,
        });
        setSaveMessage('Saved');
      } else {
        const created = await onCreateEntry({
          title: title.trim() || 'Untitled reflection',
          content: content.trim(),
          mood,
          promptUsed,
          linkedSessionId,
        });
        setSelectedId(created.id);
        setIsCreatingNew(false);
        setSaveMessage('Saved to your journal');
      }
      window.setTimeout(() => setSaveMessage(null), 2600);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    await onDeleteEntry(selectedId);
    setSelectedId(null);
    setIsCreatingNew(false);
    setConfirmDelete(false);
    setTitle('');
    setContent('');
  };

  const handleRefreshPrompt = async () => {
    setLoadingPrompt(true);
    setPromptError(null);
    try {
      const next = await fetchJournalPrompt(mood === 'unset' ? undefined : mood, promptUsed);
      setPromptUsed(next);
    } catch {
      const fallback =
        FALLBACK_PROMPTS.find((p) => p !== promptUsed) || FALLBACK_PROMPTS[0];
      setPromptUsed(fallback);
      setPromptError('Using a studio prompt while offline.');
    } finally {
      setLoadingPrompt(false);
    }
  };

  const filteredEntries = entries.filter((entry) => {
    if (moodFilter !== 'all' && entry.mood !== moodFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      entry.title.toLowerCase().includes(q) || entry.content.toLowerCase().includes(q)
    );
  });

  const showEditor = isCreatingNew || Boolean(selectedId);

  return (
    <div className="flex flex-col h-full bg-[#FAF5EF] min-w-0">
      <header className="h-16 px-4 md:px-8 border-b border-[#E3D5C5] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-medium text-[#2E231D]">Reflective Journal</h1>
        </div>
        <button
          type="button"
          onClick={() => startNewEntry()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Entry</span>
        </button>
      </header>

      <div className="flex-1 min-h-0 flex">
        {/* Left Entry List */}
        <aside
          className={`${
            showEditor ? 'hidden md:flex' : 'flex'
          } w-full md:w-[300px] lg:w-[320px] flex-col border-r border-[#E3D5C5] bg-[#FAF5EF] shrink-0`}
        >
          <div className="p-4 space-y-3 border-b border-[#E3D5C5]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6E5A4E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reflections…"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#FCF9F5] border border-[#E3D5C5] text-sm text-[#2E231D] placeholder:text-[#6E5A4E]/75 focus:outline-none focus:border-[#B85D43]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setMoodFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  moodFilter === 'all'
                    ? 'bg-[#2E231D] text-[#FAF5EF]'
                    : 'text-[#6E5A4E] hover:bg-[#F4ECE2]'
                }`}
              >
                All
              </button>
              {JOURNAL_MOOD_OPTIONS.slice(0, 6).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMoodFilter(moodFilter === opt.value ? 'all' : opt.value)}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    moodFilter === opt.value
                      ? 'bg-[#B85D43] text-white'
                      : 'text-[#6E5A4E] hover:bg-[#F4ECE2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E3D5C5]">
            {loading ? (
              <div className="p-5 space-y-4">
                <div className="h-4 w-3/4 bg-[#EDE3D7] rounded animate-pulse" />
                <div className="h-3 w-1/2 bg-[#EDE3D7] rounded animate-pulse" />
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="p-6 text-sm text-[#6E5A4E] leading-relaxed">
                {entries.length === 0
                  ? 'No journal entries yet. Start a quiet note whenever something wants space on paper.'
                  : 'No reflections match that search or mood.'}
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const active = selectedId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => openEntry(entry)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                      active ? 'bg-[#F4ECE2]' : 'hover:bg-[#F4ECE2]/60'
                    }`}
                  >
                    <div className="text-[14px] font-medium text-[#2E231D] truncate">
                      {entry.title}
                    </div>
                    <div className="text-xs text-[#6E5A4E] mt-1 tabular-nums truncate">
                      {formatFullDate(entry.updatedAt || entry.createdAt)}
                      {entry.mood !== 'unset' ? ` · ${MOOD_LABELS[entry.mood]}` : ''}
                    </div>
                    <p className="text-xs text-[#6E5A4E]/90 mt-1.5 line-clamp-2 leading-relaxed">
                      {entry.content}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Reading / Writing Desk */}
        <section className={`${showEditor ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 bg-[#FCF9F5]`}>
          {showEditor ? (
            <>
              <div className="px-5 md:px-10 py-4 border-b border-[#E3D5C5] flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setIsCreatingNew(false);
                  }}
                  className="md:hidden text-xs font-medium text-[#6E5A4E] hover:text-[#2E231D] cursor-pointer"
                >
                  ← Entries
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  {saveMessage && (
                    <span className="text-xs text-[#6A7E66] mr-1">{saveMessage}</span>
                  )}

                  {selectedId && !confirmDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label="Delete entry"
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:text-[#A63D33] hover:bg-[#F6E4E1] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  {confirmDelete && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[#2E231D]">Delete?</span>
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        className="px-2.5 py-1.5 rounded bg-[#A63D33] text-white font-medium cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1.5 rounded text-[#6E5A4E] hover:bg-[#F4ECE2] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving || !content.trim()}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving…' : 'Save Entry'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 md:px-10 py-8">
                <div className="max-w-[65ch] mx-auto space-y-6 animate-settle">
                  {/* Reflection prompt banner */}
                  <div className="bg-[#FAF5EF] border border-[#E3D5C5] rounded-xl px-5 py-4 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-[11px] text-[#6E5A4E]">Reflection prompt</div>
                      <p className="font-display italic text-[16px] text-[#2E231D] leading-relaxed">
                        {promptUsed || 'What would feel good to set down on paper right now?'}
                      </p>
                      {promptError && (
                        <div className="text-[11px] text-[#6E5A4E]">{promptError}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRefreshPrompt()}
                      disabled={loadingPrompt}
                      title="Try another prompt"
                      aria-label="Try another prompt"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#F4ECE2] hover:text-[#2E231D] transition-colors shrink-0 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${loadingPrompt ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Title this reflection…"
                    className="w-full bg-transparent font-display text-3xl font-normal text-[#2E231D] placeholder:text-[#6E5A4E]/50 focus:outline-none"
                  />

                  {/* Mood tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {JOURNAL_MOOD_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMood(mood === opt.value ? 'unset' : opt.value)}
                        className={`px-3 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mood === opt.value
                            ? 'bg-[#6A7E66] text-white border-[#6A7E66]'
                            : 'bg-[#FAF5EF] text-[#6E5A4E] border-[#E3D5C5] hover:border-[#D4C1AC] hover:text-[#2E231D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    maxLength={15000}
                    rows={14}
                    placeholder="Write freely. Nothing here is judged or scored…"
                    className="w-full bg-transparent text-[16px] leading-[1.75] text-[#2E231D] placeholder:text-[#6E5A4E]/55 focus:outline-none resize-none"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-full max-w-sm rounded-2xl overflow-hidden border border-[#E3D5C5] bg-[#F4ECE2] aspect-[4/3] mb-6">
                {!imgFailed ? (
                  <img
                    src={STUDIO_IMAGES.journalFlatlay}
                    alt="Open cream journal beside a terracotta mug of herbal tea and brass pen"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-sm text-[#6E5A4E]">
                    Blank page, warm tea
                  </div>
                )}
              </div>
              <h2 className="font-display text-2xl font-normal text-[#2E231D] mb-2">
                A private page waiting for you
              </h2>
              <p className="text-sm text-[#6E5A4E] max-w-xs leading-relaxed mb-6">
                Pick a past reflection on the left, or open a blank sheet to write freely.
              </p>
              <button
                type="button"
                onClick={() => startNewEntry(FALLBACK_PROMPTS[0])}
                className="px-5 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Write your first note
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
