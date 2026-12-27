import type { Timestamp } from 'firebase/firestore';

export type SessionMood =
  | 'heavy'
  | 'anxious'
  | 'tired'
  | 'restless'
  | 'okay'
  | 'grateful'
  | 'unset';

export type JournalMood =
  | 'heavy'
  | 'anxious'
  | 'tired'
  | 'restless'
  | 'okay'
  | 'grateful'
  | 'calm'
  | 'hopeful'
  | 'unset';

export type CheckinActivityType = 'breathing' | 'sensory' | 'body_scan' | 'mood';

export interface UserProfile {
  displayName: string;
  email: string;
  photoUrl?: string;
  ownerId: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface TherapySession {
  id: string;
  title: string;
  entryMood: SessionMood;
  summary?: string;
  gentleTakeaway?: string;
  messageCount: number;
  ownerId: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface SessionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  supportSuggested: boolean;
  ownerId: string;
  createdAt?: Timestamp | Date | null;
}

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  mood: JournalMood;
  promptUsed?: string;
  linkedSessionId?: string;
  ownerId: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface GroundingCheckin {
  id: string;
  activityType: CheckinActivityType;
  detail: string;
  moodAfter: JournalMood;
  note?: string;
  ownerId: string;
  createdAt?: Timestamp | Date | null;
}

export type WorkspaceView = 'chat' | 'grounding' | 'journal' | 'history';

export const SESSION_MOOD_OPTIONS: Array<{ value: Exclude<SessionMood, 'unset'>; label: string }> = [
  { value: 'heavy', label: 'Heavy' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'tired', label: 'Tired' },
  { value: 'restless', label: 'Restless' },
  { value: 'okay', label: 'Okay' },
  { value: 'grateful', label: 'Grateful' },
];

export const JOURNAL_MOOD_OPTIONS: Array<{ value: Exclude<JournalMood, 'unset'>; label: string }> = [
  { value: 'calm', label: 'Calm' },
  { value: 'hopeful', label: 'Hopeful' },
  { value: 'grateful', label: 'Grateful' },
  { value: 'okay', label: 'Okay' },
  { value: 'tired', label: 'Tired' },
  { value: 'restless', label: 'Restless' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'heavy', label: 'Heavy' },
];

export const MOOD_LABELS: Record<JournalMood, string> = {
  heavy: 'Heavy',
  anxious: 'Anxious',
  tired: 'Tired',
  restless: 'Restless',
  okay: 'Okay',
  grateful: 'Grateful',
  calm: 'Calm',
  hopeful: 'Hopeful',
  unset: 'Unmarked',
};

export interface BreathingPattern {
  id: string;
  name: string;
  subtitle: string;
  phases: Array<{
    label: 'Inhale' | 'Hold' | 'Exhale' | 'Rest';
    seconds: number;
    targetScale: number;
  }>;
}

export const BREATHING_PATTERNS: BreathingPattern[] = [
  {
    id: 'box',
    name: 'Box breathing',
    subtitle: 'Four steady counts to bring your nervous system back to center.',
    phases: [
      { label: 'Inhale', seconds: 4, targetScale: 1.0 },
      { label: 'Hold', seconds: 4, targetScale: 1.0 },
      { label: 'Exhale', seconds: 4, targetScale: 0.52 },
      { label: 'Rest', seconds: 4, targetScale: 0.52 },
    ],
  },
  {
    id: '4-7-8',
    name: '4-7-8 settle',
    subtitle: 'A long exhale that invites tension to loosen before rest or sleep.',
    phases: [
      { label: 'Inhale', seconds: 4, targetScale: 1.0 },
      { label: 'Hold', seconds: 7, targetScale: 1.0 },
      { label: 'Exhale', seconds: 8, targetScale: 0.52 },
    ],
  },
  {
    id: 'soft-sigh',
    name: 'Soft sigh',
    subtitle: 'Simple unhurried rhythm for moments that feel slightly tight.',
    phases: [
      { label: 'Inhale', seconds: 4, targetScale: 1.0 },
      { label: 'Exhale', seconds: 6, targetScale: 0.52 },
    ],
  },
];

export const FALLBACK_PROMPTS = [
  'What has been taking up the most quiet space in your mind today?',
  'Where in your body do you notice yourself holding the weight of this week?',
  'If you could set one expectation down for the rest of the evening, what would it be?',
  'What small moment today felt gentler or easier than you expected?',
  'What would you say to a close friend carrying exactly what you are carrying right now?',
];

export const CRISIS_RESOURCES = [
  {
    region: 'United States & Canada',
    name: '988 Suicide & Crisis Lifeline',
    contact: '988',
    detail: 'Free, confidential call or text, 24 hours a day.',
    copyValue: '988',
    link: 'https://988lifeline.org',
  },
  {
    region: 'United States',
    name: 'Crisis Text Line',
    contact: 'Text HOME to 741741',
    detail: 'Free 24/7 support by text with a trained crisis counselor.',
    copyValue: '741741',
    link: 'https://www.crisistextline.org',
  },
  {
    region: 'United Kingdom',
    name: 'Samaritans',
    contact: '116 123',
    detail: 'Free listening support any hour of the day or night.',
    copyValue: '116 123',
    link: 'https://www.samaritans.org',
  },
  {
    region: 'Australia',
    name: 'Lifeline',
    contact: '13 11 14',
    detail: '24/7 crisis support and suicide prevention services.',
    copyValue: '13 11 14',
    link: 'https://www.lifeline.org.au',
  },
  {
    region: 'Worldwide',
    name: 'Find A Helpline',
    contact: 'findahelpline.com',
    detail: 'Directory of free, confidential helplines in your country.',
    copyValue: 'https://findahelpline.com',
    link: 'https://findahelpline.com',
  },
];

// Blueprint validation constants (mirrored verbatim from firebase-blueprint.json)
export const LIMITS = {
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 200,
  PHOTO_URL_MAX: 500,
  SESSION_TITLE_MAX: 120,
  SESSION_SUMMARY_MAX: 1200,
  TAKEAWAY_MAX: 500,
  MESSAGE_MAX: 8000,
  JOURNAL_TITLE_MAX: 140,
  JOURNAL_CONTENT_MAX: 15000,
  PROMPT_MAX: 400,
  CHECKIN_DETAIL_MAX: 120,
  CHECKIN_NOTE_MAX: 1200,
  ID_MAX: 128,
} as const;

export const STUDIO_IMAGES = {
  heroNook: '/src/assets/images/hero_studio_nook_1798377437100.jpg',
  journalFlatlay: '/src/assets/images/journal_tea_flatlay_1798377437279.jpg',
  groundingShadow: '/src/assets/images/grounding_leaf_shadow_1798377438319.jpg',
} as const;

export function formatRelativeDate(value: Timestamp | Date | null | undefined): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : new Date();
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return 'Yesterday';
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatFullDate(value: Timestamp | Date | null | undefined): string {
  if (!value) return 'Today';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : new Date();
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime(value: Timestamp | Date | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : new Date();
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
