import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  LIMITS,
  type CheckinActivityType,
  type GroundingCheckin,
  type JournalEntry,
  type JournalMood,
  type SessionMessage,
  type SessionMood,
  type TherapySession,
} from './types';

function createDocId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${random}`.slice(0, LIMITS.ID_MAX);
}

function clampText(text: string, max: number): string {
  return text.trim().slice(0, max);
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const syncKey = `hearth_profile_synced_${user.uid}`;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(syncKey) === '1') {
      return;
    }
  } catch {
    // Ignore storage access errors
  }

  const ref = doc(db, 'users', user.uid);
  const displayName = clampText(user.displayName || user.email?.split('@')[0] || 'Friend', LIMITS.DISPLAY_NAME_MAX);
  const email = clampText(user.email || '', LIMITS.EMAIL_MAX);
  const photoUrl = user.photoURL ? user.photoURL.slice(0, LIMITS.PHOTO_URL_MAX) : undefined;

  if (!email) return;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        displayName,
        email,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) payload.photoUrl = photoUrl;
      await setDoc(ref, payload);
    } else {
      const payload: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) payload.photoUrl = photoUrl;
      await updateDoc(ref, payload);
    }
    try {
      sessionStorage.setItem(syncKey, '1');
    } catch {
      // Ignore storage access errors
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listSessions(uid: string): Promise<TherapySession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TherapySession, 'id'>),
      }))
      .sort((a, b) => toMs(b.updatedAt || b.createdAt) - toMs(a.updatedAt || a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function toMs(val: TherapySession['createdAt']): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val.toDate === 'function') return val.toDate().getTime();
  return 0;
}

export async function createSession(
  uid: string,
  entryMood: SessionMood = 'unset',
  title = 'New conversation'
): Promise<TherapySession> {
  const sessionId = createDocId('sess');
  const path = `users/${uid}/sessions/${sessionId}`;
  const cleanTitle = clampText(title, LIMITS.SESSION_TITLE_MAX) || 'New conversation';

  try {
    await setDoc(doc(db, path), {
      title: cleanTitle,
      entryMood,
      messageCount: 0,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: sessionId,
      title: cleanTitle,
      entryMood,
      messageCount: 0,
      ownerId: uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionTitle(uid: string, sessionId: string, title: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  const cleanTitle = clampText(title, LIMITS.SESSION_TITLE_MAX);
  if (!cleanTitle) return;
  try {
    await updateDoc(doc(db, path), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSessionMood(uid: string, sessionId: string, entryMood: SessionMood): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, path), {
      entryMood,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSessionRecap(
  uid: string,
  sessionId: string,
  recap: { title: string; summary: string; gentleTakeaway: string }
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, path), {
      title: clampText(recap.title, LIMITS.SESSION_TITLE_MAX) || 'Quiet Reflection',
      summary: clampText(recap.summary, LIMITS.SESSION_SUMMARY_MAX),
      gentleTakeaway: clampText(recap.gentleTakeaway, LIMITS.TAKEAWAY_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSessionMessages(uid: string, sessionId: string): Promise<SessionMessage[]> {
  const path = `users/${uid}/sessions/${sessionId}/messages`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SessionMessage, 'id'>),
      }))
      .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addSessionMessage(
  uid: string,
  sessionId: string,
  role: 'user' | 'assistant',
  content: string,
  supportSuggested = false
): Promise<SessionMessage> {
  const messageId = createDocId('msg');
  const msgPath = `users/${uid}/sessions/${sessionId}/messages/${messageId}`;
  const sessionPath = `users/${uid}/sessions/${sessionId}`;
  const cleanContent = clampText(content, LIMITS.MESSAGE_MAX);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, msgPath), {
      role,
      content: cleanContent,
      supportSuggested,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, sessionPath), {
      messageCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: messageId,
      role,
      content: cleanContent,
      supportSuggested,
      ownerId: uid,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, msgPath);
  }
}

export async function deleteSession(uid: string, sessionId: string): Promise<void> {
  const messagesPath = `users/${uid}/sessions/${sessionId}/messages`;
  const sessionPath = `users/${uid}/sessions/${sessionId}`;
  try {
    const q = query(collection(db, messagesPath), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, sessionPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, sessionPath);
  }
}

export async function listJournalEntries(uid: string): Promise<JournalEntry[]> {
  const path = `users/${uid}/journal`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<JournalEntry, 'id'>),
      }))
      .sort((a, b) => toMs(b.updatedAt || b.createdAt) - toMs(a.updatedAt || a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createJournalEntry(
  uid: string,
  input: {
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
    linkedSessionId?: string;
  }
): Promise<JournalEntry> {
  const entryId = createDocId('jrn');
  const path = `users/${uid}/journal/${entryId}`;
  const title = clampText(input.title, LIMITS.JOURNAL_TITLE_MAX) || 'Untitled reflection';
  const content = clampText(input.content, LIMITS.JOURNAL_CONTENT_MAX);

  const payload: Record<string, unknown> = {
    title,
    content,
    mood: input.mood,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.promptUsed && input.promptUsed.trim()) {
    payload.promptUsed = clampText(input.promptUsed, LIMITS.PROMPT_MAX);
  }
  if (input.linkedSessionId && /^[a-zA-Z0-9_-]{1,128}$/.test(input.linkedSessionId)) {
    payload.linkedSessionId = input.linkedSessionId;
  }

  try {
    await setDoc(doc(db, path), payload);
    return {
      id: entryId,
      title,
      content,
      mood: input.mood,
      promptUsed: payload.promptUsed as string | undefined,
      linkedSessionId: payload.linkedSessionId as string | undefined,
      ownerId: uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJournalEntry(
  uid: string,
  entryId: string,
  input: {
    title: string;
    content: string;
    mood: JournalMood;
    promptUsed?: string;
  }
): Promise<void> {
  const path = `users/${uid}/journal/${entryId}`;
  const payload: Record<string, unknown> = {
    title: clampText(input.title, LIMITS.JOURNAL_TITLE_MAX) || 'Untitled reflection',
    content: clampText(input.content, LIMITS.JOURNAL_CONTENT_MAX),
    mood: input.mood,
    updatedAt: serverTimestamp(),
  };
  if (input.promptUsed && input.promptUsed.trim()) {
    payload.promptUsed = clampText(input.promptUsed, LIMITS.PROMPT_MAX);
  }

  try {
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJournalEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/journal/${entryId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCheckins(uid: string): Promise<GroundingCheckin[]> {
  const path = `users/${uid}/checkins`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GroundingCheckin, 'id'>),
      }))
      .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCheckin(
  uid: string,
  input: {
    activityType: CheckinActivityType;
    detail: string;
    moodAfter: JournalMood;
    note?: string;
  }
): Promise<GroundingCheckin> {
  const checkinId = createDocId('chk');
  const path = `users/${uid}/checkins/${checkinId}`;
  const detail = clampText(input.detail, LIMITS.CHECKIN_DETAIL_MAX);
  const payload: Record<string, unknown> = {
    activityType: input.activityType,
    detail,
    moodAfter: input.moodAfter,
    ownerId: uid,
    createdAt: serverTimestamp(),
  };
  if (input.note && input.note.trim()) {
    payload.note = clampText(input.note, LIMITS.CHECKIN_NOTE_MAX);
  }

  try {
    await setDoc(doc(db, path), payload);
    return {
      id: checkinId,
      activityType: input.activityType,
      detail,
      moodAfter: input.moodAfter,
      note: payload.note as string | undefined,
      ownerId: uid,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCheckin(uid: string, checkinId: string): Promise<void> {
  const path = `users/${uid}/checkins/${checkinId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
