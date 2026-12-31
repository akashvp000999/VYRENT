import type { MediaFileItem } from '../types/vault';

/**
 * Lightweight IndexedDB store for full binary file payloads (PDFs, images, audio, docs, etc.)
 * so large files never hit the ~5MB localStorage quota and are preserved completely in backups.
 */

const DB_NAME = 'data_vault_files_db_v1';
const STORE_NAME = 'file_blobs';

// Synchronous cache so images uploaded moments ago are immediately readable
// across tab switches even before an async IndexedDB write completes.
const blobMemoryCache = new Map<string, string>();
const deletedBlobKeys = new Set<string>();

function openFileDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putFileBlob(
  fileId: string,
  dataBase64: string
): Promise<boolean> {
  blobMemoryCache.set(fileId, dataBase64);
  deletedBlobKeys.delete(fileId);
  const db = await openFileDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataBase64, fileId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getFileBlob(fileId: string): Promise<string | null> {
  if (deletedBlobKeys.has(fileId)) return null;
  const cached = blobMemoryCache.get(fileId);
  if (cached) return cached;
  const db = await openFileDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(fileId);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val && !deletedBlobKeys.has(fileId)) {
          blobMemoryCache.set(fileId, val);
        }
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteFileBlob(fileId: string): Promise<void> {
  blobMemoryCache.delete(fileId);
  deletedBlobKeys.add(fileId);
  const db = await openFileDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAllFileBlobs(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const db = await openFileDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            if (
              typeof cursor.key === 'string' &&
              typeof cursor.value === 'string' &&
              !deletedBlobKeys.has(cursor.key)
            ) {
              out[cursor.key] = cursor.value;
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  for (const [k, v] of blobMemoryCache.entries()) {
    if (!deletedBlobKeys.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

export function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function inferMimeType(fileName: string, existingMime?: string): string {
  if (existingMime && existingMime.trim().length > 0) {
    return existingMime.trim();
  }
  const ext = fileName.includes('.')
    ? fileName.split('.').pop()?.toLowerCase() ?? ''
    : '';
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    flac: 'audio/flac',
    aac: 'audio/aac',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
  return map[ext] ?? 'application/octet-stream';
}

export function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
    const isBase64 = /;base64/i.test(header);
    if (isBase64) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  } catch {
    return null;
  }
}

export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Hands a saved file directly to the device's system app chooser (e.g. Music app for audio,
 * PDF viewer for PDFs, Gallery for images) via Web Share Files API when available,
 * falling back to opening a typed Blob URL in the system/browser handler.
 */
export async function openFileWithSystemApp(
  file: MediaFileItem
): Promise<{ ok: boolean; method: 'share' | 'blob' | 'none' }> {
  const dataUrl =
    file.dataBase64 ?? (await getFileBlob(file.id)) ?? file.previewBase64;
  if (!dataUrl) return { ok: false, method: 'none' };

  const mime = inferMimeType(file.name, file.mimeType);
  const blob = dataUrlToBlob(dataUrl, mime);
  if (!blob) {
    downloadDataUrl(dataUrl, file.name);
    return { ok: true, method: 'blob' };
  }

  // Prefer native OS app chooser ("Open with...") via Web Share API Level 2
  if (typeof File !== 'undefined' && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const shareFile = new File([blob], file.name, { type: mime });
      if (!navigator.canShare || navigator.canShare({ files: [shareFile] })) {
        await navigator.share({
          files: [shareFile],
          title: file.name,
        });
        return { ok: true, method: 'share' };
      }
    } catch (err) {
      // User dismissed chooser — do not force an unexpected fallback download
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: true, method: 'share' };
      }
    }
  }

  // Fallback: open typed Blob URL directly so browser/OS invokes PDF viewer, audio player, etc.
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  return { ok: true, method: 'blob' };
}
