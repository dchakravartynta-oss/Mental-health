import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  getAuthErrorMessage,
  isQuotaExceededError,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  addSessionMessage,
  createCheckin,
  createJournalEntry,
  createSession,
  deleteJournalEntry,
  deleteSession,
  ensureUserProfile,
  listCheckins,
  listJournalEntries,
  listSessionMessages,
  listSessions,
  saveSessionRecap,
  updateJournalEntry,
  updateSessionMood,
  updateSessionTitle,
} from './lib/db';
import { streamSupportiveReply, summarizeSession } from './lib/api';
import type {
  CheckinActivityType,
  GroundingCheckin,
  JournalEntry,
  JournalMood,
  SessionMessage,
  SessionMood,
  TherapySession,
  WorkspaceView,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WelcomeView } from './components/WelcomeView';
import { StudioSidebar } from './components/StudioSidebar';
import { ChatView } from './components/ChatView';
import { GroundingView } from './components/GroundingView';
import { JournalView } from './components/JournalView';
import { HistoryView } from './components/HistoryView';
import { SupportDrawer } from './components/SupportDrawer';

function HearthApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<WorkspaceView>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const [sessions, setSessions] = useState<TherapySession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [loadingJournal, setLoadingJournal] = useState(false);
  const [journalDraft, setJournalDraft] = useState<{
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
    linkedSessionId?: string;
  } | null>(null);
  const [focusEntryId, setFocusEntryId] = useState<string | null>(null);

  const [checkins, setCheckins] = useState<GroundingCheckin[]>([]);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingSupport, setStreamingSupport] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const lastUserAttemptRef = useRef<{ text: string; mood: SessionMood } | null>(null);
  const skipFetchSessionIdRef = useRef<string | null>(null);

  const [summarizing, setSummarizing] = useState(false);
  const [suggestedJournalPrompt, setSuggestedJournalPrompt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const loadWorkspaceData = useCallback(async (currentUser: User) => {
    setLoadingJournal(true);
    try {
      const [sessList, jrnList, chkList] = await Promise.all([
        listSessions(currentUser.uid),
        listJournalEntries(currentUser.uid),
        listCheckins(currentUser.uid),
        ensureUserProfile(currentUser).catch((err) => {
          console.error('Profile sync skipped:', err);
        }),
      ]);
      setSessions(sessList);
      setJournalEntries(jrnList);
      setCheckins(chkList);
      if (sessList.length > 0) {
        setActiveSessionId(sessList[0].id);
      } else {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (error) {
      if (isQuotaExceededError(error)) {
        showToast('Cloud storage quota reached for today.');
      } else {
        showToast('Could not load saved history right now.');
      }
    } finally {
      setLoadingJournal(false);
    }
  }, [showToast]);

  useEffect(() => {
    // Safety fallback so a slow/blocked IndexedDB check inside an iframe never traps users on splash
    const fallbackTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 1800);

    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        window.clearTimeout(fallbackTimer);
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          setSigningIn(false);
          setAuthError(null);
          void loadWorkspaceData(nextUser);
        } else {
          setSessions([]);
          setActiveSessionId(null);
          setMessages([]);
          setJournalEntries([]);
          setCheckins([]);
        }
      },
      (err) => {
        window.clearTimeout(fallbackTimer);
        console.error('Auth state error:', err);
        setAuthReady(true);
        setAuthError(getAuthErrorMessage(err));
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [loadWorkspaceData]);

  // Fetch messages when active session changes
  useEffect(() => {
    if (!user || !activeSessionId) {
      setMessages([]);
      return;
    }
    if (skipFetchSessionIdRef.current === activeSessionId) {
      skipFetchSessionIdRef.current = null;
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    setChatError(null);
    listSessionMessages(user.uid, activeSessionId)
      .then((list) => {
        if (!cancelled) {
          const seen = new Set<string>();
          setMessages(
            list.filter((m) => {
              if (seen.has(m.id)) return false;
              seen.add(m.id);
              return true;
            })
          );
        }
      })
      .catch(() => {
        if (!cancelled) showToast('Could not open that conversation.');
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeSessionId, showToast]);

  const signInAttemptRef = useRef(0);

  const handleSignIn = async () => {
    const attemptId = ++signInAttemptRef.current;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (signInAttemptRef.current !== attemptId) return;
      console.error('Google sign-in error:', err);
      const msg = getAuthErrorMessage(err);
      if (msg) setAuthError(msg);
    } finally {
      if (signInAttemptRef.current === attemptId) {
        setSigningIn(false);
      }
    }
  };

  const handleCancelSignIn = () => {
    signInAttemptRef.current += 1;
    setSigningIn(false);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveView('chat');
  };

  const handleNewSession = () => {
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    setSuggestedJournalPrompt(null);
    setActiveView('chat');
  };

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    setSuggestedJournalPrompt(null);
    setActiveView('chat');
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!user) return;
    await deleteSession(user.uid, sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setMessages([]);
    }
    showToast('Conversation deleted.');
  };

  const handleUpdateMood = async (mood: SessionMood) => {
    if (!user || !activeSessionId) return;
    await updateSessionMood(user.uid, activeSessionId, mood);
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, entryMood: mood } : s))
    );
  };

  const handleRenameSession = async (title: string) => {
    if (!user || !activeSessionId) return;
    await updateSessionTitle(user.uid, activeSessionId, title);
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, title } : s))
    );
  };

  const handleSendMessage = async (text: string, mood: SessionMood = 'unset') => {
    if (!user || isStreaming) return;
    setChatError(null);
    lastUserAttemptRef.current = { text, mood };

    const historySnapshot = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const existingSession = activeSessionId
      ? sessions.find((s) => s.id === activeSessionId)
      : undefined;
    const currentMood = existingSession?.entryMood ?? mood;

    // Show user message and start listening indicator immediately (zero Firestore wait)
    const tempUserId = `temp_user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticUserMsg: SessionMessage = {
      id: tempUserId,
      role: 'user',
      content: text,
      supportSuggested: false,
      ownerId: user.uid,
      createdAt: new Date(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setIsStreaming(true);
    setStreamingText('');
    setStreamingSupport(false);

    // Ensure session exists and persist user message in parallel with AI streaming
    const persistUserPromise = (async (): Promise<string> => {
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        const autoTitle = text.length > 46 ? `${text.slice(0, 46).trim()}…` : text;
        const created = await createSession(user.uid, mood, autoTitle);
        targetSessionId = created.id;
        skipFetchSessionIdRef.current = created.id;
        setSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
        setActiveSessionId(created.id);
      }

      const savedUserMsg = await addSessionMessage(user.uid, targetSessionId, 'user', text, false);
      setMessages((prev) => {
        if (prev.some((m) => m.id === tempUserId)) {
          return prev
            .filter((m) => m.id !== savedUserMsg.id)
            .map((m) => (m.id === tempUserId ? savedUserMsg : m));
        }
        return prev.some((m) => m.id === savedUserMsg.id) ? prev : [...prev, savedUserMsg];
      });
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? { ...s, messageCount: s.messageCount + 1, updatedAt: new Date() }
            : s
        )
      );
      return targetSessionId;
    })();
    persistUserPromise.catch(() => {});

    let accumulated = '';
    let flaggedSupport = false;
    let streamError: string | null = null;

    try {
      await streamSupportiveReply(
        {
          message: text,
          history: historySnapshot,
          entryMood: currentMood,
        },
        {
          onMeta: (meta) => {
            if (meta.supportSuggested) {
              flaggedSupport = true;
              setStreamingSupport(true);
            }
          },
          onDelta: (delta) => {
            accumulated += delta;
            setStreamingText(accumulated);
          },
          onDone: (info) => {
            flaggedSupport = flaggedSupport || info.supportSuggested;
          },
          onError: (errMsg) => {
            streamError = errMsg;
            setChatError(errMsg);
          },
        }
      );

      // Show assistant reply immediately upon stream completion
      const tempAssistantId = `temp_asst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (accumulated.trim()) {
        setMessages((prev) => [
          ...prev,
          {
            id: tempAssistantId,
            role: 'assistant',
            content: accumulated,
            supportSuggested: flaggedSupport,
            ownerId: user.uid,
            createdAt: new Date(),
          },
        ]);
      }

      setIsStreaming(false);
      setStreamingText('');
      setStreamingSupport(false);

      // Wait for background user/session save, then persist assistant reply
      const targetSessionId = await persistUserPromise;
      if (accumulated.trim()) {
        const savedAssistantMsg = await addSessionMessage(
          user.uid,
          targetSessionId,
          'assistant',
          accumulated,
          flaggedSupport
        );
        setMessages((prev) => {
          if (prev.some((m) => m.id === tempAssistantId)) {
            return prev
              .filter((m) => m.id !== savedAssistantMsg.id)
              .map((m) => (m.id === tempAssistantId ? savedAssistantMsg : m));
          }
          return prev.some((m) => m.id === savedAssistantMsg.id)
            ? prev
            : [...prev, savedAssistantMsg];
        });
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? { ...s, messageCount: s.messageCount + 1, updatedAt: new Date() }
              : s
          )
        );
      } else if (streamError) {
        setChatError(streamError);
      }
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setChatError('Daily cloud storage limit reached. Quota resets at midnight Pacific.');
      } else {
        setChatError('Something interrupted that reply. Please try sending again.');
      }
      setIsStreaming(false);
      setStreamingText('');
      setStreamingSupport(false);
    }
  };

  const handleRetryLast = () => {
    const attempt = lastUserAttemptRef.current;
    if (!attempt) return;
    void handleSendMessage(attempt.text, attempt.mood);
  };

  const handleSummarize = async () => {
    if (!user || !activeSessionId || messages.length < 2) return;
    setSummarizing(true);
    try {
      const recap = await summarizeSession(
        messages.map((m) => ({ role: m.role, content: m.content }))
      );
      await saveSessionRecap(user.uid, activeSessionId, {
        title: recap.title,
        summary: recap.summary,
        gentleTakeaway: recap.gentleTakeaway,
      });
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                title: recap.title,
                summary: recap.summary,
                gentleTakeaway: recap.gentleTakeaway,
                updatedAt: new Date(),
              }
            : s
        )
      );
      setSuggestedJournalPrompt(recap.journalPrompt || null);
      showToast('Session reflection saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not summarize right now.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleSaveToJournal = (draft: {
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
    linkedSessionId?: string;
  }) => {
    setJournalDraft(draft);
    setActiveView('journal');
  };

  const handleCreateJournal = async (draft: {
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
    linkedSessionId?: string;
  }) => {
    if (!user) throw new Error('Not signed in');
    const created = await createJournalEntry(user.uid, draft);
    setJournalEntries((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateJournal = async (
    id: string,
    draft: { title: string; content: string; mood: JournalMood; promptUsed?: string }
  ) => {
    if (!user) return;
    await updateJournalEntry(user.uid, id, draft);
    setJournalEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...draft, updatedAt: new Date() } : e))
    );
  };

  const handleDeleteJournal = async (id: string) => {
    if (!user) return;
    await deleteJournalEntry(user.uid, id);
    setJournalEntries((prev) => prev.filter((e) => e.id !== id));
    showToast('Journal entry deleted.');
  };

  const handleSaveCheckin = async (input: {
    activityType: CheckinActivityType;
    detail: string;
    moodAfter: JournalMood;
    note?: string;
  }) => {
    if (!user) return;
    const saved = await createCheckin(user.uid, input);
    setCheckins((prev) => [saved, ...prev]);
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF5EF] flex items-center justify-center">
        <div className="font-display text-2xl text-[#6E5A4E]">Hearth</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <WelcomeView
          onSignIn={handleSignIn}
          onCancelSignIn={handleCancelSignIn}
          onOpenSupport={() => setSupportOpen(true)}
          authError={authError}
          signingIn={signingIn}
        />
        <SupportDrawer open={supportOpen} onClose={() => setSupportOpen(false)} />
      </>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#FAF5EF] text-[#2E231D]">
      <StudioSidebar
        user={user}
        activeView={activeView}
        onSelectView={setActiveView}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        onOpenSupport={() => setSupportOpen(true)}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1 min-w-0 h-full overflow-hidden">
        {activeView === 'chat' && (
          <ChatView
            session={activeSession}
            messages={messages}
            loadingMessages={loadingMessages}
            streamingText={streamingText}
            streamingSupport={streamingSupport}
            isStreaming={isStreaming}
            chatError={chatError}
            onRetryLast={handleRetryLast}
            onSendMessage={handleSendMessage}
            onUpdateMood={handleUpdateMood}
            onRenameSession={handleRenameSession}
            onSummarizeSession={handleSummarize}
            summarizing={summarizing}
            onSaveToJournal={handleSaveToJournal}
            onOpenGrounding={() => setActiveView('grounding')}
            onOpenSupport={() => setSupportOpen(true)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            suggestedJournalPrompt={suggestedJournalPrompt}
          />
        )}

        {activeView === 'grounding' && (
          <GroundingView
            onSaveCheckin={handleSaveCheckin}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}

        {activeView === 'journal' && (
          <JournalView
            entries={journalEntries}
            loading={loadingJournal}
            initialDraft={journalDraft}
            onClearInitialDraft={() => setJournalDraft(null)}
            onCreateEntry={handleCreateJournal}
            onUpdateEntry={handleUpdateJournal}
            onDeleteEntry={handleDeleteJournal}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            focusEntryId={focusEntryId}
            onClearFocusEntry={() => setFocusEntryId(null)}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            sessions={sessions}
            journalEntries={journalEntries}
            checkins={checkins}
            onOpenSession={(id) => {
              setActiveSessionId(id);
              setActiveView('chat');
            }}
            onOpenJournalEntry={(id) => {
              setFocusEntryId(id);
              setActiveView('journal');
            }}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}
      </main>

      <SupportDrawer open={supportOpen} onClose={() => setSupportOpen(false)} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#2E231D] text-[#FAF5EF] text-xs font-medium shadow-md animate-settle"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HearthApp />
    </ErrorBoundary>
  );
}
