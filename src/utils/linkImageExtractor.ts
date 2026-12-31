function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n)
        : '';
    });
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeBasicHtmlEntities(val.trim());
  }
  return attrs;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isBlockedIpv4Octets(o: [number, number, number, number]): boolean {
  const [a, b, c] = o;
  if (a === 0) return true; // 0.0.0.0/8 ("this" network)
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmark)
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

/**
 * Returns true if an IPv4 or IPv6 literal points to loopback, private,
 * link-local, metadata, multicast, or reserved address space.
 */
export function isPrivateOrBlockedIp(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!cleaned) return true;

  const v4 = parseIpv4Octets(cleaned);
  if (v4) {
    return isBlockedIpv4Octets(v4);
  }

  // IPv6 checks
  if (!cleaned.includes(':')) return false;

  if (cleaned === '::' || cleaned === '::1' || cleaned === '0:0:0:0:0:0:0:1') {
    return true;
  }

  // Dotted IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  const mappedDotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(cleaned);
  if (mappedDotted) {
    const mappedV4 = parseIpv4Octets(mappedDotted[1]);
    return mappedV4 ? isBlockedIpv4Octets(mappedV4) : true;
  }

  // Hex IPv4-mapped IPv6 e.g. ::ffff:7f00:1
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(cleaned);
  if (mappedHex) {
    const hi = Number.parseInt(mappedHex[1], 16);
    const lo = Number.parseInt(mappedHex[2], 16);
    return isBlockedIpv4Octets([
      (hi >> 8) & 0xff,
      hi & 0xff,
      (lo >> 8) & 0xff,
      lo & 0xff,
    ]);
  }

  // Unique local fc00::/7 (fc.. or fd..)
  if (/^f[cd][0-9a-f]{0,2}:/i.test(cleaned)) return true;
  // Link-local fe80::/10 (fe8., fe9., fea., feb.)
  if (/^fe[89ab][0-9a-f]?:/i.test(cleaned)) return true;
  // Multicast ff00::/8
  if (/^ff[0-9a-f]{0,2}:/i.test(cleaned)) return true;
  // Documentation 2001:db8::/32
  if (/^2001:0?db8:/i.test(cleaned)) return true;

  // Unspecified all-zeros IPv6
  if (/^[0:]+$/.test(cleaned)) return true;

  return false;
}

/**
 * Returns true if a hostname is localhost, internal, metadata, or a blocked IP.
 */
export function isPrivateOrBlockedHostname(rawHost: string): boolean {
  const host = rawHost
    .trim()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '')
    .toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata' ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  if (parseIpv4Octets(host) || host.includes(':')) {
    return isPrivateOrBlockedIp(host);
  }
  return false;
}

function resolveSafeCandidate(rawUrl: string, baseUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('blob:')
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    if (isPrivateOrBlockedHostname(resolved.hostname)) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function isLikelyTinyOrIconUrl(url: string, attrs: Record<string, string>): boolean {
  const lower = url.toLowerCase();
  const pathPart = lower.split('?')[0].split('#')[0];
  if (pathPart.endsWith('.svg') || pathPart.endsWith('.ico')) return true;
  if (
    /\/(favicon|spacer|pixel|tracking|tracker|beacon|1x1|blank|sprite|logo|loader|spinner|grey-pixel|transparent-pixel)\b/i.test(
      pathPart
    )
  ) {
    return true;
  }
  const w = Number.parseInt(attrs.width ?? '', 10);
  const h = Number.parseInt(attrs.height ?? '', 10);
  if ((Number.isFinite(w) && w > 0 && w < 64) || (Number.isFinite(h) && h > 0 && h < 64)) {
    return true;
  }
  return false;
}

function cleanPageTitle(rawTitle: string): string | null {
  const cleaned = decodeBasicHtmlEntities(rawTitle)
    .replace(/\s+/g, ' ')
    .replace(
      /\s*[-|–—:]\s*(?:Amazon(?:\.in|\.com|\.co\.[a-z]{2})?|Flipkart(?:\.com)?|Meesho|Myntra|Ajio|Nykaa|Snapdeal|Shopsy|Tata CLiQ|JioMart|Croma|Online Shopping.*|Buy Online.*)$/i,
      ''
    )
    .replace(/^Amazon(?:\.in|\.com)?\s*[:|-]\s*/i, '')
    .trim();

  if (
    cleaned.length < 2 ||
    /^(?:access denied|just a moment|robot check|attention required|verify you are human|error|404|403|sign in|login)/i.test(
      cleaned
    )
  ) {
    return null;
  }
  return cleaned.length > 120 ? cleaned.slice(0, 120).trim() : cleaned;
}

function extractImageFromJsonLdNode(
  node: unknown,
  baseUrl: string
): { imageUrl: string | null; title: string | null } {
  let imageUrl: string | null = null;
  let title: string | null = null;

  const pickImageValue = (val: unknown): string | null => {
    if (typeof val === 'string') {
      return resolveSafeCandidate(val, baseUrl);
    }
    if (Array.isArray(val)) {
      for (const entry of val) {
        const picked = pickImageValue(entry);
        if (picked) return picked;
      }
    }
    if (val && typeof val === 'object') {
      const rec = val as Record<string, unknown>;
      if (typeof rec.url === 'string') {
        return resolveSafeCandidate(rec.url, baseUrl);
      }
      if (typeof rec.contentUrl === 'string') {
        return resolveSafeCandidate(rec.contentUrl, baseUrl);
      }
    }
    return null;
  };

  const walk = (item: unknown) => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) {
      for (const child of item) walk(child);
      return;
    }
    const rec = item as Record<string, unknown>;
    if (!imageUrl && rec.image) {
      imageUrl = pickImageValue(rec.image);
    }
    if (
      !title &&
      typeof rec.name === 'string' &&
      (String(rec['@type'] ?? '').toLowerCase().includes('product') ||
        rec.image !== undefined)
    ) {
      title = cleanPageTitle(rec.name);
    }
    if (Array.isArray(rec['@graph'])) {
      walk(rec['@graph']);
    }
  };

  walk(node);
  return { imageUrl, title };
}

/**
 * Extracts both the best preview/product image URL and a clean title from an
 * HTML document (Open Graph, Twitter Cards, JSON-LD Product schema, Amazon
 * dynamic image attributes, link image_src, and raster <img> fallbacks).
 */
export function extractPageMetadataFromHtml(
  html: string,
  baseUrl: string
): { imageUrl: string | null; title: string | null } {
  if (!html || !baseUrl) return { imageUrl: null, title: null };

  const metaCandidates = new Map<string, string>();
  const metaRegex = /<meta\b[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const attrs = parseAttributes(metaMatch[0]);
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    const content = attrs.content;
    if (!key || !content) continue;
    if (!metaCandidates.has(key)) {
      metaCandidates.set(key, content);
    }
  }

  let imageUrl: string | null = null;
  let title: string | null = null;

  // 1. Open Graph / Twitter title
  const rawMetaTitle =
    metaCandidates.get('og:title') ||
    metaCandidates.get('twitter:title') ||
    metaCandidates.get('title');
  if (rawMetaTitle) {
    title = cleanPageTitle(rawMetaTitle);
  }

  // 2. Open Graph / Twitter image
  const priorityKeys = [
    'og:image:secure_url',
    'og:image',
    'og:image:url',
    'twitter:image',
    'twitter:image:src',
    'image',
  ];
  for (const key of priorityKeys) {
    const raw = metaCandidates.get(key);
    if (!raw) continue;
    const resolved = resolveSafeCandidate(raw, baseUrl);
    if (resolved && !isLikelyTinyOrIconUrl(resolved, {})) {
      imageUrl = resolved;
      break;
    }
  }

  // 3. JSON-LD schema (Product image & name — very common on Flipkart, Meesho, Myntra, Shopify)
  if (!imageUrl || !title) {
    const ldRegex =
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      const body = ldMatch[1]?.trim();
      if (!body || body.length > 200_000) continue;
      try {
        const parsed = JSON.parse(body);
        const found = extractImageFromJsonLdNode(parsed, baseUrl);
        if (!imageUrl && found.imageUrl) imageUrl = found.imageUrl;
        if (!title && found.title) title = found.title;
        if (imageUrl && title) break;
      } catch {
        // Skip malformed JSON-LD blocks
      }
    }
  }

  // 4. <link rel="image_src" href="...">
  if (!imageUrl) {
    const linkRegex = /<link\b[^>]*>/gi;
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = linkRegex.exec(html)) !== null) {
      const attrs = parseAttributes(linkMatch[0]);
      if (attrs.rel?.toLowerCase() === 'image_src' && attrs.href) {
        const resolved = resolveSafeCandidate(attrs.href, baseUrl);
        if (resolved) {
          imageUrl = resolved;
          break;
        }
      }
    }
  }

  // 5. Fallback to Amazon high-res attributes & first valid raster <img>
  if (!imageUrl) {
    const imgRegex = /<img\b[^>]*>/gi;
    let imgMatch: RegExpExecArray | null;
    while ((imgMatch = imgRegex.exec(html)) !== null) {
      const attrs = parseAttributes(imgMatch[0]);

      // Amazon product hero image attributes
      if (attrs['data-old-hires']) {
        const resolved = resolveSafeCandidate(attrs['data-old-hires'], baseUrl);
        if (resolved && !isLikelyTinyOrIconUrl(resolved, attrs)) {
          imageUrl = resolved;
          break;
        }
      }
      if (attrs['data-a-dynamic-image']) {
        try {
          const map = JSON.parse(attrs['data-a-dynamic-image']) as Record<
            string,
            unknown
          >;
          const entries = Object.entries(map).sort((a, b) => {
            const area = (val: unknown) => {
              if (!Array.isArray(val) || val.length < 2) return 0;
              const w = Number(val[0]);
              const h = Number(val[1]);
              return Number.isFinite(w) && Number.isFinite(h) ? w * h : 0;
            };
            return area(b[1]) - area(a[1]);
          });
          for (const [candidate] of entries) {
            const resolved = resolveSafeCandidate(candidate, baseUrl);
            if (resolved && !isLikelyTinyOrIconUrl(resolved, attrs)) {
              imageUrl = resolved;
              break;
            }
          }
          if (imageUrl) break;
        } catch {
          // Ignore invalid JSON attribute
        }
      }

      let src =
        attrs.src ||
        attrs['data-src'] ||
        attrs['data-original'] ||
        attrs['data-lazy'] ||
        '';
      if (!src && attrs.srcset) {
        src = attrs.srcset.split(',')[0]?.trim().split(/\s+/)[0] ?? '';
      }
      if (!src) continue;
      const resolved = resolveSafeCandidate(src, baseUrl);
      if (!resolved) continue;
      if (isLikelyTinyOrIconUrl(resolved, attrs)) continue;
      imageUrl = resolved;
      break;
    }
  }

  // 5b. Inline script / __NEXT_DATA__ / e-commerce CDN product image fallback
  if (!imageUrl) {
    const unescapedHtml = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
    const cdnPatterns: RegExp[] = [
      /https?:\/\/rukminim[0-9a-z.-]*\.flixcart\.com\/image\/[^\s"'<>\\)]+/gi,
      /https?:\/\/m\.media-amazon\.com\/images\/I\/[^\s"'<>\\)]+\.(?:jpg|jpeg|png|webp)/gi,
      /https?:\/\/images-na\.ssl-images-amazon\.com\/images\/I\/[^\s"'<>\\)]+\.(?:jpg|jpeg|png|webp)/gi,
      /https?:\/\/images\.meesho\.com\/images\/products\/[^\s"'<>\\)]+/gi,
      /https?:\/\/assets\.myntassets\.com\/[^\s"'<>\\)]+\.(?:jpg|jpeg|png|webp)/gi,
      /"(?:image|imageUrl|image_url|ogImage|primaryImage|thumbnail|thumbnailUrl)"\s*:\s*"(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)(?:\?[^"]*)?)"/gi,
    ];
    for (const pattern of cdnPatterns) {
      let m: RegExpExecArray | null;
      while ((m = pattern.exec(unescapedHtml)) !== null) {
        const candidate = m[1] || m[0];
        const resolved = resolveSafeCandidate(candidate, baseUrl);
        if (resolved && !isLikelyTinyOrIconUrl(resolved, {})) {
          imageUrl = resolved;
          break;
        }
      }
      if (imageUrl) break;
    }
  }

  // 6. <title> fallback
  if (!title) {
    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (titleMatch?.[1]) {
      title = cleanPageTitle(titleMatch[1]);
    }
  }

  return { imageUrl, title };
}

/**
 * Extracts the best preview/first image URL from an HTML document, resolving
 * relative URLs against baseUrl and rejecting unsafe or private targets.
 */
export function extractFirstImageUrlFromHtml(
  html: string,
  baseUrl: string
): string | null {
  return extractPageMetadataFromHtml(html, baseUrl).imageUrl;
}
