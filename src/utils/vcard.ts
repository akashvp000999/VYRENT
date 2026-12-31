import type { PersonProfile } from '../types/vault';
import { createId } from './linkParser';

export interface ParsedContactCard {
  name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  dateOfBirth?: string;
  location?: string;
  role?: string;
  school?: string;
  college?: string;
  instagram?: string;
  notes?: string;
  avatarBase64?: string | null;
  extraFields: Array<{ label: string; value: string }>;
  extraLinks: Array<{ title: string; url: string }>;
}

/** Unfolds RFC 2425/6350 folded lines (CRLF/LF followed by space or tab). */
export function unfoldVCardLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length > 0) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

/** Basic quoted-printable UTF-8 decoder for vCard 2.1 fields. */
function decodeQuotedPrintable(input: string): string {
  const softUnwrapped = input.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < softUnwrapped.length; i += 1) {
    const ch = softUnwrapped[i];
    if (
      ch === '=' &&
      i + 2 < softUnwrapped.length &&
      /^[0-9A-Fa-f]{2}$/.test(softUnwrapped.slice(i + 1, i + 3))
    ) {
      bytes.push(Number.parseInt(softUnwrapped.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = softUnwrapped.charCodeAt(i);
      if (code < 128) {
        bytes.push(code);
      } else {
        const encoded = new TextEncoder().encode(ch);
        for (const b of encoded) bytes.push(b);
      }
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
  } catch {
    return input;
  }
}

function unescapeVCardValue(val: string): string {
  return val
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function escapeVCardValue(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function normalizeBirthday(raw: string): string {
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) return cleaned.slice(0, 10);
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(cleaned);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  if (/^--\d{2}-?\d{2}$/.test(cleaned)) {
    const digits = cleaned.replace(/[^0-9]/g, '');
    return `${digits.slice(0, 2)}-${digits.slice(2, 4)}`;
  }
  return cleaned;
}

function extractInstagramHandleOrUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(trimmed);
  if (match?.[1]) return `@${match[1]}`;
  return trimmed;
}

function splitPropertyLine(line: string): {
  propName: string;
  params: Record<string, string>;
  value: string;
} | null {
  const colonIdx = line.indexOf(':');
  if (colonIdx === -1) return null;
  const header = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);
  const parts = header.split(';');
  const rawName = parts[0]?.trim() ?? '';
  // Strip optional group prefix like "item1.TEL"
  const propName = (rawName.includes('.') ? rawName.split('.').pop() ?? rawName : rawName).toUpperCase();
  const params: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 1) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const eqIdx = seg.indexOf('=');
    if (eqIdx === -1) {
      // vCard 2.1 bare parameters like "CELL", "PREF", "BASE64", "JPEG"
      const upper = seg.toUpperCase();
      if (upper === 'BASE64' || upper === 'B' || upper === 'QUOTED-PRINTABLE') {
        params.ENCODING = upper;
      } else if (['JPEG', 'JPG', 'PNG', 'GIF', 'WEBP'].includes(upper)) {
        params.TYPE = upper;
      } else {
        params.TYPE = params.TYPE ? `${params.TYPE},${upper}` : upper;
      }
    } else {
      const k = seg.slice(0, eqIdx).trim().toUpperCase();
      const v = seg.slice(eqIdx + 1).trim().replace(/^"|"$/g, '');
      params[k] = params[k] && k === 'TYPE' ? `${params[k]},${v}` : v;
    }
  }
  return { propName, params, value };
}

function inferImageMimeFromParams(params: Record<string, string>, base64: string): string {
  const t = (params.TYPE ?? params.MEDIATYPE ?? '').toLowerCase();
  if (t.includes('png')) return 'image/png';
  if (t.includes('webp')) return 'image/webp';
  if (t.includes('gif')) return 'image/gif';
  if (t.includes('jpeg') || t.includes('jpg')) return 'image/jpeg';
  // Sniff magic byte prefix of base64 payload
  if (base64.startsWith('iVBOR')) return 'image/png';
  if (base64.startsWith('R0lGOD')) return 'image/gif';
  if (base64.startsWith('UklGR')) return 'image/webp';
  return 'image/jpeg';
}

function parseAddress(rawVal: string): string {
  // ADR format: PO Box;Extended;Street;Locality/City;Region/State;Postal;Country
  const parts = rawVal.split(';').map((p) => unescapeVCardValue(p));
  const meaningful = parts.filter((p) => p.length > 0);
  return meaningful.join(', ');
}

/**
 * Parses a vCard (.vcf) file containing one or more contacts (2.1 / 3.0 / 4.0)
 * and extracts every available field so contacts auto-fill completely.
 */
export function parseVCards(rawText: string): ParsedContactCard[] {
  const lines = unfoldVCardLines(rawText);
  const contacts: ParsedContactCard[] = [];
  let current: ParsedContactCard | null = null;
  let phones: string[] = [];
  let emails: string[] = [];
  let orgText = '';
  let titleText = '';

  const flush = () => {
    if (!current) return;
    if (phones.length > 0) {
      current.phone = phones[0];
      if (!current.whatsapp) current.whatsapp = phones[0];
      for (let i = 1; i < phones.length; i += 1) {
        current.extraFields.push({ label: `Phone ${i + 1}`, value: phones[i] });
      }
    }
    if (emails.length > 0) {
      current.email = emails[0];
      for (let i = 1; i < emails.length; i += 1) {
        current.extraFields.push({ label: `Email ${i + 1}`, value: emails[i] });
      }
    }
    if (titleText || orgText) {
      const combined = [titleText, orgText].filter(Boolean).join(' · ');
      current.role = combined;
      if (/school|high school|academy/i.test(orgText) && !current.school) {
        current.school = orgText;
      } else if (/college|university|institute|iit|nit/i.test(orgText) && !current.college) {
        current.college = orgText;
      }
    }
    if (!current.name && current.phone) current.name = current.phone;
    if (!current.name && current.email) current.name = current.email.split('@')[0];
    if (current.name.trim()) {
      contacts.push(current);
    }
    current = null;
    phones = [];
    emails = [];
    orgText = '';
    titleText = '';
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      current = {
        name: '',
        extraFields: [],
        extraLinks: [],
      };
      phones = [];
      emails = [];
      orgText = '';
      titleText = '';
      continue;
    }
    if (/^END:VCARD$/i.test(trimmed)) {
      flush();
      continue;
    }
    if (!current) continue;

    const parsed = splitPropertyLine(line);
    if (!parsed) continue;
    const { propName, params } = parsed;
    const isQp = (params.ENCODING ?? '').toUpperCase() === 'QUOTED-PRINTABLE';
    const rawValue = isQp ? decodeQuotedPrintable(parsed.value) : parsed.value;
    const value = unescapeVCardValue(rawValue);
    if (!value) continue;

    switch (propName) {
      case 'FN': {
        current.name = value;
        break;
      }
      case 'N': {
        if (!current.name) {
          // Last;First;Middle;Prefix;Suffix
          const segs = rawValue.split(';').map((s) => unescapeVCardValue(s));
          const formatted = [segs[3], segs[1], segs[2], segs[0], segs[4]]
            .filter(Boolean)
            .join(' ')
            .trim();
          if (formatted) current.name = formatted;
        }
        break;
      }
      case 'NICKNAME': {
        current.extraFields.push({ label: 'Nickname', value });
        break;
      }
      case 'TEL': {
        const cleaned = value.replace(/^tel:/i, '').trim();
        if (!cleaned) break;
        const typeUpper = (params.TYPE ?? '').toUpperCase();
        if (typeUpper.includes('WHATSAPP') && !current.whatsapp) {
          current.whatsapp = cleaned;
        }
        if (!phones.includes(cleaned)) {
          phones.push(cleaned);
        }
        break;
      }
      case 'EMAIL': {
        const cleaned = value.replace(/^mailto:/i, '').trim();
        if (cleaned && !emails.includes(cleaned)) {
          emails.push(cleaned);
        }
        break;
      }
      case 'BDAY': {
        current.dateOfBirth = normalizeBirthday(value);
        break;
      }
      case 'ANNIVERSARY': {
        current.extraFields.push({
          label: 'Anniversary',
          value: normalizeBirthday(value),
        });
        break;
      }
      case 'ADR': {
        const addr = parseAddress(rawValue);
        if (addr) {
          if (!current.location) current.location = addr;
          else current.extraFields.push({ label: 'Address', value: addr });
        }
        break;
      }
      case 'ORG': {
        const orgClean = rawValue
          .split(';')
          .map((s) => unescapeVCardValue(s))
          .filter(Boolean)
          .join(' · ');
        if (orgClean) orgText = orgClean;
        break;
      }
      case 'TITLE': {
        titleText = value;
        break;
      }
      case 'NOTE': {
        current.notes = current.notes ? `${current.notes}\n${value}` : value;
        break;
      }
      case 'URL': {
        if (/instagram\.com/i.test(value) && !current.instagram) {
          current.instagram = extractInstagramHandleOrUrl(value);
        } else if (/wa\.me|whatsapp\.com/i.test(value) && !current.whatsapp) {
          const digits = value.replace(/[^0-9+]/g, '');
          if (digits) current.whatsapp = digits;
        } else {
          current.extraLinks.push({ title: 'Website', url: value });
        }
        break;
      }
      case 'X-SOCIALPROFILE': {
        const typeUpper = (params.TYPE ?? '').toUpperCase();
        if (typeUpper.includes('INSTAGRAM') || /instagram\.com/i.test(value)) {
          if (!current.instagram) {
            current.instagram = extractInstagramHandleOrUrl(value);
          }
        } else if (typeUpper.includes('WHATSAPP')) {
          if (!current.whatsapp) current.whatsapp = value.replace(/^whatsapp:/i, '');
        } else {
          current.extraLinks.push({
            title: params.TYPE ? params.TYPE.split(',')[0] : 'Social',
            url: value,
          });
        }
        break;
      }
      case 'PHOTO': {
        const enc = (params.ENCODING ?? '').toUpperCase();
        if (value.startsWith('data:image/')) {
          current.avatarBase64 = value;
        } else if (enc === 'B' || enc === 'BASE64') {
          const compact = value.replace(/\s+/g, '');
          if (compact.length > 20) {
            const mime = inferImageMimeFromParams(params, compact);
            current.avatarBase64 = `data:${mime};base64,${compact}`;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  return contacts;
}

/** Converts parsed contact cards into VYRENT PersonProfile records, merging duplicates by phone/name when desired. */
export function buildPeopleFromVCards(
  cards: ParsedContactCard[],
  existingPeople: PersonProfile[]
): { nextPeople: PersonProfile[]; added: number; updated: number } {
  const next = [...existingPeople];
  let added = 0;
  let updated = 0;
  const now = new Date().toISOString();

  const normalizeDigits = (val?: string) => (val ?? '').replace(/\D+/g, '');

  for (const card of cards) {
    const cardPhoneDigits = normalizeDigits(card.phone);
    const cardNameLower = card.name.trim().toLowerCase();

    const matchIdx = next.findIndex((p) => {
      if (p.isDeleted) return false;
      if (cardPhoneDigits.length >= 7) {
        const existingDigits = normalizeDigits(p.phone);
        if (
          existingDigits.length >= 7 &&
          existingDigits.slice(-10) === cardPhoneDigits.slice(-10)
        ) {
          return true;
        }
      }
      return p.name.trim().toLowerCase() === cardNameLower && !p.isSelf;
    });

    if (matchIdx >= 0) {
      const existing = next[matchIdx];
      const existingLabels = new Set(
        existing.customFields.map((f) => `${f.label.toLowerCase()}:${f.value.toLowerCase()}`)
      );
      const mergedCustomFields = [
        ...existing.customFields,
        ...card.extraFields.filter(
          (f) => !existingLabels.has(`${f.label.toLowerCase()}:${f.value.toLowerCase()}`)
        ),
      ];
      const existingUrls = new Set(existing.entries.map((e) => e.content.toLowerCase()));
      const mergedEntries = [
        ...existing.entries,
        ...card.extraLinks
          .filter((l) => !existingUrls.has(l.url.toLowerCase()))
          .map((l) => ({
            id: createId(),
            title: l.title,
            content: l.url,
            type: 'link' as const,
            createdAt: now,
          })),
      ];

      next[matchIdx] = {
        ...existing,
        phone: existing.phone || card.phone,
        whatsapp: existing.whatsapp || card.whatsapp || card.phone,
        email: existing.email || card.email,
        dateOfBirth: existing.dateOfBirth || card.dateOfBirth,
        location: existing.location || card.location || '',
        role: existing.role || card.role || '',
        school: existing.school || card.school,
        college: existing.college || card.college,
        instagram: existing.instagram || card.instagram,
        notes: existing.notes || card.notes,
        avatarBase64: existing.avatarBase64 || card.avatarBase64 || null,
        customFields: mergedCustomFields,
        entries: mergedEntries,
        updatedAt: now,
      };
      updated += 1;
    } else {
      const created: PersonProfile = {
        id: createId(),
        name: card.name.trim(),
        role: card.role ?? '',
        location: card.location ?? '',
        phone: card.phone,
        whatsapp: card.whatsapp || card.phone,
        email: card.email,
        dateOfBirth: card.dateOfBirth,
        school: card.school,
        college: card.college,
        instagram: card.instagram,
        notes: card.notes,
        categoryId: null,
        isFavourite: false,
        updatedAt: now,
        upcomingDate: card.dateOfBirth ?? null,
        avatarBase64: card.avatarBase64 ?? null,
        customFields: card.extraFields,
        entries: card.extraLinks.map((l) => ({
          id: createId(),
          title: l.title,
          content: l.url,
          type: 'link' as const,
          createdAt: now,
        })),
        isDeleted: false,
      };
      next.unshift(created);
      added += 1;
    }
  }

  return { nextPeople: next, added, updated };
}

/** Generates a vCard 3.0 (.vcf) string for exporting contacts directly to system phone Contacts apps. */
export function exportPeopleToVCards(people: PersonProfile[]): string {
  const active = people.filter((p) => !p.isDeleted);
  const blocks: string[] = [];

  for (const p of active) {
    const lines: string[] = ['BEGIN:VCARD', 'VERSION:3.0'];
    const safeName = p.name.trim() || 'Unnamed Contact';
    const parts = safeName.split(/\s+/);
    const first = parts[0] ?? '';
    const last = parts.slice(1).join(' ');
    lines.push(`FN:${escapeVCardValue(safeName)}`);
    lines.push(`N:${escapeVCardValue(last)};${escapeVCardValue(first)};;;`);

    if (p.phone?.trim()) {
      lines.push(`TEL;TYPE=CELL:${p.phone.trim()}`);
    }
    if (p.whatsapp?.trim() && p.whatsapp.trim() !== p.phone?.trim()) {
      lines.push(`TEL;TYPE=WHATSAPP,CELL:${p.whatsapp.trim()}`);
    }
    if (p.email?.trim()) {
      lines.push(`EMAIL;TYPE=INTERNET:${p.email.trim()}`);
    }
    if (p.dateOfBirth?.trim()) {
      lines.push(`BDAY:${p.dateOfBirth.trim()}`);
    }
    if (p.location?.trim()) {
      lines.push(`ADR;TYPE=HOME:;;${escapeVCardValue(p.location.trim())};;;;`);
    }
    if (p.role?.trim()) {
      lines.push(`TITLE:${escapeVCardValue(p.role.trim())}`);
    }
    const orgParts = [p.college?.trim(), p.school?.trim()].filter(Boolean);
    if (orgParts.length > 0) {
      lines.push(`ORG:${escapeVCardValue(orgParts.join(' · '))}`);
    }
    if (p.instagram?.trim()) {
      const handle = p.instagram.trim().replace(/^@/, '');
      const igUrl = /^https?:\/\//i.test(handle)
        ? handle
        : `https://instagram.com/${handle}`;
      lines.push(`X-SOCIALPROFILE;TYPE=instagram:${igUrl}`);
    }

    const noteLines: string[] = [];
    if (p.relationWithMe?.trim()) noteLines.push(`Relation: ${p.relationWithMe.trim()}`);
    if (p.school?.trim()) noteLines.push(`School: ${p.school.trim()}`);
    if (p.college?.trim()) noteLines.push(`College: ${p.college.trim()}`);
    if (p.notes?.trim()) noteLines.push(p.notes.trim());
    for (const f of p.customFields) {
      if (f.label.trim() && f.value.trim()) {
        noteLines.push(`${f.label.trim()}: ${f.value.trim()}`);
      }
    }
    if (noteLines.length > 0) {
      lines.push(`NOTE:${escapeVCardValue(noteLines.join('\n'))}`);
    }

    for (const e of p.entries) {
      if (e.type === 'link' && e.content.trim()) {
        lines.push(`URL:${e.content.trim()}`);
      }
    }

    if (p.avatarBase64 && p.avatarBase64.startsWith('data:image/')) {
      const match = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/.exec(p.avatarBase64);
      if (match?.[1] && match[2]) {
        const type = match[1].toUpperCase().replace('JPG', 'JPEG');
        lines.push(`PHOTO;ENCODING=b;TYPE=${type}:${match[2]}`);
      }
    }

    lines.push('END:VCARD');
    blocks.push(lines.join('\r\n'));
  }

  return blocks.join('\r\n\r\n') + (blocks.length > 0 ? '\r\n' : '');
}

/** Returns true when the device/browser supports the Web Contact Picker API (Android Chrome). */
export function isContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    contacts?: {
      select?: (
        properties: string[],
        options?: { multiple?: boolean }
      ) => Promise<Array<Record<string, unknown>>>;
    };
  };
  return typeof nav.contacts?.select === 'function';
}

/** Opens the native phone Contacts picker (when supported) and returns ParsedContactCard records. */
export async function pickSystemPhoneContacts(): Promise<ParsedContactCard[]> {
  const nav = navigator as Navigator & {
    contacts?: {
      select?: (
        properties: string[],
        options?: { multiple?: boolean }
      ) => Promise<Array<Record<string, unknown>>>;
      getProperties?: () => Promise<string[]>;
    };
  };
  if (typeof nav.contacts?.select !== 'function') {
    throw new Error('Contact Picker not supported on this browser');
  }

  let availableProps = ['name', 'tel', 'email'];
  if (typeof nav.contacts.getProperties === 'function') {
    try {
      const supported = await nav.contacts.getProperties();
      availableProps = ['name', 'tel', 'email', 'address', 'icon'].filter((p) =>
        supported.includes(p)
      );
      if (availableProps.length === 0) availableProps = ['name', 'tel'];
    } catch {
      availableProps = ['name', 'tel', 'email'];
    }
  }

  const picked = await nav.contacts.select(availableProps, { multiple: true });
  const results: ParsedContactCard[] = [];

  for (const raw of picked) {
    const names = Array.isArray(raw.name) ? raw.name.filter((v): v is string => typeof v === 'string') : [];
    const tels = Array.isArray(raw.tel) ? raw.tel.filter((v): v is string => typeof v === 'string') : [];
    const emails = Array.isArray(raw.email) ? raw.email.filter((v): v is string => typeof v === 'string') : [];
    const addrs = Array.isArray(raw.address) ? raw.address : [];
    const icons = Array.isArray(raw.icon) ? raw.icon : [];

    let avatarBase64: string | null = null;
    if (icons[0] instanceof Blob) {
      avatarBase64 = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(icons[0] as Blob);
      });
    }

    let location: string | undefined;
    if (addrs[0] && typeof addrs[0] === 'object') {
      const a = addrs[0] as Record<string, unknown>;
      const parts = [a.addressLine, a.city, a.region, a.postalCode, a.country]
        .flatMap((v) => (Array.isArray(v) ? v : [v]))
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
      if (parts.length > 0) location = parts.join(', ');
    }

    const extraFields: Array<{ label: string; value: string }> = [];
    for (let i = 1; i < tels.length; i += 1) {
      extraFields.push({ label: `Phone ${i + 1}`, value: tels[i] });
    }
    for (let i = 1; i < emails.length; i += 1) {
      extraFields.push({ label: `Email ${i + 1}`, value: emails[i] });
    }

    const name = names[0]?.trim() || tels[0]?.trim() || emails[0]?.split('@')[0] || '';
    if (!name) continue;
    results.push({
      name,
      phone: tels[0]?.trim(),
      whatsapp: tels[0]?.trim(),
      email: emails[0]?.trim(),
      location,
      avatarBase64,
      extraFields,
      extraLinks: [],
    });
  }

  return results;
}
