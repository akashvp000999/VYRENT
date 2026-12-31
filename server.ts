import dns from 'node:dns/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  extractPageMetadataFromHtml,
  isPrivateOrBlockedHostname,
  isPrivateOrBlockedIp,
} from './src/utils/linkImageExtractor';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 7500;
const MAX_HTML_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const HEADER_PROFILES: Array<Record<string, string>> = [
  {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/*;q=0.8,*/*;q=0.5',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
  },
  {
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,image/avif,image/webp,image/*;q=0.8,*/*;q=0.5',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
  },
];

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported URL scheme');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    throw new Error('Private or local address blocked');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve host');
  }
  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new Error('Resolved address is private or blocked');
    }
  }
  return parsed;
}

async function safeFetchWithRedirects(
  startUrl: string,
  headers: Record<string, string>
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const validated = await assertPublicHttpUrl(currentUrl);
    const response = await fetch(validated.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location')
    ) {
      void response.body?.cancel();
      if (hop === MAX_REDIRECTS) {
        throw new Error('Too many redirects');
      }
      const next = new URL(
        response.headers.get('location')!,
        validated.toString()
      );
      currentUrl = next.toString();
      continue;
    }

    return { response, finalUrl: validated.toString() };
  }
  throw new Error('Too many redirects');
}

async function readBoundedBytes(
  response: globalThis.Response,
  maxBytes: number
): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

async function fetchImageAsDataUrl(
  rawImageUrl: string,
  referer: string
): Promise<string | null> {
  const normalizedUrl = rawImageUrl.startsWith('//')
    ? `https:${rawImageUrl}`
    : rawImageUrl;
  const attempts: Array<Record<string, string>> = [
    {
      'User-Agent': HEADER_PROFILES[0]['User-Agent'],
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
      Referer: referer,
    },
    {
      'User-Agent': HEADER_PROFILES[1]['User-Agent'],
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
    },
  ];
  for (const headers of attempts) {
    try {
      const imgFetch = await safeFetchWithRedirects(normalizedUrl, headers);
      if (!imgFetch.response.ok) {
        void imgFetch.response.body?.cancel();
        continue;
      }
      const imgMime = (imgFetch.response.headers.get('content-type') || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const declaredLen = Number(
        imgFetch.response.headers.get('content-length') || 0
      );
      if (declaredLen > MAX_IMAGE_BYTES) {
        void imgFetch.response.body?.cancel();
        return null;
      }
      const isGenericOctet =
        !imgMime ||
        imgMime === 'application/octet-stream' ||
        imgMime === 'binary/octet-stream';
      if (!isGenericOctet && !ALLOWED_IMAGE_MIMES.has(imgMime)) {
        void imgFetch.response.body?.cancel();
        continue;
      }
      const bytes = await readBoundedBytes(
        imgFetch.response,
        MAX_IMAGE_BYTES + 1
      );
      if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
        continue;
      }
      let normalizedMime = isGenericOctet
        ? ''
        : imgMime === 'image/jpg'
        ? 'image/jpeg'
        : imgMime;
      if (!normalizedMime) {
        if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
          normalizedMime = 'image/jpeg';
        } else if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
          normalizedMime = 'image/png';
        } else if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
          normalizedMime = 'image/gif';
        } else if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') {
          normalizedMime = 'image/webp';
        } else {
          continue;
        }
      }
      return `data:${normalizedMime};base64,${bytes.toString('base64')}`;
    } catch {
      continue;
    }
  }
  return null;
}

function safeHostFromUrl(urlStr: string): string | null {
  try {
    return new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/link-image', async (req: Request, res: Response) => {
    const rawInput =
      typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawInput || rawInput.length > 2048) {
      res.status(400).json({ ok: false, error: 'Missing or invalid url' });
      return;
    }

    const withScheme = rawInput.includes('://')
      ? rawInput
      : `https://${rawInput}`;

    let validatedStart: URL;
    try {
      validatedStart = await assertPublicHttpUrl(withScheme);
    } catch {
      res.status(400).json({ ok: false, error: 'URL is not allowed' });
      return;
    }

    let bestImageUrl: string | null = null;
    let bestTitle: string | null = null;
    let resolvedFinalUrl: string = validatedStart.toString();

    try {
      for (const headers of HEADER_PROFILES) {
        let fetched: { response: globalThis.Response; finalUrl: string };
        try {
          fetched = await safeFetchWithRedirects(
            validatedStart.toString(),
            headers
          );
        } catch {
          continue;
        }
        resolvedFinalUrl = fetched.finalUrl;

        const contentType = (fetched.response.headers.get('content-type') || '')
          .split(';')[0]
          .trim()
          .toLowerCase();

        if (!fetched.response.ok) {
          void fetched.response.body?.cancel();
          continue;
        }

        // Direct image URL
        if (ALLOWED_IMAGE_MIMES.has(contentType)) {
          const contentLen = Number(
            fetched.response.headers.get('content-length') || 0
          );
          let imageDataUrl: string | null = null;
          if (contentLen <= MAX_IMAGE_BYTES) {
            const imgBuf = await readBoundedBytes(
              fetched.response,
              MAX_IMAGE_BYTES + 1
            );
            if (imgBuf.length > 0 && imgBuf.length <= MAX_IMAGE_BYTES) {
              const normalizedMime =
                contentType === 'image/jpg' ? 'image/jpeg' : contentType;
              imageDataUrl = `data:${normalizedMime};base64,${imgBuf.toString('base64')}`;
            }
          } else {
            void fetched.response.body?.cancel();
          }
          res.status(200).json({
            ok: true,
            imageUrl: resolvedFinalUrl,
            imageDataUrl,
            title: null,
            finalUrl: resolvedFinalUrl,
            finalHost: safeHostFromUrl(resolvedFinalUrl),
          });
          return;
        }

        if (
          contentType &&
          !contentType.includes('html') &&
          !contentType.includes('xml') &&
          !contentType.includes('text/plain')
        ) {
          void fetched.response.body?.cancel();
          continue;
        }

        const htmlBuf = await readBoundedBytes(
          fetched.response,
          MAX_HTML_BYTES
        );
        const html = htmlBuf.toString('utf8');
        if (!html.includes('<')) continue;
        const meta = extractPageMetadataFromHtml(html, resolvedFinalUrl);
        if (!bestTitle && meta.title) bestTitle = meta.title;
        if (!bestImageUrl && meta.imageUrl) {
          bestImageUrl = meta.imageUrl;
          break;
        }
      }

      if (!bestImageUrl) {
        res.status(200).json({
          ok: false,
          imageUrl: null,
          imageDataUrl: null,
          title: bestTitle,
          finalUrl: resolvedFinalUrl,
          finalHost: safeHostFromUrl(resolvedFinalUrl),
          error: 'No image found on page — upload one manually',
        });
        return;
      }

      const imageDataUrl = await fetchImageAsDataUrl(
        bestImageUrl,
        resolvedFinalUrl
      );

      res.status(200).json({
        ok: true,
        imageUrl: bestImageUrl,
        imageDataUrl,
        title: bestTitle,
        finalUrl: resolvedFinalUrl,
        finalHost: safeHostFromUrl(resolvedFinalUrl),
      });
    } catch {
      res.status(200).json({
        ok: false,
        imageUrl: null,
        imageDataUrl: null,
        title: bestTitle,
        finalUrl: resolvedFinalUrl,
        finalHost: safeHostFromUrl(resolvedFinalUrl),
        error: 'Could not fetch preview image',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Data Vault server listening on http://localhost:${PORT}`);
  });
}

void startServer();
