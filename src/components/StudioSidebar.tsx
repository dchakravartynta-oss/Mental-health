import { useState } from 'react';
import {
  MessageCircle,
  Wind,
  BookOpen,
  Clock,
  Plus,
  HeartHandshake,
  LogOut,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatRelativeDate, type TherapySession, type WorkspaceView } from '../lib/types';

interface StudioSidebarProps {
  user: User;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  sessions: TherapySession[];
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onOpenSupport: () => void;
  onSignOut: () => Promise<void>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function StudioSidebar({
  user,
  activeView,
  onSelectView,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onOpenSupport,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: StudioSidebarProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const navItems: Array<{ id: WorkspaceView; label: string; icon: typeof MessageCircle }> = [
    { id: 'chat', label: 'Listen', icon: MessageCircle },
    { id: 'grounding', label: 'Grounding', icon: Wind },
    { id: 'journal', label: 'Journal', icon: BookOpen },
    { id: 'history', label: 'History', icon: Clock },
  ];

  const handleConfirmDelete = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      await onDeleteSession(sessionId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#F4ECE2] border-r border-[#E3D5C5] w-[264px] select-none">
      {/* Brand header */}
      <div className="px-5 h-16 flex items-center justify-between border-b border-[#E3D5C5] shrink-0">
        <span className="font-display text-2xl font-medium tracking-tight text-[#2E231D]">
          Hearth
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#EAE0D3] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary action */}
      <div className="px-4 pt-4 pb-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewSession();
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Session</span>
        </button>
      </div>

      {/* Workspace navigation */}
      <nav aria-label="Studio navigation" className="px-3 pb-3 space-y-0.5 shrink-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#FCF9F5] text-[#2E231D] font-medium border border-[#E3D5C5]'
                  : 'text-[#6E5A4E] hover:bg-[#ECE2D5] hover:text-[#2E231D] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Recent listening sessions */}
      <div className="flex-1 min-h-0 flex flex-col border-t border-[#E3D5C5]">
        <div className="px-5 pt-4 pb-2 text-xs text-[#6E5A4E]">Recent conversations</div>
        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
          {sessions.length === 0 ? (
            <p className="px-2 py-3 text-xs leading-relaxed text-[#6E5A4E]">
              Your conversations will appear here as you begin.
            </p>
          ) : (
            sessions.map((session) => {
              const isSelected = activeView === 'chat' && activeSessionId === session.id;
              const isConfirming = confirmDeleteId === session.id;
              return (
                <div
                  key={session.id}
                  className={`group rounded-lg transition-colors ${
                    isSelected ? 'bg-[#FCF9F5] border border-[#E3D5C5]' : 'hover:bg-[#ECE2D5] border border-transparent'
                  }`}
                >
                  {isConfirming ? (
                    <div className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#2E231D] truncate">Delete?</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(session.id)}
                          disabled={deletingId === session.id}
                          className="px-2 py-1 rounded bg-[#A63D33] text-white font-medium hover:bg-[#8E332A] disabled:opacity-60 cursor-pointer"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded text-[#6E5A4E] hover:bg-[#E3D5C5]/60 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(session.id);
                          onCloseMobile();
                        }}
                        className="flex-1 min-w-0 text-left px-3 py-2 cursor-pointer"
                      >
                        <div
                          className={`text-[13px] truncate ${
                            isSelected ? 'font-medium text-[#2E231D]' : 'text-[#2E231D]/90'
                          }`}
                        >
                          {session.title}
                        </div>
                        <div className="text-[11px] text-[#6E5A4E] tabular-nums mt-0.5 truncate">
                          {formatRelativeDate(session.updatedAt)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(session.id)}
                        aria-label={`Delete ${session.title}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 mr-1.5 w-7 h-7 rounded-md flex items-center justify-center text-[#6E5A4E] hover:text-[#A63D33] hover:bg-[#F6E4E1] transition-all cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer: Support Lines + User */}
      <div className="border-t border-[#E3D5C5] px-3 py-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSupport();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#B85D43] hover:bg-[#F1DFD7] transition-colors whitespace-nowrap cursor-pointer"
        >
          <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Support Lines</span>
        </button>

        <div className="flex items-center gap-2.5 px-2.5 pt-1">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account avatar'}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover border border-[#E3D5C5] shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-[#E3D5C5] text-[#2E231D] text-xs font-medium flex items-center justify-center shrink-0">
              {(user.displayName || user.email || 'H').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-[#2E231D] truncate">
              {user.displayName || 'Private Space'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label="Sign out"
            title="Sign out"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E5A4E] hover:bg-[#ECE2D5] hover:text-[#2E231D] transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block h-full shrink-0">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="absolute inset-0 bg-[#2E231D]/30 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
