/**
 * Universal image loader & optimizer for Display Pictures (DP) and uploaded photos.
 * - Accepts every common format (JPEG, PNG, WebP, GIF, BMP, HEIC/HEIF, AVIF, SVG, JFIF).
 * - Resizes oversized phone photos (max 1024px) via canvas so they stay crisp for
 *   full-screen zoom while fitting smoothly inside IndexedDB and JSON backups.
 * - Falls back cleanly to raw DataURL if canvas decoding isn't supported for an exotic format.
 */

export const IMAGE_INPUT_ACCEPT =
  'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.avif,.svg,.jfif';

const MAX_IMAGE_EDGE = 1024;
const JPEG_QUALITY = 0.85;

function readAsDataUrl(file: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function isSvgFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return file.type === 'image/svg+xml' || lower.endsWith('.svg');
}

function isAnimatedGif(file: File): boolean {
  return file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
}

function canvasEncode(
  source: ImageBitmap | HTMLImageElement,
  width: number,
  height: number,
  preserveAlpha: boolean
): string | null {
  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height, 1));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (!preserveAlpha) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);
    if (preserveAlpha) {
      return canvas.toDataURL('image/png');
    }
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return null;
  }
}

function decodeViaImageElement(file: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(fallback);
        }
      }
    );
  });
}

function guessImageMime(file: File): string {
  if (file.type && file.type.startsWith('image/')) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.heic') || lower.endsWith('.heif')) return 'image/heic';
  return 'image/jpeg';
}

function normalizeImageDataUrl(raw: string, file: File): string {
  if (raw.startsWith('data:image/')) return raw;
  const commaIdx = raw.indexOf(',');
  if (raw.startsWith('data:') && commaIdx > 0) {
    const meta = raw.slice(5, commaIdx);
    const payload = raw.slice(commaIdx + 1);
    const isBase64 = meta.includes(';base64');
    const mime = guessImageMime(file);
    return `data:${mime}${isBase64 ? ';base64' : ''},${payload}`;
  }
  return raw;
}

export interface LoadedImageResult {
  ok: boolean;
  dataUrl: string | null;
  error?: string;
}

export async function loadCompatibleImage(file: File): Promise<LoadedImageResult> {
  if (!file || file.size === 0) {
    return { ok: false, dataUrl: null, error: 'Selected image is empty' };
  }

  // Preserve SVGs and small GIFs as-is so vectors/animations keep working
  if (isSvgFile(file) || (isAnimatedGif(file) && file.size <= 1_500_000)) {
    const raw = await withTimeout(readAsDataUrl(file), 5000, null);
    if (raw && raw.startsWith('data:')) {
      return { ok: true, dataUrl: normalizeImageDataUrl(raw, file) };
    }
  }

  const preserveAlpha =
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.png$/i.test(file.name) ||
    /\.webp$/i.test(file.name);

  // Primary path: createImageBitmap honors EXIF orientation on modern mobile browsers
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await withTimeout<ImageBitmap | null>(
        createImageBitmap(file, {
          imageOrientation: 'from-image',
        }),
        3500,
        null
      );
      if (bitmap) {
        const encoded = canvasEncode(
          bitmap,
          bitmap.width,
          bitmap.height,
          preserveAlpha
        );
        bitmap.close?.();
        if (encoded && encoded.startsWith('data:image/')) {
          return { ok: true, dataUrl: encoded };
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Secondary path: HTMLImageElement decode (timeout-guarded)
  const img = await withTimeout(decodeViaImageElement(file), 3500, null);
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const encoded = canvasEncode(
      img,
      img.naturalWidth,
      img.naturalHeight,
      preserveAlpha
    );
    if (encoded && encoded.startsWith('data:image/')) {
      return { ok: true, dataUrl: encoded };
    }
  }

  // Final fallback: raw DataURL normalized to an image MIME type
  const fallbackRaw = await withTimeout(readAsDataUrl(file), 6000, null);
  if (fallbackRaw && fallbackRaw.startsWith('data:')) {
    return { ok: true, dataUrl: normalizeImageDataUrl(fallbackRaw, file) };
  }

  return {
    ok: false,
    dataUrl: null,
    error: 'Could not read this image file',
  };
}
