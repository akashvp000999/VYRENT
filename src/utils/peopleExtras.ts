import type {
  CustomFieldDefinition,
  CustomFieldEntry,
  PersonCategory,
  RelationshipLink,
} from '../types/vault';

export const RELATIONS_KEY = 'my_people_relations_v1';
export const CATEGORIES_KEY = 'my_people_categories_v1';
export const FIELD_DEFS_KEY = 'my_people_field_defs_v1';

export const DEFAULT_CATEGORIES: PersonCategory[] = [
  {
    id: 'cat-family',
    name: 'Family',
    description: 'Close family members, milestones, and household records.',
  },
  {
    id: 'cat-colleagues',
    name: 'Colleagues & Partners',
    description: 'Work, business, and project contacts.',
  },
  {
    id: 'cat-friends',
    name: 'Friends & Circle',
    description: 'Personal friends, creative peers, and regulars.',
  },
  {
    id: 'cat-advisors',
    name: 'Medical & Advisors',
    description: 'Physicians, specialists, and trusted personal advisors.',
  },
];

export const DEFAULT_FIELD_DEFS: CustomFieldDefinition[] = [
  { id: 'fd-vehicle', name: 'Vehicle', type: 'Text' },
  { id: 'fd-camera', name: 'Camera', type: 'Text' },
  { id: 'fd-membership', name: 'Membership', type: 'Dropdown' },
  { id: 'fd-visited', name: 'Visited On', type: 'Date' },
  { id: 'fd-rating', name: 'Rating', type: 'Number' },
];

export function loadRelations(): RelationshipLink[] {
  try {
    const raw = localStorage.getItem(RELATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((r) => ({
        id: String((r as Record<string, unknown>).id ?? ''),
        sourceId: String((r as Record<string, unknown>).sourceId ?? ''),
        targetId: String((r as Record<string, unknown>).targetId ?? ''),
        label: String((r as Record<string, unknown>).label ?? 'Connection'),
      }))
      .filter((r) => r.id && r.sourceId && r.targetId);
  } catch {
    return [];
  }
}

export function saveRelations(relations: RelationshipLink[]): void {
  try {
    localStorage.setItem(RELATIONS_KEY, JSON.stringify(relations));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCategories(): PersonCategory[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (!raw) return DEFAULT_CATEGORIES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CATEGORIES;
    return parsed.map((c) => ({
      id: String((c as Record<string, unknown>).id ?? ''),
      name: String((c as Record<string, unknown>).name ?? ''),
      description: String((c as Record<string, unknown>).description ?? ''),
    })).filter((c) => c.id && c.name);
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function saveCategories(categories: PersonCategory[]): void {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFieldDefs(): CustomFieldDefinition[] {
  try {
    const raw = localStorage.getItem(FIELD_DEFS_KEY);
    if (!raw) return DEFAULT_FIELD_DEFS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FIELD_DEFS;
    return parsed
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
  } catch {
    return DEFAULT_FIELD_DEFS;
  }
}

export function saveFieldDefs(defs: CustomFieldDefinition[]): void {
  try {
    localStorage.setItem(FIELD_DEFS_KEY, JSON.stringify(defs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getConnectionsForPerson(
  personId: string,
  relations: RelationshipLink[],
  activePersonIds: Set<string>
): Array<{ relationId: string; otherId: string; label: string }> {
  const result: Array<{ relationId: string; otherId: string; label: string }> = [];
  for (const r of relations) {
    if (r.sourceId === personId && activePersonIds.has(r.targetId)) {
      result.push({ relationId: r.id, otherId: r.targetId, label: r.label });
    } else if (r.targetId === personId && activePersonIds.has(r.sourceId)) {
      result.push({ relationId: r.id, otherId: r.sourceId, label: r.label });
    }
  }
  return result;
}

export function buildTelHref(phone?: string): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 3) return null;
  return `tel:${cleaned}`;
}

export function resolveInstagramValue(
  instagram?: string,
  customFields?: CustomFieldEntry[]
): string | null {
  if (instagram && instagram.trim().length > 0) {
    return instagram.trim();
  }
  const fallback = customFields?.find(
    (f) => f.label.trim().toLowerCase() === 'instagram' && f.value.trim().length > 0
  );
  return fallback ? fallback.value.trim() : null;
}

export function buildInstagramHref(
  instagram?: string,
  customFields?: CustomFieldEntry[]
): string | null {
  const raw = resolveInstagramValue(instagram, customFields);
  if (!raw) return null;

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  if (/^(www\.)?instagram\.com\//i.test(raw)) {
    try {
      const parsed = new URL(`https://${raw}`);
      return parsed.toString();
    } catch {
      return null;
    }
  }

  const handle = raw.replace(/^@+/, '').trim();
  if (!handle || !/^[a-zA-Z0-9._]+$/.test(handle)) return null;
  return `https://instagram.com/${encodeURIComponent(handle)}`;
}

export function extractInstagramUsername(
  instagram?: string,
  customFields?: CustomFieldEntry[]
): string | null {
  const raw = resolveInstagramValue(instagram, customFields);
  if (!raw) return null;

  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed) || /^(www\.)?instagram\.com\//i.test(trimmed)) {
    try {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const u = new URL(normalized);
      if (!u.hostname.toLowerCase().includes('instagram.com')) return null;
      const firstSeg = u.pathname
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean)[0];
      if (!firstSeg) return null;
      const clean = firstSeg.replace(/^@+/, '');
      return /^[a-zA-Z0-9._]+$/.test(clean) ? clean : null;
    } catch {
      return null;
    }
  }

  const clean = trimmed.replace(/^@+/, '');
  return /^[a-zA-Z0-9._]+$/.test(clean) ? clean : null;
}

export function buildInstagramAppHref(
  platform: 'android' | 'ios' | 'desktop',
  instagram?: string,
  customFields?: CustomFieldEntry[]
): { appUrl: string | null; webUrl: string | null } {
  const webUrl = buildInstagramHref(instagram, customFields);
  const username = extractInstagramUsername(instagram, customFields);
  if (!username) return { appUrl: null, webUrl };

  const encoded = encodeURIComponent(username);
  if (platform === 'android') {
    const fallback = webUrl ?? `https://instagram.com/${encoded}`;
    return {
      appUrl: `intent://instagram.com/_u/${encoded}#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(
        fallback
      )};end`,
      webUrl: fallback,
    };
  }
  if (platform === 'ios') {
    return {
      appUrl: `instagram://user?username=${encoded}`,
      webUrl: webUrl ?? `https://instagram.com/${encoded}`,
    };
  }
  return { appUrl: null, webUrl };
}

export function detectMobilePlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function openInstagramDirect(
  instagram?: string,
  customFields?: CustomFieldEntry[]
): boolean {
  const platform = detectMobilePlatform();
  const { appUrl, webUrl } = buildInstagramAppHref(
    platform,
    instagram,
    customFields
  );
  if (!appUrl && !webUrl) return false;

  if (platform === 'android' && appUrl) {
    window.location.href = appUrl;
    return true;
  }

  if (platform === 'ios' && appUrl) {
    const started = Date.now();
    window.location.href = appUrl;
    if (webUrl) {
      window.setTimeout(() => {
        if (document.visibilityState === 'visible' && Date.now() - started < 2200) {
          window.location.href = webUrl;
        }
      }, 900);
    }
    return true;
  }

  if (webUrl) {
    const a = document.createElement('a');
    a.href = webUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }
  return false;
}

export function buildWhatsAppHref(
  whatsapp?: string,
  phone?: string
): string | null {
  const source =
    whatsapp && whatsapp.trim().length > 0
      ? whatsapp.trim()
      : phone && phone.trim().length > 0
      ? phone.trim()
      : '';
  if (!source) return null;
  const digits = source.replace(/\D/g, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}`;
}

