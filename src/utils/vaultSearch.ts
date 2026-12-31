import type {
  CustomFieldDefinition,
  MediaFileItem,
  NoteItem,
  PersonCategory,
  PersonProfile,
  RelationshipLink,
  SavedLinkItem,
  UserProfile,
} from '../types/vault';
import {
  deserializeLinkItems,
  parsePeopleBackupJson,
  searchPeopleVault,
} from './linkParser';
import { deserializeNotes } from './notesData';

export interface GlobalSearchResult {
  id: string;
  section: 'people' | 'notes' | 'want-to-buy' | 'website';
  title: string;
  subtitle: string;
  personId?: string;
  noteId?: string;
  url?: string;
}

export interface ParsedVaultBackup {
  people?: PersonProfile[];
  files?: MediaFileItem[];
  relations?: RelationshipLink[];
  categories?: PersonCategory[];
  fieldDefs?: CustomFieldDefinition[];
  wantToBuy?: SavedLinkItem[];
  websites?: SavedLinkItem[];
  notes?: NoteItem[];
  profile?: UserProfile;
  rated?: boolean;
  starred?: boolean;
}

export function searchAllVault(
  query: string,
  people: PersonProfile[],
  files: MediaFileItem[],
  wantToBuy: SavedLinkItem[],
  websites: SavedLinkItem[],
  notes: NoteItem[] = []
): GlobalSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const results: GlobalSearchResult[] = [];

  for (const item of searchPeopleVault(people, files, q, 0, null)) {
    results.push({
      id: `people-${item.id}`,
      section: 'people',
      title: item.title,
      subtitle: item.subtitle,
      personId: item.personId,
      url: item.url,
    });
  }

  for (const item of wantToBuy) {
    const matches =
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.storeName ?? '').toLowerCase().includes(q) ||
      (item.note ?? '').toLowerCase().includes(q) ||
      (item.host ?? '').toLowerCase().includes(q) ||
      (item.url ?? '').toLowerCase().includes(q);
    if (matches) {
      results.push({
        id: `wtb-${item.id}`,
        section: 'want-to-buy',
        title: item.name,
        subtitle:
          [item.storeName || item.host, item.category, item.price]
            .filter(Boolean)
            .join(' · ') || 'Want to Buy',
        url: item.url ?? undefined,
      });
    }
  }

  for (const item of websites) {
    const matches =
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.note ?? '').toLowerCase().includes(q) ||
      (item.host ?? '').toLowerCase().includes(q) ||
      (item.url ?? '').toLowerCase().includes(q);
    if (matches) {
      results.push({
        id: `web-${item.id}`,
        section: 'website',
        title: item.name,
        subtitle:
          [item.category, item.host].filter(Boolean).join(' · ') || 'Website',
        url: item.url ?? undefined,
      });
    }
  }

  for (const note of notes) {
    const graphHit = note.graph?.nodes.some((n) =>
      n.text.toLowerCase().includes(q)
    );
    const chartHit =
      note.chart &&
      (note.chart.type.toLowerCase().includes(q) ||
        note.chart.points.some((p) => p.label.toLowerCase().includes(q)));
    const matches =
      note.title.toLowerCase().includes(q) ||
      note.content.toLowerCase().includes(q) ||
      note.category.toLowerCase().includes(q) ||
      Boolean(graphHit) ||
      Boolean(chartHit);
    if (matches) {
      const kindLabel =
        note.kind === 'graph'
          ? 'Graph'
          : note.kind === 'chart'
          ? 'Chart'
          : note.kind === 'drawing'
          ? 'Memo'
          : 'Note';
      results.push({
        id: `note-${note.id}`,
        section: 'notes',
        title: note.title,
        subtitle: [kindLabel, note.category].filter(Boolean).join(' · '),
        noteId: note.id,
      });
    }
  }

  return results;
}

export function parseFullVaultBackupJson(raw: string): ParsedVaultBackup | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const result: ParsedVaultBackup = {};
    let recognized = false;

    const hasPeopleOrFiles =
      Array.isArray(parsed.people) || Array.isArray(parsed.files);
    if (hasPeopleOrFiles) {
      const peopleData = parsePeopleBackupJson(raw);
      if (peopleData) {
        if (Array.isArray(parsed.people)) result.people = peopleData.people;
        if (Array.isArray(parsed.files)) result.files = peopleData.files;
        recognized = true;
      }
    }

    if (Array.isArray(parsed.relations)) {
      result.relations = parsed.relations
        .map((r) => {
          const rec = r as Record<string, unknown>;
          return {
            id: String(rec.id ?? ''),
            sourceId: String(rec.sourceId ?? ''),
            targetId: String(rec.targetId ?? ''),
            label: String(rec.label ?? 'Connection'),
          };
        })
        .filter((r) => r.id && r.sourceId && r.targetId);
      recognized = true;
    }

    if (Array.isArray(parsed.categories)) {
      result.categories = parsed.categories
        .map((c) => {
          const rec = c as Record<string, unknown>;
          return {
            id: String(rec.id ?? ''),
            name: String(rec.name ?? ''),
            description: String(rec.description ?? ''),
          };
        })
        .filter((c) => c.id && c.name);
      recognized = true;
    }

    if (Array.isArray(parsed.fieldDefs)) {
      result.fieldDefs = parsed.fieldDefs
        .map((d): CustomFieldDefinition => {
          const rec = d as Record<string, unknown>;
          const t = String(rec.type ?? 'Text');
          return {
            id: String(rec.id ?? ''),
            name: String(rec.name ?? ''),
            type: t === 'Dropdown' || t === 'Date' || t === 'Number' ? t : 'Text',
          };
        })
        .filter((d) => d.id && d.name);
      recognized = true;
    }

    if (Array.isArray(parsed.wantToBuy)) {
      result.wantToBuy = deserializeLinkItems(JSON.stringify(parsed.wantToBuy));
      recognized = true;
    }

    if (Array.isArray(parsed.websites)) {
      result.websites = deserializeLinkItems(JSON.stringify(parsed.websites));
      recognized = true;
    }

    if (Array.isArray(parsed.notes)) {
      result.notes = deserializeNotes(JSON.stringify(parsed.notes));
      recognized = true;
    }

    if (
      parsed.profile &&
      typeof parsed.profile === 'object' &&
      !Array.isArray(parsed.profile)
    ) {
      const prof = parsed.profile as Record<string, unknown>;
      result.profile = {
        name: typeof prof.name === 'string' ? prof.name : '',
        imageDataUrl:
          typeof prof.imageDataUrl === 'string' ? prof.imageDataUrl : null,
      };
      recognized = true;
    }

    if (typeof parsed.rated === 'boolean') {
      result.rated = parsed.rated;
      recognized = true;
    }

    if (typeof parsed.starred === 'boolean') {
      result.starred = parsed.starred;
      recognized = true;
    }

    return recognized ? result : null;
  } catch {
    return null;
  }
}

export function summarizeImportedBackup(backup: ParsedVaultBackup): string {
  const parts: string[] = [];
  if (backup.people) parts.push(`${backup.people.length} people`);
  if (backup.files && backup.files.length > 0) {
    parts.push(`${backup.files.length} files`);
  }
  if (backup.relations && backup.relations.length > 0) {
    parts.push(`${backup.relations.length} relations`);
  }
  if (backup.categories && backup.categories.length > 0) {
    parts.push(`${backup.categories.length} categories`);
  }
  if (backup.wantToBuy) parts.push(`${backup.wantToBuy.length} shopping items`);
  if (backup.websites) parts.push(`${backup.websites.length} websites`);
  if (backup.notes) parts.push(`${backup.notes.length} notes`);
  if (backup.profile && parts.length === 0) return 'Profile restored';
  return parts.length > 0 ? `Imported ${parts.join(', ')}` : 'Backup imported';
}
