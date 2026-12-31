import type {
  MediaFileItem,
  NoteItem,
  PersonProfile,
  SavedLinkItem,
  UserProfile,
} from '../types/vault';
import {
  deleteFileBlob,
  getAllFileBlobs,
  getFileBlob,
  putFileBlob,
} from './fileStore';
import {
  deserializeLinkItems,
  parsePeopleBackupJson,
  serializeLinkItems,
} from './linkParser';
import { deserializeNotes, serializeNotes } from './notesData';
import {
  loadCategories,
  loadFieldDefs,
  loadRelations,
  saveCategories,
  saveFieldDefs,
  saveRelations,
} from './peopleExtras';
import {
  parseFullVaultBackupJson,
  summarizeImportedBackup,
  type ParsedVaultBackup,
} from './vaultSearch';

export const PEOPLE_KEY = 'my_people_profiles_v1';
export const FILES_KEY = 'my_people_files_v1';
export const PROFILE_KEY = 'data_vault_profile_v1';
export const WANT_TO_BUY_KEY = 'want_to_buy_items_v1';
export const WEBSITE_KEY = 'website_items_v1';
export const NOTES_KEY = 'data_vault_notes_v1';
export const RATED_KEY = 'data_vault_rated_v1';
export const STARRED_KEY = 'data_vault_starred_v1';

export const SELF_PERSON_ID = 'self-you';
export const PROFILE_AVATAR_BLOB_KEY = 'profile:avatar';
export function personAvatarBlobKey(personId: string): string {
  return `avatar:${personId}`;
}
export function linkImageBlobKey(itemId: string): string {
  return `linkimg:${itemId}`;
}
export function noteDrawingBlobKey(noteId: string): string {
  return `noteimg:${noteId}`;
}
export function noteDrawingPageBlobKey(noteId: string, pageIndex: number): string {
  return `noteimg:${noteId}:p${pageIndex}`;
}

export function notifyVaultChanged(scope: string): void {
  if (typeof window === 'undefined') return;
  const emit = () => {
    try {
      window.dispatchEvent(
        new CustomEvent('vyrent:vault-changed', { detail: { scope, at: Date.now() } })
      );
    } catch {
      // Ignore environments without CustomEvent
    }
  };
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(emit);
  } else {
    setTimeout(emit, 0);
  }
}

const INLINE_PREVIEW_MAX_CHARS = 250_000;
const INLINE_AVATAR_MAX_CHARS = 180_000;

export function createDefaultYouPerson(profile?: UserProfile): PersonProfile {
  return {
    id: SELF_PERSON_ID,
    name: profile?.name?.trim() || 'YOU',
    role: '',
    location: '',
    relationWithMe: 'Me',
    isFavourite: false,
    updatedAt: new Date().toISOString(),
    upcomingDate: null,
    avatarBase64: profile?.imageDataUrl ?? null,
    customFields: [],
    entries: [],
    isDeleted: false,
    isSelf: true,
  };
}

export function ensureSelfPerson(
  people: PersonProfile[],
  profile?: UserProfile
): PersonProfile[] {
  const idx = people.findIndex(
    (p) => p.isSelf || p.id === SELF_PERSON_ID
  );
  if (idx === -1) {
    return [createDefaultYouPerson(profile), ...people];
  }
  const existing = people[idx];
  if (existing.isDeleted || !existing.isSelf) {
    const next = [...people];
    next[idx] = {
      ...existing,
      isDeleted: false,
      isSelf: true,
      relationWithMe: existing.relationWithMe || 'Me',
    };
    return next;
  }
  return people;
}

export function loadLinkItems(storageKey: string): SavedLinkItem[] {
  try {
    return deserializeLinkItems(localStorage.getItem(storageKey));
  } catch {
    return [];
  }
}

export async function hydrateLinkItems(
  storageKey: string
): Promise<SavedLinkItem[]> {
  const items = loadLinkItems(storageKey);
  if (items.length === 0) return items;
  const blobs = await getAllFileBlobs();
  return items.map((item) => {
    const stored = blobs[linkImageBlobKey(item.id)];
    if (stored && stored !== item.imageDataUrl) {
      return { ...item, imageDataUrl: stored };
    }
    return item;
  });
}

export function deleteLinkItemImage(itemId: string): void {
  void deleteFileBlob(linkImageBlobKey(itemId));
}

export function saveLinkItems(storageKey: string, items: SavedLinkItem[]): void {
  for (const item of items) {
    const key = linkImageBlobKey(item.id);
    if (
      typeof item.imageDataUrl === 'string' &&
      item.imageDataUrl.startsWith('data:')
    ) {
      void putFileBlob(key, item.imageDataUrl);
    } else if (item.imageDataUrl === null) {
      void deleteFileBlob(key);
    }
  }

  const compactItems = items.map((item) => ({
    ...item,
    imageDataUrl:
      item.imageDataUrl && item.imageDataUrl.length <= INLINE_AVATAR_MAX_CHARS
        ? item.imageDataUrl
        : null,
  }));

  try {
    localStorage.setItem(storageKey, serializeLinkItems(compactItems));
  } catch {
    try {
      const strippedItems = items.map((item) => ({
        ...item,
        imageDataUrl: null,
      }));
      localStorage.setItem(storageKey, serializeLinkItems(strippedItems));
    } catch {
      // Ignore unrecoverable quota error
    }
  }
  notifyVaultChanged(storageKey);
}

export function loadNotes(): NoteItem[] {
  try {
    return deserializeNotes(localStorage.getItem(NOTES_KEY));
  } catch {
    return [];
  }
}

export async function hydrateNotes(): Promise<NoteItem[]> {
  const notes = loadNotes();
  if (notes.length === 0) return notes;
  const blobs = await getAllFileBlobs();
  return notes.map((note) => {
    if (note.kind !== 'drawing') return note;
    const primary = blobs[noteDrawingBlobKey(note.id)] ?? note.drawingDataUrl ?? null;
    const basePages =
      note.drawingPages && note.drawingPages.length > 0
        ? note.drawingPages
        : [primary ?? ''];
    const hydratedPages = basePages.map((page, idx) => {
      const fromBlob =
        blobs[noteDrawingPageBlobKey(note.id, idx)] ??
        (idx === 0 ? blobs[noteDrawingBlobKey(note.id)] : undefined);
      return fromBlob || page || '';
    });
    return {
      ...note,
      drawingDataUrl: hydratedPages[0] || primary || null,
      drawingPages: hydratedPages,
    };
  });
}

export function deleteNoteDrawing(noteId: string, pageCount = 10): void {
  void deleteFileBlob(noteDrawingBlobKey(noteId));
  for (let i = 0; i < Math.max(pageCount, 10); i += 1) {
    void deleteFileBlob(noteDrawingPageBlobKey(noteId, i));
  }
}

export function saveNotes(notes: NoteItem[]): void {
  for (const note of notes) {
    if (note.kind !== 'drawing') continue;
    const key = noteDrawingBlobKey(note.id);
    const pages = note.drawingPages;
    if (pages && pages.length > 0) {
      pages.forEach((pageUrl, idx) => {
        const pKey = noteDrawingPageBlobKey(note.id, idx);
        if (typeof pageUrl === 'string' && pageUrl.startsWith('data:')) {
          void putFileBlob(pKey, pageUrl);
        } else if (!pageUrl) {
          void deleteFileBlob(pKey);
        }
      });
      const firstPage = pages[0];
      if (typeof firstPage === 'string' && firstPage.startsWith('data:')) {
        void putFileBlob(key, firstPage);
      } else if (!firstPage && !note.drawingDataUrl) {
        void deleteFileBlob(key);
      }
    } else if (
      typeof note.drawingDataUrl === 'string' &&
      note.drawingDataUrl.startsWith('data:')
    ) {
      void putFileBlob(key, note.drawingDataUrl);
      void putFileBlob(noteDrawingPageBlobKey(note.id, 0), note.drawingDataUrl);
    } else if (note.drawingDataUrl === null) {
      void deleteFileBlob(key);
    }
  }

  const compactNotes = notes.map((note) => {
    if (note.kind !== 'drawing') return note;
    const pageCount = note.drawingPages?.length ?? 1;
    const compactPages = note.drawingPages
      ? note.drawingPages.map((p) =>
          p && p.length <= INLINE_AVATAR_MAX_CHARS && pageCount === 1 ? p : ''
        )
      : undefined;
    return {
      ...note,
      drawingDataUrl:
        note.drawingDataUrl &&
        note.drawingDataUrl.length <= INLINE_AVATAR_MAX_CHARS
          ? note.drawingDataUrl
          : null,
      drawingPages: compactPages,
    };
  });

  try {
    localStorage.setItem(NOTES_KEY, serializeNotes(compactNotes));
  } catch {
    try {
      const strippedNotes = notes.map((note) => ({
        ...note,
        drawingDataUrl: null,
        drawingPages: note.drawingPages
          ? note.drawingPages.map(() => '')
          : undefined,
      }));
      localStorage.setItem(NOTES_KEY, serializeNotes(strippedNotes));
    } catch {
      // Ignore unrecoverable quota error
    }
  }
  notifyVaultChanged(NOTES_KEY);
}

export function loadPeopleData(): {
  people: PersonProfile[];
  files: MediaFileItem[];
} {
  try {
    const rawPeople = localStorage.getItem(PEOPLE_KEY);
    const rawFiles = localStorage.getItem(FILES_KEY);
    const profile = loadUserProfile();
    if (!rawPeople && !rawFiles) {
      return { people: ensureSelfPerson([], profile), files: [] };
    }
    const parsed = parsePeopleBackupJson(
      JSON.stringify({
        people: rawPeople ? JSON.parse(rawPeople) : [],
        files: rawFiles ? JSON.parse(rawFiles) : [],
      })
    );
    const basePeople = parsed?.people ?? [];
    return {
      people: ensureSelfPerson(basePeople, profile),
      files: parsed?.files ?? [],
    };
  } catch {
    return { people: ensureSelfPerson([], loadUserProfile()), files: [] };
  }
}

/**
 * Hydrates full-resolution avatars & file previews from IndexedDB so photos
 * never disappear even when they exceed the ~5MB localStorage quota.
 */
export async function hydratePeopleAndFiles(
  people: PersonProfile[],
  files: MediaFileItem[]
): Promise<{ people: PersonProfile[]; files: MediaFileItem[] }> {
  const blobs = await getAllFileBlobs();
  const nextPeople = people.map((p) => {
    const stored = blobs[personAvatarBlobKey(p.id)];
    if (stored && stored !== p.avatarBase64) {
      return { ...p, avatarBase64: stored };
    }
    return p;
  });
  const nextFiles = files.map((f) => {
    const stored = blobs[f.id];
    if (!stored) return f;
    return {
      ...f,
      dataBase64: stored,
      previewBase64:
        f.previewBase64 ??
        (f.category === 'photo' || f.category === 'audio' ? stored : null),
    };
  });
  return { people: nextPeople, files: nextFiles };
}

export function savePeopleData(
  people: PersonProfile[],
  files: MediaFileItem[]
): void {
  const ensured = ensureSelfPerson(people);

  // Persist every person's DP in IndexedDB so large images NEVER silently vanish
  for (const p of ensured) {
    const key = personAvatarBlobKey(p.id);
    if (typeof p.avatarBase64 === 'string' && p.avatarBase64.startsWith('data:')) {
      void putFileBlob(key, p.avatarBase64);
    } else if (p.avatarBase64 === null) {
      void deleteFileBlob(key);
    }
  }

  // Persist file blobs in IndexedDB whenever present inline
  for (const f of files) {
    const payload = f.dataBase64 ?? f.previewBase64;
    if (typeof payload === 'string' && payload.startsWith('data:')) {
      void putFileBlob(f.id, payload);
    }
  }

  const compactPeople = ensured.map((p) => ({
    ...p,
    avatarBase64:
      p.avatarBase64 && p.avatarBase64.length <= INLINE_AVATAR_MAX_CHARS
        ? p.avatarBase64
        : null,
  }));

  try {
    localStorage.setItem(PEOPLE_KEY, JSON.stringify(compactPeople));
  } catch {
    // Retry without ANY inline avatars so text/metadata always saves in localStorage
    // while full avatars remain safely stored in IndexedDB.
    try {
      const textOnlyPeople = ensured.map((p) => ({ ...p, avatarBase64: null }));
      localStorage.setItem(PEOPLE_KEY, JSON.stringify(textOnlyPeople));
    } catch {
      // Ignore unrecoverable quota error
    }
  }

  const compactFiles = files.map((f) => ({
    ...f,
    previewBase64:
      f.previewBase64 && f.previewBase64.length <= INLINE_PREVIEW_MAX_CHARS
        ? f.previewBase64
        : null,
    dataBase64:
      f.dataBase64 && f.dataBase64.length <= INLINE_PREVIEW_MAX_CHARS
        ? f.dataBase64
        : undefined,
  }));

  try {
    localStorage.setItem(FILES_KEY, JSON.stringify(compactFiles));
  } catch {
    try {
      const metaOnlyFiles = files.map((f) => ({
        ...f,
        previewBase64: null,
        dataBase64: undefined,
      }));
      localStorage.setItem(FILES_KEY, JSON.stringify(metaOnlyFiles));
    } catch {
      // Ignore unrecoverable quota error
    }
  }
  notifyVaultChanged(PEOPLE_KEY);
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: '', imageDataUrl: null };
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      imageDataUrl:
        typeof parsed.imageDataUrl === 'string' ? parsed.imageDataUrl : null,
    };
  } catch {
    return { name: '', imageDataUrl: null };
  }
}

export async function hydrateUserProfile(): Promise<UserProfile> {
  const base = loadUserProfile();
  const storedAvatar = await getFileBlob(PROFILE_AVATAR_BLOB_KEY);
  if (storedAvatar) {
    return { ...base, imageDataUrl: storedAvatar };
  }
  return base;
}

export function saveUserProfile(profile: UserProfile): void {
  if (
    typeof profile.imageDataUrl === 'string' &&
    profile.imageDataUrl.startsWith('data:')
  ) {
    void putFileBlob(PROFILE_AVATAR_BLOB_KEY, profile.imageDataUrl);
  } else if (profile.imageDataUrl === null) {
    void deleteFileBlob(PROFILE_AVATAR_BLOB_KEY);
  }

  const compactProfile: UserProfile = {
    name: profile.name,
    imageDataUrl:
      profile.imageDataUrl &&
      profile.imageDataUrl.length <= INLINE_AVATAR_MAX_CHARS
        ? profile.imageDataUrl
        : null,
  };

  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(compactProfile));
  } catch {
    try {
      localStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({ name: profile.name, imageDataUrl: null })
      );
    } catch {
      // Ignore unrecoverable quota error
    }
  }
  notifyVaultChanged(PROFILE_KEY);
}

export function loadRatedApp(): boolean {
  try {
    return localStorage.getItem(RATED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveRatedApp(rated: boolean): void {
  try {
    localStorage.setItem(RATED_KEY, rated ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStarredApp(): boolean {
  try {
    return localStorage.getItem(STARRED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveStarredApp(starred: boolean): void {
  try {
    localStorage.setItem(STARRED_KEY, starred ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Exports EVERYTHING in the vault:
 * - profile + full-resolution profile DP from IndexedDB
 * - ALL people (including YOU) + full-resolution person DPs from IndexedDB
 * - ALL files (PDFs, images, audio, docs, etc.) with full base64 data URLs from IndexedDB
 * - relations, custom categories, custom field definitions, Want to Buy, Website, rated & starred flags.
 */
export async function exportFullVaultJson(): Promise<string> {
  const { people, files } = loadPeopleData();
  const blobs = await getAllFileBlobs();

  const fullPeople: PersonProfile[] = people.map((p) => {
    const fullAvatar = blobs[personAvatarBlobKey(p.id)] ?? p.avatarBase64 ?? null;
    return {
      ...p,
      avatarBase64: fullAvatar,
    };
  });

  const fullFiles: MediaFileItem[] = files.map((f) => {
    const fullData = blobs[f.id] ?? f.dataBase64 ?? f.previewBase64 ?? null;
    return {
      ...f,
      dataBase64: fullData,
      previewBase64:
        f.previewBase64 ??
        (f.category === 'photo' || f.category === 'audio' ? fullData : null),
    };
  });

  const baseProfile = loadUserProfile();
  const fullProfile: UserProfile = {
    name: baseProfile.name,
    imageDataUrl: blobs[PROFILE_AVATAR_BLOB_KEY] ?? baseProfile.imageDataUrl ?? null,
  };

  const hydrateLinks = (items: SavedLinkItem[]): SavedLinkItem[] =>
    items.map((item) => ({
      ...item,
      imageDataUrl:
        blobs[linkImageBlobKey(item.id)] ?? item.imageDataUrl ?? null,
    }));

  const wantToBuy = hydrateLinks(loadLinkItems(WANT_TO_BUY_KEY));
  const websites = hydrateLinks(loadLinkItems(WEBSITE_KEY));
  const notes = loadNotes().map((note) => {
    if (note.kind !== 'drawing') return note;
    const primary =
      blobs[noteDrawingBlobKey(note.id)] ?? note.drawingDataUrl ?? null;
    const pages =
      note.drawingPages && note.drawingPages.length > 0
        ? note.drawingPages.map(
            (p, idx) =>
              blobs[noteDrawingPageBlobKey(note.id, idx)] ||
              (idx === 0 ? primary : '') ||
              p ||
              ''
          )
        : primary
        ? [primary]
        : [''];
    return {
      ...note,
      drawingDataUrl: pages[0] || primary || null,
      drawingPages: pages,
    };
  });
  const relations = loadRelations();
  const categories = loadCategories();
  const fieldDefs = loadFieldDefs();
  const rated = loadRatedApp();
  const starred = loadStarredApp();

  return JSON.stringify(
    {
      version: '2.3.0',
      exportedAt: new Date().toISOString(),
      profile: fullProfile,
      people: fullPeople,
      files: fullFiles,
      relations,
      categories,
      fieldDefs,
      wantToBuy,
      websites,
      notes,
      rated,
      starred,
    },
    null,
    2
  );
}

/**
 * Imports and restores EVERYTHING in the vault including ALL files AND ALL
 * display pictures (people DPs + user profile DP) into IndexedDB + localStorage.
 */
export async function importFullVaultBackup(raw: string): Promise<{
  ok: boolean;
  summary: string;
  data?: ParsedVaultBackup;
}> {
  const parsed = parseFullVaultBackupJson(raw);
  if (!parsed) {
    return {
      ok: false,
      summary: 'Invalid backup file. Choose a valid VYRENT JSON.',
    };
  }

  try {
    if (parsed.people) {
      for (const p of parsed.people) {
        if (typeof p.avatarBase64 === 'string' && p.avatarBase64.startsWith('data:')) {
          await putFileBlob(personAvatarBlobKey(p.id), p.avatarBase64);
        }
      }
    }

    if (parsed.files) {
      for (const f of parsed.files) {
        const payload = f.dataBase64 ?? f.previewBase64;
        if (payload && typeof payload === 'string') {
          await putFileBlob(f.id, payload);
        }
      }
    }

    if (parsed.profile) {
      if (
        typeof parsed.profile.imageDataUrl === 'string' &&
        parsed.profile.imageDataUrl.startsWith('data:')
      ) {
        await putFileBlob(PROFILE_AVATAR_BLOB_KEY, parsed.profile.imageDataUrl);
      }
      saveUserProfile(parsed.profile);
    }

    if (parsed.people || parsed.files) {
      const current = loadPeopleData();
      savePeopleData(
        ensureSelfPerson(parsed.people ?? current.people, parsed.profile),
        parsed.files ?? current.files
      );
    }
    if (parsed.relations) {
      saveRelations(parsed.relations);
    }
    if (parsed.categories) {
      saveCategories(parsed.categories);
    }
    if (parsed.fieldDefs) {
      saveFieldDefs(parsed.fieldDefs);
    }
    if (parsed.wantToBuy) {
      for (const item of parsed.wantToBuy) {
        if (
          typeof item.imageDataUrl === 'string' &&
          item.imageDataUrl.startsWith('data:')
        ) {
          await putFileBlob(linkImageBlobKey(item.id), item.imageDataUrl);
        }
      }
      saveLinkItems(WANT_TO_BUY_KEY, parsed.wantToBuy);
    }
    if (parsed.websites) {
      for (const item of parsed.websites) {
        if (
          typeof item.imageDataUrl === 'string' &&
          item.imageDataUrl.startsWith('data:')
        ) {
          await putFileBlob(linkImageBlobKey(item.id), item.imageDataUrl);
        }
      }
      saveLinkItems(WEBSITE_KEY, parsed.websites);
    }
    if (parsed.notes) {
      for (const note of parsed.notes) {
        if (note.kind !== 'drawing') continue;
        if (note.drawingPages && note.drawingPages.length > 0) {
          for (let i = 0; i < note.drawingPages.length; i += 1) {
            const pageUrl = note.drawingPages[i];
            if (typeof pageUrl === 'string' && pageUrl.startsWith('data:')) {
              await putFileBlob(noteDrawingPageBlobKey(note.id, i), pageUrl);
              if (i === 0) {
                await putFileBlob(noteDrawingBlobKey(note.id), pageUrl);
              }
            }
          }
        } else if (
          typeof note.drawingDataUrl === 'string' &&
          note.drawingDataUrl.startsWith('data:')
        ) {
          await putFileBlob(noteDrawingBlobKey(note.id), note.drawingDataUrl);
          await putFileBlob(
            noteDrawingPageBlobKey(note.id, 0),
            note.drawingDataUrl
          );
        }
      }
      saveNotes(parsed.notes);
    }
    if (typeof parsed.rated === 'boolean') {
      saveRatedApp(parsed.rated);
    }
    if (typeof parsed.starred === 'boolean') {
      saveStarredApp(parsed.starred);
    }
    notifyVaultChanged('all');
    return {
      ok: true,
      summary: summarizeImportedBackup(parsed),
      data: parsed,
    };
  } catch {
    return {
      ok: false,
      summary: 'Could not restore backup to device storage.',
    };
  }
}
