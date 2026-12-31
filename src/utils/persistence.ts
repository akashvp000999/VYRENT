/**
 * Browser persistence helpers:
 * - Requests persistent storage quota so the browser does not evict IndexedDB/localStorage.
 * - Saves unsaved Add Person drafts immediately so closing/killing the app never loses edits.
 */

import { deleteFileBlob, getFileBlob, putFileBlob } from './fileStore';

const PERSON_DRAFT_KEY = 'data_vault_person_draft_v1';
const DRAFT_AVATAR_BLOB_KEY = 'draft:person:avatar';
const INLINE_DRAFT_AVATAR_MAX = 200_000;

export interface PersonFormDraft {
  name: string;
  role: string;
  location: string;
  phone: string;
  whatsapp: string;
  instagram: string;
  email: string;
  dateOfBirth: string;
  upcomingDate: string;
  school: string;
  college: string;
  relationWithMe: string;
  categoryId: string;
  notes: string;
  isFavourite: boolean;
  avatarBase64: string | null;
  whatsappTouched: boolean;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted()
          : false;
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported storage API errors
  }
  return false;
}

export function savePersonDraft(draft: PersonFormDraft): void {
  try {
    // Always store draft DP in IndexedDB so big photos survive closing/killing the app
    if (draft.avatarBase64) {
      void putFileBlob(DRAFT_AVATAR_BLOB_KEY, draft.avatarBase64);
    } else {
      void deleteFileBlob(DRAFT_AVATAR_BLOB_KEY);
    }
    const leanDraft: PersonFormDraft = {
      ...draft,
      avatarBase64:
        draft.avatarBase64 &&
        draft.avatarBase64.length <= INLINE_DRAFT_AVATAR_MAX
          ? draft.avatarBase64
          : null,
    };
    localStorage.setItem(PERSON_DRAFT_KEY, JSON.stringify(leanDraft));
  } catch {
    // Fallback without inline avatar if localStorage is full
    try {
      localStorage.setItem(
        PERSON_DRAFT_KEY,
        JSON.stringify({ ...draft, avatarBase64: null })
      );
    } catch {
      // Ignore unrecoverable quota error
    }
  }
}

export async function loadPersonDraftAvatar(): Promise<string | null> {
  return getFileBlob(DRAFT_AVATAR_BLOB_KEY);
}

export function loadPersonDraft(): PersonFormDraft | null {
  try {
    const raw = localStorage.getItem(PERSON_DRAFT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PersonFormDraft>;
    if (!p || typeof p !== 'object') return null;
    const hasContent = Boolean(
      p.name ||
        p.role ||
        p.location ||
        p.phone ||
        p.whatsapp ||
        p.instagram ||
        p.email ||
        p.dateOfBirth ||
        p.upcomingDate ||
        p.school ||
        p.college ||
        p.relationWithMe ||
        p.notes ||
        p.avatarBase64
    );
    if (!hasContent) return null;
    return {
      name: typeof p.name === 'string' ? p.name : '',
      role: typeof p.role === 'string' ? p.role : '',
      location: typeof p.location === 'string' ? p.location : '',
      phone: typeof p.phone === 'string' ? p.phone : '',
      whatsapp: typeof p.whatsapp === 'string' ? p.whatsapp : '',
      instagram: typeof p.instagram === 'string' ? p.instagram : '',
      email: typeof p.email === 'string' ? p.email : '',
      dateOfBirth: typeof p.dateOfBirth === 'string' ? p.dateOfBirth : '',
      upcomingDate: typeof p.upcomingDate === 'string' ? p.upcomingDate : '',
      school: typeof p.school === 'string' ? p.school : '',
      college: typeof p.college === 'string' ? p.college : '',
      relationWithMe:
        typeof p.relationWithMe === 'string' ? p.relationWithMe : '',
      categoryId: typeof p.categoryId === 'string' ? p.categoryId : '',
      notes: typeof p.notes === 'string' ? p.notes : '',
      isFavourite: Boolean(p.isFavourite),
      avatarBase64: typeof p.avatarBase64 === 'string' ? p.avatarBase64 : null,
      whatsappTouched: Boolean(p.whatsappTouched),
    };
  } catch {
    return null;
  }
}

export function clearPersonDraft(): void {
  try {
    localStorage.removeItem(PERSON_DRAFT_KEY);
    void deleteFileBlob(DRAFT_AVATAR_BLOB_KEY);
  } catch {
    // Ignore errors
  }
}
