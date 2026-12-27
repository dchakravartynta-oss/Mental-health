import { useMemo, useState } from 'react';
import { Menu, MessageCircle, BookOpen, Wind, ArrowUpRight } from 'lucide-react';
import {
  formatFullDate,
  formatTime,
  MOOD_LABELS,
  type GroundingCheckin,
  type JournalEntry,
  type JournalMood,
  type TherapySession,
} from '../lib/types';

interface HistoryViewProps {
  sessions: TherapySession[];
  journalEntries: JournalEntry[];
  checkins: GroundingCheckin[];
  onOpenSession: (sessionId: string) => void;
  onOpenJournalEntry: (entryId: string) => void;
  onOpenMobileMenu: () => void;
}

type HistoryFilter = 'all' | 'session' | 'journal' | 'grounding';

const MOOD_BAR_COLORS: Record<JournalMood, string> = {
  calm: '#6A7E66',
  hopeful: '#8AA082',
  grateful: '#A8B79E',
  okay: '#D4C1AC',
  tired: '#C29A81',
  restless: '#C87C5E',
  anxious: '#B85D43',
  heavy: '#8F4634',
  unset: '#E3D5C5',
};

function getTimestampMs(val: TherapySession['createdAt']): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val.toDate === 'function') return val.toDate().getTime();
  return 0;
}

export function HistoryView({
  sessions,
  journalEntries,
  checkins,
  onOpenSession,
  onOpenJournalEntry,
  onOpenMobileMenu,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const timeline = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'session' | 'journal' | 'grounding';
      title: string;
      subtitle: string;
      mood: JournalMood;
      dateVal: TherapySession['createdAt'];
      timestampMs: number;
    }> = [];

    for (const s of sessions) {
      items.push({
        id: s.id,
        kind: 'session',
        title: s.title,
        subtitle: s.summary
          ? s.summary
          : `${s.messageCount} ${s.messageCount === 1 ? 'message' : 'messages'}`,
        mood: s.entryMood as JournalMood,
        dateVal: s.updatedAt || s.createdAt,
        timestampMs: getTimestampMs(s.updatedAt || s.createdAt),
      });
    }

    for (const j of journalEntries) {
      items.push({
        id: j.id,
        kind: 'journal',
        title: j.title,
        subtitle: j.content.slice(0, 140),
        mood: j.mood,
        dateVal: j.updatedAt || j.createdAt,
        timestampMs: getTimestampMs(j.updatedAt || j.createdAt),
      });
    }

    for (const c of checkins) {
      items.push({
        id: c.id,
        kind: 'grounding',
        title: c.detail || 'Grounding pause',
        subtitle: c.note || 'Logged grounding check-in',
        mood: c.moodAfter,
        dateVal: c.createdAt,
        timestampMs: getTimestampMs(c.createdAt),
      });
    }

    return items
      .filter((item) => (filter === 'all' ? true : item.kind === filter))
      .sort((a, b) => b.timestampMs - a.timestampMs);
  }, [sessions, journalEntries, checkins, filter]);

  const moodCounts = useMemo(() => {
    const counts = new Map<JournalMood, number>();
    const record = (m: JournalMood) => {
      if (!m || m === 'unset') return;
      counts.set(m, (counts.get(m) || 0) + 1);
    };
    sessions.forEach((s) => record(s.entryMood as JournalMood));
    journalEntries.forEach((j) => record(j.mood));
    checkins.forEach((c) => record(c.moodAfter));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [sessions, journalEntries, checkins]);

  const totalMoodTags = moodCounts.reduce((acc, [, n]) => acc + n, 0);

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
          <h1 className="font-display text-lg font-medium text-[#2E231D]">History & Reflections</h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4ECE2] border border-[#E3D5C5] rounded-lg">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'session', label: 'Sessions' },
              { id: 'journal', label: 'Journal' },
              { id: 'grounding', label: 'Pauses' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item.id
                  ? 'bg-[#FCF9F5] text-[#2E231D] shadow-xs'
                  : 'text-[#6E5A4E] hover:text-[#2E231D]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-8 md:py-10">
        <div className="max-w-[820px] mx-auto space-y-10 animate-settle">
          {/* Quiet counts strip */}
          <div className="grid grid-cols-3 gap-6 pb-8 border-b border-[#E3D5C5]">
            <div>
              <div className="font-display text-3xl text-[#2E231D] tabular-nums">
                {sessions.length}
              </div>
              <div className="text-xs text-[#6E5A4E] mt-1">Listening sessions</div>
            </div>
            <div>
              <div className="font-display text-3xl text-[#2E231D] tabular-nums">
                {journalEntries.length}
              </div>
              <div className="text-xs text-[#6E5A4E] mt-1">Journal entries</div>
            </div>
            <div>
              <div className="font-display text-3xl text-[#2E231D] tabular-nums">
                {checkins.length}
              </div>
              <div className="text-xs text-[#6E5A4E] mt-1">Grounding pauses</div>
            </div>
          </div>

          {/* Mood distribution ribbon (real recorded moods only) */}
          {totalMoodTags > 0 && (
            <div className="space-y-3">
              <div className="text-xs text-[#6E5A4E]">
                Feelings recorded across your sessions, journal, and pauses
              </div>
              <div
                className="w-full h-3.5 rounded-full overflow-hidden flex bg-[#F4ECE2] border border-[#E3D5C5]"
                role="img"
                aria-label="Distribution of recorded moods"
              >
                {moodCounts.map(([mood, count]) => (
                  <div
                    key={mood}
                    title={`${MOOD_LABELS[mood]}: ${count}`}
                    style={{
                      width: `${(count / totalMoodTags) * 100}%`,
                      backgroundColor: MOOD_BAR_COLORS[mood],
                    }}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#6E5A4E]">
                {moodCounts.map(([mood, count]) => (
                  <span key={mood} className="inline-flex items-center gap-1.5 tabular-nums">
                    <span
                      className="w-2.5 h-2.5 rounded-sm inline-block"
                      style={{ backgroundColor: MOOD_BAR_COLORS[mood] }}
                    />
                    <span>
                      {MOOD_LABELS[mood]} · {count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Unified chronological timeline */}
          <div className="space-y-2">
            <div className="text-xs text-[#6E5A4E] mb-3">Recent activity</div>
            {timeline.length === 0 ? (
              <div className="bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl p-8 text-center">
                <p className="font-display text-xl text-[#2E231D] mb-1">Nothing here yet</p>
                <p className="text-sm text-[#6E5A4E]">
                  Your conversations, journal entries, and grounding check-ins will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E3D5C5] border-t border-b border-[#E3D5C5]">
                {timeline.map((item) => {
                  const isInteractive = item.kind !== 'grounding';
                  const Icon =
                    item.kind === 'session'
                      ? MessageCircle
                      : item.kind === 'journal'
                        ? BookOpen
                        : Wind;

                  const content = (
                    <div className="flex items-start justify-between gap-4 py-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <Icon
                          className="w-4 h-4 text-[#B85D43] mt-1 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="text-[15px] font-medium text-[#2E231D] truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-[#6E5A4E] tabular-nums">
                            {item.kind === 'session'
                              ? 'Session'
                              : item.kind === 'journal'
                                ? 'Journal'
                                : 'Grounding'}
                            {' · '}
                            {formatFullDate(item.dateVal)}
                            {formatTime(item.dateVal) ? ` at ${formatTime(item.dateVal)}` : ''}
                            {item.mood !== 'unset' ? ` · ${MOOD_LABELS[item.mood]}` : ''}
                          </div>
                          <p className="text-sm text-[#6E5A4E] line-clamp-2 leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      {isInteractive && (
                        <ArrowUpRight className="w-4 h-4 text-[#6E5A4E] shrink-0 mt-1" />
                      )}
                    </div>
                  );

                  if (isInteractive) {
                    return (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() =>
                          item.kind === 'session'
                            ? onOpenSession(item.id)
                            : onOpenJournalEntry(item.id)
                        }
                        className="w-full text-left hover:bg-[#F4ECE2]/60 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                      >
                        {content}
                      </button>
                    );
                  }

                  return (
                    <div key={`${item.kind}-${item.id}`} className="px-2 -mx-2">
                      {content}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
