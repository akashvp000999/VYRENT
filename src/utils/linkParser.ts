import type {
  MediaFileItem,
  ParsedLinkInfo,
  PersonProfile,
  SavedLinkItem,
} from '../types/vault';

export interface StoreInfo {
  name: string;
  shortLabel: string;
  badgeClass: string;
  isShortLink?: boolean;
}

const STORE_PATTERNS: Array<{
  match: RegExp;
  name: string;
  shortLabel: string;
  badgeClass: string;
  shortLinkMatch?: RegExp;
}> = [
  {
    match: /(^|\.)(amazon\.[a-z.]+|amzn\.in|amzn\.to|a\.co)$/i,
    shortLinkMatch: /(^|\.)(amzn\.in|amzn\.to|a\.co)$/i,
    name: 'Amazon',
    shortLabel: 'AMZ',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
  },
  {
    match: /(^|\.)(flipkart\.com|fkrt\.it|fkrt\.co|fkrt\.cc)$/i,
    shortLinkMatch: /(^|\.)(dl\.flipkart\.com|fkrt\.it|fkrt\.co|fkrt\.cc)$/i,
    name: 'Flipkart',
    shortLabel: 'FK',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
  },
  {
    match: /(^|\.)(meesho\.com|msho\.in)$/i,
    shortLinkMatch: /(^|\.)msho\.in$/i,
    name: 'Meesho',
    shortLabel: 'MSH',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/25',
  },
  {
    match: /(^|\.)(myntra\.com|myntr\.it)$/i,
    shortLinkMatch: /(^|\.)myntr\.it$/i,
    name: 'Myntra',
    shortLabel: 'MYN',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/25',
  },
  {
    match: /(^|\.)(ajio\.com|ajio\.onelink\.me)$/i,
    shortLinkMatch: /(^|\.)ajio\.onelink\.me$/i,
    name: 'Ajio',
    shortLabel: 'AJ',
    badgeClass: 'bg-slate-500/20 text-slate-200 border-slate-400/25',
  },
  {
    match: /(^|\.)(nykaa\.com|nykaafashion\.com)$/i,
    name: 'Nykaa',
    shortLabel: 'NYK',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-400/25',
  },
  {
    match: /(^|\.)(shopsy\.in)$/i,
    name: 'Shopsy',
    shortLabel: 'SHP',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-400/25',
  },
  {
    match: /(^|\.)(snapdeal\.com)$/i,
    name: 'Snapdeal',
    shortLabel: 'SD',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
  {
    match: /(^|\.)(tatacliq\.com)$/i,
    name: 'Tata CLiQ',
    shortLabel: 'TC',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/25',
  },
  {
    match: /(^|\.)(jiomart\.com)$/i,
    name: 'JioMart',
    shortLabel: 'JM',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25',
  },
  {
    match: /(^|\.)(croma\.com)$/i,
    name: 'Croma',
    shortLabel: 'CRM',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-400/25',
  },
  {
    match: /(^|\.)(reliancedigital\.in)$/i,
    name: 'Reliance Digital',
    shortLabel: 'RD',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  },
  {
    match: /(^|\.)(blinkit\.com)$/i,
    name: 'Blinkit',
    shortLabel: 'BLK',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-400/25',
  },
  {
    match: /(^|\.)(zeptonow\.com|zepto\.co\.in)$/i,
    name: 'Zepto',
    shortLabel: 'ZPT',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-400/25',
  },
  {
    match: /(^|\.)(bigbasket\.com)$/i,
    name: 'BigBasket',
    shortLabel: 'BB',
    badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-400/25',
  },
  {
    match: /(^|\.)(firstcry\.com)$/i,
    name: 'FirstCry',
    shortLabel: 'FC',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-400/25',
  },
  {
    match: /(^|\.)(purplle\.com)$/i,
    name: 'Purplle',
    shortLabel: 'PPL',
    badgeClass: 'bg-purple-500/15 text-purple-200 border-purple-400/25',
  },
  {
    match: /(^|\.)(decathlon\.[a-z.]+)$/i,
    name: 'Decathlon',
    shortLabel: 'DEC',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  },
  {
    match: /(^|\.)(ebay\.[a-z.]+)$/i,
    name: 'eBay',
    shortLabel: 'EBY',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-400/25',
  },
  {
    match: /(^|\.)(etsy\.com)$/i,
    name: 'Etsy',
    shortLabel: 'ETS',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-400/25',
  },
  {
    match: /(^|\.)(aliexpress\.com)$/i,
    name: 'AliExpress',
    shortLabel: 'AE',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
  {
    match: /(^|\.)(apple\.com)$/i,
    name: 'Apple',
    shortLabel: 'APL',
    badgeClass: 'bg-zinc-500/20 text-zinc-200 border-zinc-400/25',
  },
  {
    match: /(^|\.)(nike\.com)$/i,
    name: 'Nike',
    shortLabel: 'NK',
    badgeClass: 'bg-zinc-500/20 text-white border-zinc-400/25',
  },
  {
    match: /(^|\.)(adidas\.[a-z.]+)$/i,
    name: 'Adidas',
    shortLabel: 'ADS',
    badgeClass: 'bg-zinc-500/20 text-white border-zinc-400/25',
  },
  {
    match: /(^|\.)(puma\.com)$/i,
    name: 'Puma',
    shortLabel: 'PM',
    badgeClass: 'bg-red-500/15 text-red-200 border-red-400/25',
  },
  {
    match: /(^|\.)(walmart\.com)$/i,
    name: 'Walmart',
    shortLabel: 'WM',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  },
  {
    match: /(^|\.)(target\.com)$/i,
    name: 'Target',
    shortLabel: 'TGT',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
  {
    match: /(^|\.)(bestbuy\.com)$/i,
    name: 'Best Buy',
    shortLabel: 'BBY',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-400/25',
  },
  {
    match: /(^|\.)(bewakoof\.com)$/i,
    name: 'Bewakoof',
    shortLabel: 'BWK',
    badgeClass: 'bg-yellow-500/15 text-yellow-200 border-yellow-400/25',
  },
  {
    match: /(^|\.)(thesouledstore\.com|souledstore\.com)$/i,
    name: 'The Souled Store',
    shortLabel: 'TSS',
    badgeClass: 'bg-rose-500/15 text-rose-200 border-rose-400/25',
  },
  {
    match: /(^|\.)(urbanic\.com|savana\.com)$/i,
    name: 'Urbanic',
    shortLabel: 'URB',
    badgeClass: 'bg-pink-500/15 text-pink-200 border-pink-400/25',
  },
  {
    match: /(^|\.)(lifestylestores\.com)$/i,
    name: 'Lifestyle',
    shortLabel: 'LS',
    badgeClass: 'bg-orange-500/15 text-orange-200 border-orange-400/25',
  },
  {
    match: /(^|\.)(westside\.com)$/i,
    name: 'Westside',
    shortLabel: 'WS',
    badgeClass: 'bg-zinc-500/20 text-zinc-200 border-zinc-400/25',
  },
  {
    match: /(^|\.)(boat-lifestyle\.com)$/i,
    name: 'boAt',
    shortLabel: 'BT',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
  {
    match: /(^|\.)(gonoise\.com|noise\.in)$/i,
    name: 'Noise',
    shortLabel: 'NS',
    badgeClass: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/25',
  },
  {
    match: /(^|\.)(mamaearth\.in)$/i,
    name: 'Mamaearth',
    shortLabel: 'ME',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
  },
  {
    match: /(^|\.)(samsung\.com)$/i,
    name: 'Samsung',
    shortLabel: 'SMG',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  },
  {
    match: /(^|\.)(oneplus\.[a-z.]+)$/i,
    name: 'OnePlus',
    shortLabel: '1+',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
  {
    match: /(^|\.)(mi\.com)$/i,
    name: 'Xiaomi',
    shortLabel: 'MI',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-400/25',
  },
  {
    match: /(^|\.)(hm\.com)$/i,
    name: 'H&M',
    shortLabel: 'H&M',
    badgeClass: 'bg-red-500/15 text-red-200 border-red-400/25',
  },
  {
    match: /(^|\.)(zara\.com)$/i,
    name: 'Zara',
    shortLabel: 'ZRA',
    badgeClass: 'bg-zinc-500/20 text-white border-zinc-400/25',
  },
  {
    match: /(^|\.)(uniqlo\.com)$/i,
    name: 'Uniqlo',
    shortLabel: 'UQ',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-400/25',
  },
];

export function detectStoreInfo(hostOrUrl: string | null | undefined): StoreInfo | null {
  if (!hostOrUrl) return null;
  let host = hostOrUrl.trim().toLowerCase();
  if (host.includes('://') || host.includes('/')) {
    try {
      const u = new URL(host.includes('://') ? host : `https://${host}`);
      host = u.hostname.toLowerCase();
    } catch {
      host = host.split('/')[0] ?? host;
    }
  }
  host = host.replace(/^www\./, '').replace(/^m\./, '');
  if (!host) return null;

  const rawLower = hostOrUrl.trim().toLowerCase();
  for (const entry of STORE_PATTERNS) {
    if (entry.name.toLowerCase() === rawLower) {
      return {
        name: entry.name,
        shortLabel: entry.shortLabel,
        badgeClass: entry.badgeClass,
        isShortLink: false,
      };
    }
    if (entry.match.test(host)) {
      return {
        name: entry.name,
        shortLabel: entry.shortLabel,
        badgeClass: entry.badgeClass,
        isShortLink: entry.shortLinkMatch ? entry.shortLinkMatch.test(host) : false,
      };
    }
  }
  return null;
}

function cleanShareTitleHint(text: string): string | null {
  let cleaned = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:|,•]+|[\s\-–—:|,•!?.]+$/g, '')
    // Remove common shopping-app share prefixes
    .replace(
      /^(?:hey[,!\s]+)?(?:take a look at this|check out(?: this)?|look at what i found|i just found|shop(?: now)? for|buy|limited[- ]time deal|deal of the day|get this|found this on [a-z ]+|checkout this)\s*:?\s*/i,
      ''
    )
    // Remove trailing "on Flipkart", "on Amazon", "on Meesho!", etc.
    .replace(
      /\s+(?:on|at|from)\s+(?:flipkart|amazon(?:\.in|\.com)?|meesho|myntra|ajio|nykaa|shopsy|snapdeal|tatacliq|jiomart|croma|blinkit|zepto|bigbasket|ebay|etsy)[!.\s]*$/i,
      ''
    )
    .replace(/^[\s\-–—:|,•]+|[\s\-–—:|,•!?.]+$/g, '')
    .trim();

  if (
    cleaned.length < 3 ||
    /^(?:product|item|link|this product|this item|something awesome)$/i.test(
      cleaned
    )
  ) {
    return null;
  }
  if (cleaned.length > 90) {
    cleaned = cleaned.slice(0, 90).trim();
  }
  return cleaned;
}

/**
 * Extracts the first HTTP(S) URL found inside shared text (handles trailing punctuation).
 */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>'"]+/i);
  if (match) {
    return match[0].replace(/[),.;!?\]}'"]+$/, '');
  }
  return null;
}

/**
 * Splits messy shopping-app share messages (Flipkart, Amazon, Meesho, Myntra, etc.)
 * into a clean URL and optional product title hint.
 */
export function extractShareTextAndUrl(rawText: string): {
  url: string | null;
  titleHint: string | null;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { url: null, titleHint: null };

  const foundUrl = extractFirstUrl(trimmed);
  if (foundUrl) {
    const withoutUrl = trimmed.replace(foundUrl, ' ');
    return {
      url: foundUrl,
      titleHint: cleanShareTitleHint(withoutUrl),
    };
  }

  // Handle bare domains both standalone ("dl.flipkart.com/s/xyz") and inside share text
  // ("Puma Shoes on Flipkart dl.flipkart.com/s/xyz")
  const bareCandidates = Array.from(
    trimmed.matchAll(
      /(?:^|[\s(])((?:[a-z0-9-]+\.)+(?:com|in|co|net|org|io|it|cc|me|shop|store|app|link|ly|to|uk|us|de|ca|au|ae|co\.in|co\.uk)(?:\/[^\s<>'"]*)?)/gi
    )
  );
  for (const m of bareCandidates) {
    const rawCandidate = (m[1] ?? '').replace(/[),.;!?\]}'"]+$/, '');
    if (!rawCandidate) continue;
    const isSingleToken = !trimmed.includes(' ');
    const hasPath = rawCandidate.includes('/');
    const looksLikeStore = Boolean(detectStoreInfo(rawCandidate));
    if (isSingleToken || hasPath || looksLikeStore) {
      const withoutUrl = trimmed.replace(m[1], ' ');
      return {
        url: `https://${rawCandidate}`,
        titleHint: isSingleToken ? null : cleanShareTitleHint(withoutUrl),
      };
    }
  }

  return { url: null, titleHint: null };
}

function isOpaqueSlugSegment(seg: string): boolean {
  const lower = seg.toLowerCase();
  if (
    /^(?:dp|gp|product|products|p|s|d|buy|item|items|shop|ref|itm|store|listing|share)$/i.test(
      lower
    )
  ) {
    return true;
  }
  if (/^itm[a-z0-9]{6,}$/i.test(lower)) return true; // Flipkart item code
  if (/^b0[a-z0-9]{8}$/i.test(lower)) return true; // Amazon ASIN
  if (/^\d{5,}$/.test(lower)) return true; // Numeric product ID (Myntra/Ajio)
  if (/^[a-z0-9]{8,}$/i.test(lower) && !lower.includes('-') && !lower.includes('_')) {
    return true;
  }
  return false;
}

/**
 * Extracts a clean host, store name, and human-readable title from any URL or
 * shopping app share text (Flipkart, Amazon, Meesho, Myntra, Ajio, etc.).
 */
export function parseLinkInfo(
  rawInput: string,
  fallbackSuffix = 'Item'
): ParsedLinkInfo | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const { url: extractedUrl, titleHint } = extractShareTextAndUrl(trimmed);
  const candidate = extractedUrl ?? trimmed;

  const withScheme = candidate.includes('://') ? candidate : `https://${candidate}`;
  let uri: URL;
  try {
    uri = new URL(withScheme);
  } catch {
    return null;
  }

  if (uri.protocol !== 'http:' && uri.protocol !== 'https:') {
    return null;
  }
  if (!uri.hostname || !uri.hostname.includes('.')) {
    return null;
  }

  const host = uri.hostname.toLowerCase().replace(/^www\./, '');
  const store = detectStoreInfo(host);
  const segments = uri.pathname
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let candidateSlug: string | null = null;
  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (lower === 'dp' || lower === 'gp' || lower === 'p' || lower === 'buy') {
      if (candidateSlug !== null) break;
      continue;
    }
    if (isOpaqueSlugSegment(seg)) {
      continue;
    }
    // Prefer longer descriptive hyphenated/underscored product slugs
    if (seg.includes('-') || seg.includes('_') || seg.length >= 4) {
      if (
        candidateSlug === null ||
        seg.length > candidateSlug.length
      ) {
        candidateSlug = seg;
      }
    }
  }

  let slugName = '';
  if (candidateSlug !== null) {
    let decoded = candidateSlug;
    try {
      decoded = decodeURIComponent(candidateSlug);
    } catch {
      decoded = candidateSlug;
    }
    const cleaned = decoded
      .replace(/\.[a-zA-Z0-9]{2,4}$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length > 0 && !/^(?:s p|d|s|p)$/i.test(cleaned)) {
      slugName = cleaned
        .split(' ')
        .filter((w) => w.length > 0)
        .map((w) => {
          if (w.length <= 4 && w === w.toUpperCase()) return w;
          return w[0].toUpperCase() + w.slice(1);
        })
        .join(' ');
    }
  }

  let suggestedName = '';
  if (titleHint && (!slugName || store?.isShortLink)) {
    suggestedName = titleHint;
  } else if (slugName) {
    suggestedName = slugName;
  } else if (titleHint) {
    suggestedName = titleHint;
  } else if (store) {
    suggestedName = fallbackSuffix ? `${store.name} ${fallbackSuffix}` : store.name;
  } else {
    const base = host.split('.')[0];
    const titled = base[0].toUpperCase() + base.slice(1);
    suggestedName = fallbackSuffix ? `${titled} ${fallbackSuffix}` : titled;
  }

  return {
    normalizedUrl: uri.toString(),
    host,
    suggestedName,
    storeName: store?.name ?? null,
  };
}

export function formatFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function classifyFileCategory(
  fileName: string,
  mimeType = ''
): MediaFileItem['category'] {
  const lowerMime = mimeType.toLowerCase();
  const ext = fileName.includes('.')
    ? fileName.split('.').pop()?.toLowerCase() ?? ''
    : '';

  if (
    lowerMime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'svg'].includes(ext)
  ) {
    return 'photo';
  }
  if (
    lowerMime.startsWith('audio/') ||
    ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    lowerMime.includes('pdf') ||
    lowerMime.includes('word') ||
    lowerMime.includes('text/') ||
    lowerMime.includes('sheet') ||
    ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xls', 'xlsx', 'ppt', 'pptx'].includes(
      ext
    )
  ) {
    return 'document';
  }
  return 'other';
}

export function isPersonIncomplete(person: PersonProfile): boolean {
  return (
    person.role.trim().length === 0 ||
    person.location.trim().length === 0 ||
    (person.entries.length === 0 && person.customFields.length === 0)
  );
}

export function filterAndSortPeople(
  people: PersonProfile[],
  filter: 0 | 1 | 2,
  sortByName: boolean
): PersonProfile[] {
  const filtered = people.filter((p) => {
    if (p.isDeleted) return false;
    if (filter === 1) return p.isFavourite;
    if (filter === 2) return isPersonIncomplete(p);
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortByName) {
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  kind: 'person' | 'note' | 'link' | 'field' | 'file';
  personId?: string;
  fileId?: string;
  url?: string;
}

export function searchPeopleVault(
  people: PersonProfile[],
  files: MediaFileItem[],
  query: string,
  typeFilter: number, // 0=All, 1=People, 2=Notes, 3=Files, 4=Links, 5=Fields
  fieldFilter: string | null
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  if (!q && typeFilter === 0 && !fieldFilter) return [];

  const activePeople = people.filter((p) => !p.isDeleted);
  const activeFiles = files.filter((f) => !f.isDeleted);
  const results: SearchResultItem[] = [];

  for (const p of activePeople) {
    const matchesFieldFilter =
      !fieldFilter || p.customFields.some((f) => f.label === fieldFilter);
    if (!matchesFieldFilter) continue;

    if (typeFilter === 0 || typeFilter === 1) {
      const matchesPerson =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (p.school ?? '').toLowerCase().includes(q) ||
        (p.college ?? '').toLowerCase().includes(q) ||
        (p.relationWithMe ?? '').toLowerCase().includes(q);
      if (matchesPerson) {
        results.push({
          id: `person-${p.id}`,
          title: p.name,
          subtitle:
            [p.role, p.location].filter((s) => s.trim().length > 0).join(' · ') ||
            'Person',
          kind: 'person',
          personId: p.id,
        });
      }
    }

    for (const entry of p.entries) {
      const isLink = entry.type === 'link';
      if (typeFilter === 2 && isLink) continue;
      if (typeFilter === 4 && !isLink) continue;
      if (typeFilter !== 0 && typeFilter !== 2 && typeFilter !== 4) continue;

      const matchesEntry =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q);
      if (matchesEntry) {
        results.push({
          id: `entry-${entry.id}`,
          title: entry.title.trim() || entry.content,
          subtitle: `${isLink ? 'Link' : 'Note'} · ${p.name}`,
          kind: isLink ? 'link' : 'note',
          personId: p.id,
          url: isLink ? entry.content : undefined,
        });
      }
    }

    if (typeFilter === 0 || typeFilter === 5) {
      for (let i = 0; i < p.customFields.length; i++) {
        const f = p.customFields[i];
        if (fieldFilter && f.label !== fieldFilter) continue;
        const matchesField =
          !q ||
          f.label.toLowerCase().includes(q) ||
          f.value.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q);
        if (matchesField) {
          results.push({
            id: `field-${p.id}-${i}`,
            title: `${f.label}: ${f.value}`,
            subtitle: `Custom Field · ${p.name}`,
            kind: 'field',
            personId: p.id,
          });
        }
      }
    }
  }

  if ((typeFilter === 0 || typeFilter === 3) && !fieldFilter) {
    for (const f of activeFiles) {
      const matchesFile =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q);
      if (matchesFile) {
        results.push({
          id: `file-${f.id}`,
          title: f.name,
          subtitle: `File · ${formatFileSize(f.sizeBytes)}`,
          kind: 'file',
          personId: f.personId ?? undefined,
          fileId: f.id,
        });
      }
    }
  }

  return results;
}

export function buildPeopleBackupJson(
  people: PersonProfile[],
  files: MediaFileItem[]
): string {
  return JSON.stringify({ people, files }, null, 2);
}

export function parsePeopleBackupJson(
  raw: string
): { people: PersonProfile[]; files: MediaFileItem[] } | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const peopleRaw = Array.isArray(parsed.people) ? parsed.people : null;
    const filesRaw = Array.isArray(parsed.files) ? parsed.files : null;
    if (!peopleRaw && !filesRaw) return null;

    const people: PersonProfile[] = (peopleRaw ?? []).map((item) => {
      const p = item as Record<string, unknown>;
      return {
        id: String(p.id ?? crypto.randomUUID()),
        name: String(p.name ?? ''),
        role: String(p.role ?? ''),
        location: String(p.location ?? ''),
        phone: typeof p.phone === 'string' && p.phone.trim() ? p.phone : undefined,
        instagram:
          typeof p.instagram === 'string' && p.instagram.trim()
            ? p.instagram
            : undefined,
        whatsapp:
          typeof p.whatsapp === 'string' && p.whatsapp.trim()
            ? p.whatsapp
            : undefined,
        email: typeof p.email === 'string' && p.email.trim() ? p.email : undefined,
        dateOfBirth:
          typeof p.dateOfBirth === 'string' && p.dateOfBirth.trim()
            ? p.dateOfBirth
            : undefined,
        school:
          typeof p.school === 'string' && p.school.trim() ? p.school : undefined,
        college:
          typeof p.college === 'string' && p.college.trim()
            ? p.college
            : undefined,
        relationWithMe:
          typeof p.relationWithMe === 'string' && p.relationWithMe.trim()
            ? p.relationWithMe
            : undefined,
        notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes : undefined,
        categoryId: typeof p.categoryId === 'string' ? p.categoryId : null,
        isFavourite: Boolean(p.isFavourite),
        updatedAt: String(p.updatedAt ?? new Date().toISOString()),
        upcomingDate: typeof p.upcomingDate === 'string' ? p.upcomingDate : null,
        avatarBase64: typeof p.avatarBase64 === 'string' ? p.avatarBase64 : null,
        customFields: Array.isArray(p.customFields)
          ? p.customFields.map((f) => ({
              label: String((f as Record<string, unknown>).label ?? ''),
              value: String((f as Record<string, unknown>).value ?? ''),
            }))
          : [],
        entries: Array.isArray(p.entries)
          ? p.entries.map((e) => {
              const entry = e as Record<string, unknown>;
              return {
                id: String(entry.id ?? crypto.randomUUID()),
                title: String(entry.title ?? ''),
                content: String(entry.content ?? ''),
                type: entry.type === 'link' ? 'link' : 'note',
                createdAt: String(entry.createdAt ?? new Date().toISOString()),
              };
            })
          : [],
        isDeleted: Boolean(p.isDeleted),
        isSelf: p.isSelf === true ? true : undefined,
      };
    });

    const files: MediaFileItem[] = (filesRaw ?? []).map((item) => {
      const f = item as Record<string, unknown>;
      const cat = String(f.category ?? 'other');
      return {
        id: String(f.id ?? crypto.randomUUID()),
        name: String(f.name ?? 'File'),
        sizeBytes: Number(f.sizeBytes ?? 0),
        mimeType:
          typeof f.mimeType === 'string' && f.mimeType.trim()
            ? f.mimeType
            : undefined,
        category:
          cat === 'photo' || cat === 'document' || cat === 'audio'
            ? cat
            : 'other',
        uploadedAt: String(f.uploadedAt ?? new Date().toISOString()),
        personId: typeof f.personId === 'string' ? f.personId : null,
        previewBase64:
          typeof f.previewBase64 === 'string' ? f.previewBase64 : null,
        dataBase64:
          typeof f.dataBase64 === 'string' ? f.dataBase64 : null,
        isDeleted: Boolean(f.isDeleted),
      };
    });

    return { people, files };
  } catch {
    return null;
  }
}

export function serializeLinkItems(items: SavedLinkItem[]): string {
  return JSON.stringify(
    items.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      createdAt: item.createdAt,
      url: item.url ?? null,
      storeHost: item.host ?? null,
      storeName: item.storeName ?? null,
      price: item.price ?? null,
      note: item.note ?? null,
      purchased: Boolean(item.purchased),
      pinned: Boolean(item.pinned),
      imageUrl: item.imageUrl ?? null,
      imageDataUrl: item.imageDataUrl ?? null,
    }))
  );
}

export function deserializeLinkItems(raw: string | null): SavedLinkItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const r = item as Record<string, unknown>;
      const host =
        typeof r.storeHost === 'string'
          ? r.storeHost
          : typeof r.host === 'string'
          ? r.host
          : null;
      return {
        id: String(r.id ?? ''),
        name: String(r.name ?? ''),
        category: String(r.category ?? ''),
        createdAt: String(r.createdAt ?? new Date().toISOString()),
        url: typeof r.url === 'string' ? r.url : null,
        host,
        storeName:
          typeof r.storeName === 'string' && r.storeName.trim()
            ? r.storeName
            : detectStoreInfo(host)?.name ?? null,
        price: typeof r.price === 'string' && r.price.trim() ? r.price : null,
        note: typeof r.note === 'string' && r.note.trim() ? r.note : null,
        purchased: Boolean(r.purchased),
        pinned: Boolean(r.pinned),
        imageUrl: typeof r.imageUrl === 'string' ? r.imageUrl : null,
        imageDataUrl: typeof r.imageDataUrl === 'string' ? r.imageDataUrl : null,
      };
    });
  } catch {
    return [];
  }
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
