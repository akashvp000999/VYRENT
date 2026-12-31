import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Folder,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { TabIcon } from './TabIcon';
import type { LinkVaultConfig, SavedLinkItem } from '../types/vault';
import { triggerHaptic } from '../utils/haptics';
import { loadCompatibleImage } from '../utils/imageLoader';
import {
  createId,
  detectStoreInfo,
  extractShareTextAndUrl,
  parseLinkInfo,
} from '../utils/linkParser';
import { isSafeHttpUrl } from '../utils/security';
import {
  deleteLinkItemImage,
  hydrateLinkItems,
  loadLinkItems,
  saveLinkItems,
} from '../utils/storage';

interface LinkVaultScreenProps {
  config: LinkVaultConfig;
  initialSharedUrl?: string | null;
  initialSharedTitle?: string | null;
  onBack: () => void;
  onToast: (message: string) => void;
}

interface LinkImageApiResponse {
  ok?: boolean;
  imageUrl?: string | null;
  imageDataUrl?: string | null;
  title?: string | null;
  finalUrl?: string | null;
  finalHost?: string | null;
  error?: string;
}

type WtbFilter = 'all' | 'to-buy' | 'bought' | 'categories';
type WebsiteFilter = 'all' | 'pinned' | 'categories';
type SortMode = 'newest' | 'name' | 'store';

function resolveDisplayImage(item: SavedLinkItem): string | null {
  if (
    typeof item.imageDataUrl === 'string' &&
    item.imageDataUrl.startsWith('data:image/')
  ) {
    return item.imageDataUrl;
  }
  if (typeof item.imageUrl === 'string' && isSafeHttpUrl(item.imageUrl)) {
    return item.imageUrl;
  }
  return null;
}

async function fetchLinkPreview(
  url: string,
  signal?: AbortSignal
): Promise<LinkImageApiResponse | null> {
  try {
    const res = await fetch(
      `/api/link-image?url=${encodeURIComponent(url)}`,
      { signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as LinkImageApiResponse;
    if (!data || typeof data !== 'object') return null;

    const safeRemote =
      typeof data.imageUrl === 'string' && isSafeHttpUrl(data.imageUrl)
        ? data.imageUrl
        : null;
    const safeData =
      typeof data.imageDataUrl === 'string' &&
      data.imageDataUrl.startsWith('data:image/')
        ? data.imageDataUrl
        : null;
    const safeFinalUrl =
      typeof data.finalUrl === 'string' && isSafeHttpUrl(data.finalUrl)
        ? data.finalUrl
        : null;

    return {
      ok: Boolean(data.ok && (safeRemote || safeData)),
      imageUrl: safeRemote,
      imageDataUrl: safeData,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null,
      finalUrl: safeFinalUrl,
      finalHost: typeof data.finalHost === 'string' ? data.finalHost : null,
      error: typeof data.error === 'string' ? data.error : undefined,
    };
  } catch {
    return null;
  }
}

export function LinkVaultScreen({
  config,
  initialSharedUrl,
  initialSharedTitle,
  onBack,
  onToast,
}: LinkVaultScreenProps) {
  const isWantToBuy = config.title === 'Want to Buy';
  const tabIconName = isWantToBuy ? 'want-to-buy' : 'website';
  const OpenIcon = isWantToBuy ? ShoppingBag : ExternalLink;

  const [filter, setFilter] = useState<WtbFilter | WebsiteFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [items, setItems] = useState<SavedLinkItem[]>(() =>
    loadLinkItems(config.storageKey)
  );
  const [lightboxItem, setLightboxItem] = useState<{
    src: string;
    title: string;
  } | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SavedLinkItem | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [categoryInput, setCategoryInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [resolvedUrlOverride, setResolvedUrlOverride] = useState<string | null>(null);
  const [resolvedHostOverride, setResolvedHostOverride] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState<string | null>(null);
  const [imageDataUrlInput, setImageDataUrlInput] = useState<string | null>(null);
  const [showImageUrlBox, setShowImageUrlBox] = useState(false);
  const [manualImageUrlInput, setManualImageUrlInput] = useState('');
  const [manualImageSet, setManualImageSet] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageFileLoading, setImageFileLoading] = useState(false);
  const [imageStatusMsg, setImageStatusMsg] = useState('');
  const [imageError, setImageError] = useState('');
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  const imageFileRef = useRef<HTMLInputElement>(null);
  const quickCardFileRef = useRef<HTMLInputElement>(null);
  const quickCardTargetIdRef = useRef<string | null>(null);
  const lastFetchedUrlRef = useRef<string>('');
  const fetchAbortRef = useRef<AbortController | null>(null);
  const manualImageSetRef = useRef(false);
  const imageDataUrlRef = useRef<string | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const nameInputRef = useRef('');
  const nameManuallyEditedRef = useRef(false);
  const itemsRef = useRef<SavedLinkItem[]>(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    manualImageSetRef.current = manualImageSet;
  }, [manualImageSet]);
  useEffect(() => {
    imageDataUrlRef.current = imageDataUrlInput;
  }, [imageDataUrlInput]);
  useEffect(() => {
    imageUrlRef.current = imageUrlInput;
  }, [imageUrlInput]);
  useEffect(() => {
    nameInputRef.current = nameInput;
  }, [nameInput]);
  useEffect(() => {
    nameManuallyEditedRef.current = nameManuallyEdited;
  }, [nameManuallyEdited]);

  // Hydrate full-resolution link images from IndexedDB without clobbering fresher in-memory updates
  useEffect(() => {
    let cancelled = false;
    setItems(loadLinkItems(config.storageKey));
    setFilter('all');
    setSelectedCategory(null);
    setQuery('');
    setSortMode('newest');
    setFailedImageIds({});
    const mergeHydrated = (hydrated: SavedLinkItem[]) => {
      setItems((prev) => {
        if (prev.length === 0) return hydrated;
        const dbMap = new Map(hydrated.map((i) => [i.id, i]));
        const inPrev = new Set(prev.map((i) => i.id));
        const merged = prev.map((item) => {
          const fromDb = dbMap.get(item.id);
          if (!fromDb) return item;
          if (!item.imageDataUrl && fromDb.imageDataUrl) {
            return { ...item, imageDataUrl: fromDb.imageDataUrl };
          }
          return item;
        });
        const extras = hydrated.filter((i) => !inPrev.has(i.id));
        return [...merged, ...extras];
      });
    };
    void hydrateLinkItems(config.storageKey).then((hydrated) => {
      if (!cancelled) mergeHydrated(hydrated);
    });
    const onStorage = () => {
      void hydrateLinkItems(config.storageKey).then((hydrated) => {
        if (!cancelled) setItems(hydrated);
      });
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
    };
  }, [config.storageKey]);

  const parsedPreview = useMemo(
    () => parseLinkInfo(linkInput, config.fallbackNameSuffix),
    [linkInput, config.fallbackNameSuffix]
  );

  const activeStore = useMemo(() => {
    return detectStoreInfo(
      resolvedHostOverride ||
        resolvedUrlOverride ||
        parsedPreview?.host ||
        parsedPreview?.normalizedUrl ||
        linkInput
    );
  }, [resolvedHostOverride, resolvedUrlOverride, parsedPreview, linkInput]);

  const runPreviewFetch = (targetUrl: string, force = false) => {
    if (!targetUrl || !isSafeHttpUrl(targetUrl)) return;
    if (!force && lastFetchedUrlRef.current === targetUrl) return;

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    lastFetchedUrlRef.current = targetUrl;
    setImageLoading(true);
    setImageError('');

    const store = detectStoreInfo(targetUrl);
    setImageStatusMsg(
      store
        ? `Fetching preview from ${store.name}…`
        : 'Fetching preview image…'
    );

    void fetchLinkPreview(targetUrl, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setImageLoading(false);

      if (!result) {
        if (!manualImageSetRef.current && !imageDataUrlRef.current) {
          setImageStatusMsg('Could not reach link — upload image manually');
        }
        return;
      }

      if (result.finalUrl) setResolvedUrlOverride(result.finalUrl);
      if (result.finalHost) setResolvedHostOverride(result.finalHost);

      if (
        result.title &&
        (!nameManuallyEditedRef.current || !nameInputRef.current.trim())
      ) {
        setNameInput(result.title);
      }

      // Never overwrite a manually uploaded or chosen image
      if (manualImageSetRef.current) return;

      if (result.ok && (result.imageDataUrl || result.imageUrl)) {
        setImageUrlInput(result.imageUrl ?? null);
        setImageDataUrlInput(result.imageDataUrl ?? null);
        imageUrlRef.current = result.imageUrl ?? null;
        imageDataUrlRef.current = result.imageDataUrl ?? null;
        setImageStatusMsg('Preview image ready');
      } else {
        setImageStatusMsg(
          result.error || 'No image found — try Auto or upload manually'
        );
      }
    });
  };

  const openAddSheet = (
    existing: SavedLinkItem | null = null,
    prefillUrl?: string | null,
    prefillTitle?: string | null
  ) => {
    fetchAbortRef.current?.abort();
    setImageLoading(false);
    setImageFileLoading(false);
    setImageError('');
    setImageStatusMsg('');
    setShowImageUrlBox(false);
    setManualImageUrlInput('');
    setResolvedUrlOverride(null);
    setResolvedHostOverride(null);
    setEditingItem(existing);

    if (existing) {
      setLinkInput(existing.url ?? '');
      setNameInput(existing.name);
      setNameManuallyEdited(true);
      nameInputRef.current = existing.name;
      nameManuallyEditedRef.current = true;
      setCategoryInput(existing.category);
      setPriceInput(existing.price ?? '');
      setNoteInput(existing.note ?? '');
      setImageUrlInput(existing.imageUrl ?? null);
      setImageDataUrlInput(existing.imageDataUrl ?? null);
      imageUrlRef.current = existing.imageUrl ?? null;
      imageDataUrlRef.current = existing.imageDataUrl ?? null;
      const hasExistingImg = Boolean(existing.imageDataUrl || existing.imageUrl);
      setManualImageSet(hasExistingImg);
      manualImageSetRef.current = hasExistingImg;
      lastFetchedUrlRef.current = hasExistingImg ? existing.url ?? '' : '';
      if (hasExistingImg) setImageStatusMsg('Saved image');
    } else {
      const raw = prefillUrl?.trim() ?? '';
      const extracted = extractShareTextAndUrl(raw);
      const urlVal = extracted.url ?? raw;
      setLinkInput(urlVal);
      const parsed = urlVal
        ? parseLinkInfo(urlVal, config.fallbackNameSuffix)
        : null;
      const initialName =
        prefillTitle?.trim() ||
        extracted.titleHint ||
        parsed?.suggestedName ||
        '';
      setNameInput(initialName);
      setNameManuallyEdited(Boolean(prefillTitle?.trim()));
      nameInputRef.current = initialName;
      nameManuallyEditedRef.current = Boolean(prefillTitle?.trim());
      setCategoryInput(selectedCategory ?? '');
      setPriceInput('');
      setNoteInput('');
      setImageUrlInput(null);
      setImageDataUrlInput(null);
      imageUrlRef.current = null;
      imageDataUrlRef.current = null;
      setManualImageSet(false);
      manualImageSetRef.current = false;
      lastFetchedUrlRef.current = '';
    }
    setSheetOpen(true);
  };

  useEffect(() => {
    if (initialSharedUrl && initialSharedUrl.trim()) {
      openAddSheet(null, initialSharedUrl, initialSharedTitle);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSharedUrl, initialSharedTitle]);

  // Automatically fetch first image + title when a valid link is entered/pasted
  useEffect(() => {
    if (!sheetOpen || manualImageSet) return;
    const targetUrl = parsedPreview?.normalizedUrl ?? '';
    if (!targetUrl || !isSafeHttpUrl(targetUrl)) {
      fetchAbortRef.current?.abort();
      setImageLoading(false);
      return;
    }
    if (lastFetchedUrlRef.current === targetUrl) return;

    const timer = window.setTimeout(() => {
      runPreviewFetch(targetUrl);
    }, 380);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen, manualImageSet, parsedPreview?.normalizedUrl]);

  useEffect(() => {
    return () => {
      fetchAbortRef.current?.abort();
    };
  }, []);

  const customCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const counts = useMemo(() => {
    const bought = items.filter((i) => i.purchased).length;
    const pinned = items.filter((i) => i.pinned).length;
    return {
      all: items.length,
      toBuy: items.length - bought,
      bought,
      pinned,
      categories: customCategories.length,
    };
  }, [items, customCategories.length]);

  const displayedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (filter === 'categories' && selectedCategory) {
        if (item.category !== selectedCategory) return false;
      } else if (isWantToBuy) {
        if (filter === 'to-buy' && item.purchased) return false;
        if (filter === 'bought' && !item.purchased) return false;
      } else {
        if (filter === 'pinned' && !item.pinned) return false;
      }

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.storeName ?? '').toLowerCase().includes(q) ||
        (item.host ?? '').toLowerCase().includes(q) ||
        (item.note ?? '').toLowerCase().includes(q) ||
        (item.price ?? '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (!isWantToBuy && Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      if (sortMode === 'name') {
        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      }
      if (sortMode === 'store') {
        const sa = (a.storeName || a.host || a.category || 'zzz').toLowerCase();
        const sb = (b.storeName || b.host || b.category || 'zzz').toLowerCase();
        return sa.localeCompare(sb) || a.name.localeCompare(b.name);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, filter, selectedCategory, isWantToBuy, query, sortMode]);

  const applyRawLinkInput = (rawValue: string, triggerImmediateFetch = false) => {
    const { url, titleHint } = extractShareTextAndUrl(rawValue);
    const cleanedLink = url ?? rawValue;
    setLinkInput(cleanedLink);
    setResolvedUrlOverride(null);
    setResolvedHostOverride(null);

    const parsed = parseLinkInfo(rawValue, config.fallbackNameSuffix);
    if (
      parsed &&
      (!nameManuallyEditedRef.current || !nameInputRef.current.trim()) &&
      !editingItem
    ) {
      const suggested = titleHint || parsed.suggestedName;
      setNameInput(suggested);
      nameInputRef.current = suggested;
    }
    // Preserve manually uploaded gallery image even when pasting or updating the link
    const hasCustomUpload = Boolean(imageDataUrlRef.current && manualImageSetRef.current);
    if (parsed && parsed.normalizedUrl !== lastFetchedUrlRef.current && !hasCustomUpload) {
      setManualImageSet(false);
      manualImageSetRef.current = false;
      if (triggerImmediateFetch) {
        runPreviewFetch(parsed.normalizedUrl, true);
      }
    }
  };

  const handlePasteLink = async () => {
    triggerHaptic('selection', true);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        applyRawLinkInput(text, true);
        const store = detectStoreInfo(text);
        if (store) {
          onToast(`${store.name} link detected`);
        }
      } else {
        onToast('Clipboard is empty');
      }
    } catch {
      onToast('Paste into the link field');
    }
  };

  const openImagePicker = () => {
    triggerHaptic('selection', true);
    setImageError('');
    if (imageFileRef.current) {
      imageFileRef.current.value = '';
      imageFileRef.current.click();
    }
  };

  const openQuickCardImagePicker = (itemId: string) => {
    triggerHaptic('selection', true);
    quickCardTargetIdRef.current = itemId;
    if (quickCardFileRef.current) {
      quickCardFileRef.current.value = '';
      quickCardFileRef.current.click();
    }
  };

  const handleQuickCardImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    const targetId = quickCardTargetIdRef.current;
    quickCardTargetIdRef.current = null;
    if (!file || !targetId) {
      input.value = '';
      return;
    }
    try {
      const loaded = await loadCompatibleImage(file);
      if (!loaded.ok || !loaded.dataUrl) {
        triggerHaptic('error', true);
        onToast(loaded.error || 'Could not load this image');
        return;
      }
      setFailedImageIds((prev) => {
        if (!prev[targetId]) return prev;
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      });
      const nextItems = itemsRef.current.map((it) =>
        it.id === targetId
          ? { ...it, imageDataUrl: loaded.dataUrl, imageUrl: null }
          : it
      );
      itemsRef.current = nextItems;
      setItems(nextItems);
      saveLinkItems(config.storageKey, nextItems);
      triggerHaptic('success', true);
      onToast('Image saved');
    } catch {
      triggerHaptic('error', true);
      onToast('Could not read this image file');
    } finally {
      input.value = '';
    }
  };

  const handleManualImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    // Lock out auto-fetch immediately before async decoding starts
    fetchAbortRef.current?.abort();
    setManualImageSet(true);
    manualImageSetRef.current = true;
    setImageError('');
    setImageLoading(false);
    setImageFileLoading(true);
    setImageStatusMsg('Loading image…');

    try {
      const loaded = await loadCompatibleImage(file);
      if (!loaded.ok || !loaded.dataUrl) {
        setImageError(loaded.error || 'Could not load this image');
        setImageStatusMsg('');
        const hasFallback = Boolean(imageDataUrlRef.current || imageUrlRef.current);
        setManualImageSet(hasFallback);
        manualImageSetRef.current = hasFallback;
        triggerHaptic('error', true);
        return;
      }

      setImageDataUrlInput(loaded.dataUrl);
      imageDataUrlRef.current = loaded.dataUrl;
      setImageUrlInput(null);
      imageUrlRef.current = null;
      setManualImageSet(true);
      manualImageSetRef.current = true;
      setImageStatusMsg('Custom image ready');
      triggerHaptic('success', true);
      onToast('Image added');
    } catch {
      setImageError('Could not read this image file');
      setImageStatusMsg('');
      triggerHaptic('error', true);
    } finally {
      setImageFileLoading(false);
      input.value = '';
    }
  };

  const handleApplyManualImageUrl = () => {
    const raw = manualImageUrlInput.trim();
    const candidate =
      raw && !raw.includes('://') ? `https://${raw}` : raw;
    if (!candidate || !isSafeHttpUrl(candidate)) {
      setImageError('Enter a valid image URL (e.g. https://...)');
      return;
    }
    fetchAbortRef.current?.abort();
    setImageError('');
    setManualImageSet(true);
    manualImageSetRef.current = true;
    setShowImageUrlBox(false);
    // Attach immediately so user sees feedback even if proxy fails
    setImageUrlInput(candidate);
    imageUrlRef.current = candidate;
    setImageDataUrlInput(null);
    imageDataUrlRef.current = null;
    setImageLoading(true);
    setImageStatusMsg('Caching image URL…');
    void fetchLinkPreview(candidate).then((res) => {
      setImageLoading(false);
      if (res?.imageDataUrl) {
        setImageDataUrlInput(res.imageDataUrl);
        imageDataUrlRef.current = res.imageDataUrl;
        setImageUrlInput(res.imageUrl ?? candidate);
        imageUrlRef.current = res.imageUrl ?? candidate;
        setImageStatusMsg('Custom image ready');
      } else {
        setImageStatusMsg('Image URL attached');
      }
    });
  };

  const handleRemoveImage = () => {
    fetchAbortRef.current?.abort();
    setImageLoading(false);
    setImageFileLoading(false);
    setImageDataUrlInput(null);
    imageDataUrlRef.current = null;
    setImageUrlInput(null);
    imageUrlRef.current = null;
    setManualImageSet(true);
    manualImageSetRef.current = true;
    setImageError('');
    setImageStatusMsg('Image removed');
    triggerHaptic('selection', true);
  };

  const handleRetryImageFetch = () => {
    const targetUrl =
      resolvedUrlOverride || parsedPreview?.normalizedUrl || linkInput.trim();
    if (!targetUrl || !isSafeHttpUrl(targetUrl)) {
      onToast('Paste a valid link first');
      return;
    }
    triggerHaptic('selection', true);
    setManualImageSet(false);
    runPreviewFetch(targetUrl, true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseLinkInfo(linkInput, config.fallbackNameSuffix);
    const finalName = nameInput.trim() || parsed?.suggestedName || '';
    if (!finalName) {
      onToast('Enter a name or valid link');
      triggerHaptic('error', true);
      return;
    }

    const finalCategory = categoryInput.trim();
    const finalUrl =
      resolvedUrlOverride ?? parsed?.normalizedUrl ?? (linkInput.trim() || null);
    const finalHost = resolvedHostOverride ?? parsed?.host ?? null;
    const detectedStore = detectStoreInfo(finalHost || finalUrl);
    const finalStoreName = detectedStore?.name ?? parsed?.storeName ?? null;
    const savedId = editingItem?.id ?? createId();

    const finalImageDataUrl = imageDataUrlRef.current ?? imageDataUrlInput;
    const finalImageUrl = imageUrlRef.current ?? imageUrlInput;
    const wasManualImage = manualImageSetRef.current || manualImageSet;

    let next: SavedLinkItem[];
    if (editingItem) {
      next = items.map((item) =>
        item.id === editingItem.id
          ? {
              ...item,
              name: finalName,
              category: finalCategory,
              url: finalUrl,
              host: finalHost,
              storeName: finalStoreName,
              price: priceInput.trim() || null,
              note: noteInput.trim() || null,
              imageUrl: finalImageUrl,
              imageDataUrl: finalImageDataUrl,
            }
          : item
      );
    } else {
      const newItem: SavedLinkItem = {
        id: savedId,
        name: finalName,
        category: finalCategory,
        createdAt: new Date().toISOString(),
        url: finalUrl,
        host: finalHost,
        storeName: finalStoreName,
        price: priceInput.trim() || null,
        note: noteInput.trim() || null,
        purchased: false,
        pinned: false,
        imageUrl: finalImageUrl,
        imageDataUrl: finalImageDataUrl,
      };
      next = [newItem, ...items];
    }

    setFailedImageIds((prev) => {
      if (!prev[savedId]) return prev;
      const copy = { ...prev };
      delete copy[savedId];
      return copy;
    });
    setItems(next);
    saveLinkItems(config.storageKey, next);
    setSheetOpen(false);
    setEditingItem(null);
    triggerHaptic('success', true);
    onToast(editingItem ? 'Updated' : 'Saved');

    // Background fetch if saved before preview finished
    if (
      finalUrl &&
      isSafeHttpUrl(finalUrl) &&
      !finalImageDataUrl &&
      !finalImageUrl &&
      !wasManualImage
    ) {
      const activeStorageKey = config.storageKey;
      void fetchLinkPreview(finalUrl).then((result) => {
        if (!result) return;
        const current = itemsRef.current;
        const idx = current.findIndex((i) => i.id === savedId);
        if (idx === -1) return;
        const existing = current[idx];
        const updatedItem: SavedLinkItem = {
          ...existing,
          url: result.finalUrl || existing.url,
          host: result.finalHost || existing.host,
          storeName:
            detectStoreInfo(result.finalHost || result.finalUrl)?.name ??
            existing.storeName,
          imageUrl: existing.imageUrl ?? result.imageUrl ?? null,
          imageDataUrl: existing.imageDataUrl ?? result.imageDataUrl ?? null,
        };
        const updated = [...current];
        updated[idx] = updatedItem;
        itemsRef.current = updated;
        setItems(updated);
        saveLinkItems(activeStorageKey, updated);
      });
    }
  };

  const handleToggleStatus = (item: SavedLinkItem) => {
    triggerHaptic('selection', true);
    const next = items.map((entry) => {
      if (entry.id !== item.id) return entry;
      if (isWantToBuy) {
        return { ...entry, purchased: !entry.purchased };
      }
      return { ...entry, pinned: !entry.pinned };
    });
    setItems(next);
    saveLinkItems(config.storageKey, next);
    if (isWantToBuy) {
      onToast(item.purchased ? 'Moved back to To Buy' : 'Marked as bought');
    } else {
      onToast(item.pinned ? 'Unpinned' : 'Pinned to top');
    }
  };

  const handleDelete = (id: string) => {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    saveLinkItems(config.storageKey, next);
    deleteLinkItemImage(id);
    triggerHaptic('medium', true);
    onToast('Removed');
  };

  const handleCopy = async (item: SavedLinkItem) => {
    if (!item.url) return;
    triggerHaptic('selection', true);
    try {
      await navigator.clipboard.writeText(item.url);
      onToast('Link copied');
    } catch {
      onToast('Could not copy link');
    }
  };

  const handleShare = async (item: SavedLinkItem) => {
    if (!item.url) return;
    triggerHaptic('selection', true);
    if (navigator.share) {
      try {
        await navigator.share({ title: item.name, url: item.url });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy(item);
  };

  const cycleSort = () => {
    triggerHaptic('selection', true);
    setSortMode((prev) =>
      prev === 'newest' ? 'name' : prev === 'name' ? 'store' : 'newest'
    );
  };

  const draftPreviewImage =
    imageDataUrlInput ||
    (imageUrlInput && isSafeHttpUrl(imageUrlInput) ? imageUrlInput : null);

  const filterTabs: Array<{ id: WtbFilter | WebsiteFilter; label: string; count: number }> =
    isWantToBuy
      ? [
          { id: 'all', label: 'All', count: counts.all },
          { id: 'to-buy', label: 'To Buy', count: counts.toBuy },
          { id: 'bought', label: 'Bought', count: counts.bought },
          { id: 'categories', label: 'Groups', count: counts.categories },
        ]
      : [
          { id: 'all', label: 'All', count: counts.all },
          { id: 'pinned', label: 'Pinned', count: counts.pinned },
          { id: 'categories', label: 'Groups', count: counts.categories },
        ];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <div className="flex-1 w-full max-w-2xl mx-auto px-4 pb-28">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-black/95 backdrop-blur-md pt-1 pb-2.5 border-b border-[#141416]">
          <div className="h-12 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection', true);
                if (filter === 'categories' && selectedCategory) {
                  setSelectedCategory(null);
                } else {
                  onBack();
                }
              }}
              aria-label="Back"
              className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1A] active:scale-95 transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {!(filter === 'categories' && selectedCategory) && (
              <TabIcon name={tabIconName} className="w-6 h-6" />
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-[19px] font-bold truncate leading-tight">
                {filter === 'categories' && selectedCategory
                  ? selectedCategory
                  : config.title}
              </h1>
            </div>
            <button
              type="button"
              onClick={cycleSort}
              aria-label={`Sort by ${sortMode}`}
              title={`Sort: ${sortMode}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121214] border border-[#242428] text-[12px] font-medium text-[#D1D1D6] hover:bg-[#1B1B1F] active:scale-95 transition cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="capitalize">{sortMode}</span>
            </button>
          </div>

          {/* Search Input */}
          {!(filter === 'categories' && !selectedCategory) && items.length > 0 && (
            <div className="mt-2 relative flex items-center">
              <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isWantToBuy
                    ? 'Search products, stores (Amazon, Flipkart…)'
                    : 'Search websites, categories, notes…'
                }
                aria-label={`Search ${config.title}`}
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#111113] border border-[#222226] focus:border-[#48484E] text-[13.5px] text-white placeholder-[#6E6E73] outline-none transition-colors [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Segmented Filter Tabs */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection', true);
                    setFilter(tab.id);
                    if (tab.id !== 'categories') setSelectedCategory(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold whitespace-nowrap border transition active:scale-95 cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#3B5BDB] text-white border-[#4C6EF5]'
                      : 'bg-[#171C28] text-[#9AA4B8] border-[#262E40] hover:text-white hover:bg-[#1F2636]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10.5px] tabular-nums ${
                      active ? 'text-white/85' : 'text-[#6E7A90]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Groups / Categories View */}
        {filter === 'categories' && !selectedCategory ? (
          customCategories.length === 0 ? (
            <div className="py-24 flex flex-col items-center text-center px-6">
              <Layers className="w-12 h-12 text-[#48484A] mb-3" />
              <h2 className="text-[17px] font-semibold text-white">
                No groups yet
              </h2>
              <p className="text-sm text-[#8E8E93] mt-1.5">
                Add a category when saving any item.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {customCategories.map((cat) => {
                const count = items.filter((e) => e.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection', true);
                      setSelectedCategory(cat);
                    }}
                    className="w-full flex items-center gap-3.5 px-4 py-4 rounded-[18px] bg-[#0E0E10] border border-[#232327] hover:bg-[#16161A] active:scale-[0.99] transition text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-[#1A1A1F] border border-[#2A2A30] flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5 text-white" />
                    </span>
                    <span className="flex-1 text-[15.5px] font-semibold text-white truncate">
                      {cat}
                    </span>
                    <span className="text-[12.5px] font-medium px-2 py-0.5 rounded-full bg-[#1C1C21] text-[#A1A1AA]">
                      {count}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#8E8E93]" />
                  </button>
                );
              })}
            </div>
          )
        ) : displayedItems.length === 0 ? (
          <div className="py-24 flex flex-col items-center text-center px-6">
            <TabIcon name={tabIconName} className="w-16 h-16 mb-4 opacity-90" />
            <h2 className="text-[17px] font-semibold text-white">
              {query.trim()
                ? 'No matching items'
                : filter === 'bought'
                ? 'Nothing bought yet'
                : filter === 'pinned'
                ? 'No pinned sites'
                : 'Nothing saved yet'}
            </h2>
            <p className="text-sm text-[#8E8E93] mt-1.5 max-w-xs">
              {query.trim()
                ? 'Try a different keyword or clear the search filter.'
                : config.emptySubtitle}
            </p>
            {!query.trim() && (
              <button
                type="button"
                onClick={() => openAddSheet()}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:bg-[#E5E5EA] active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {config.sheetTitleAdd}
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {displayedItems.map((item) => {
              const displayImg = failedImageIds[item.id]
                ? null
                : resolveDisplayImage(item);
              const store = detectStoreInfo(item.host || item.url || item.storeName);
              const hasValidUrl = Boolean(item.url && isSafeHttpUrl(item.url));
              const subtitleParts = [
                store?.name || item.host || '',
                item.price || item.category || '',
              ].filter(Boolean);

              return (
                <article
                  key={item.id}
                  className={`rounded-[18px] border transition flex flex-col overflow-hidden ${
                    item.purchased
                      ? 'bg-[#121722] border-[#222A3B] opacity-75'
                      : 'bg-[#1B2232] border-[#283145] hover:border-[#4C6EF5]'
                  }`}
                >
                  {/* Visual Preview Top Canvas (tap empty preview to upload image directly) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (displayImg) {
                        triggerHaptic('selection', true);
                        setLightboxItem({ src: displayImg, title: item.name });
                      } else {
                        openQuickCardImagePicker(item.id);
                      }
                    }}
                    aria-label={
                      displayImg
                        ? `View image for ${item.name}`
                        : `Upload image for ${item.name}`
                    }
                    title={displayImg ? 'View image' : 'Tap to upload image'}
                    className="relative w-full h-[108px] bg-white flex items-center justify-center shrink-0 overflow-hidden cursor-pointer active:opacity-90 transition"
                  >
                    {displayImg ? (
                      <img
                        src={displayImg}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImageIds((prev) => ({
                            ...prev,
                            [item.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : store ? (
                      <div className="flex flex-col items-center justify-center gap-1.5 px-2">
                        <span className="text-[18px] font-extrabold tracking-tight text-slate-900 leading-none">
                          {store.shortLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500">
                          <ImagePlus className="w-3.5 h-3.5" />
                          Add photo
                        </span>
                      </div>
                    ) : item.host ? (
                      <div className="flex flex-col items-center justify-center gap-1.5 px-2">
                        <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 text-[18px] font-bold uppercase flex items-center justify-center">
                          {item.host[0]}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500">
                          <ImagePlus className="w-3.5 h-3.5" />
                          Add photo
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-slate-500">
                        <ImagePlus className="w-6 h-6" />
                        <span className="text-[10.5px] font-medium">Add photo</span>
                      </div>
                    )}

                    {!isWantToBuy && item.pinned && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center">
                        <Pin className="w-3 h-3 text-amber-400 fill-amber-400" />
                      </span>
                    )}
                    {isWantToBuy && item.purchased && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-emerald-600/95 text-[10px] font-bold text-white">
                        Bought
                      </span>
                    )}
                  </button>

                  {/* Dark Slate Footer */}
                  <div className="p-2.5 flex flex-col flex-1 justify-between gap-2">
                    <div className="min-w-0">
                      <h3
                        className={`text-[13.5px] font-bold leading-snug line-clamp-2 ${
                          item.purchased ? 'line-through text-[#9AA4B8]' : 'text-white'
                        }`}
                      >
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-[#9AA4B8] mt-0.5 truncate tabular-nums">
                        {subtitleParts.length > 0
                          ? subtitleParts.join(' · ')
                          : item.note
                          ? item.note
                          : isWantToBuy
                          ? 'Saved item'
                          : 'Saved link'}
                      </p>
                    </div>

                    {/* Compact 2-row Card Controls */}
                    <div className="space-y-1.5 pt-1.5 border-t border-[#263044]">
                      <div className="flex items-center gap-1.5">
                        {hasValidUrl && (
                          <a
                            href={item.url!}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => triggerHaptic('light', true)}
                            aria-label={`${config.openActionTooltip} ${item.name}`}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white text-slate-900 text-[11.5px] font-semibold hover:bg-[#E5E5EA] active:scale-95 transition whitespace-nowrap"
                          >
                            <OpenIcon className="w-3 h-3 shrink-0" />
                            <span>{config.openActionTooltip}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          aria-label={
                            isWantToBuy
                              ? item.purchased
                                ? 'Mark as not bought'
                                : 'Mark as bought'
                              : item.pinned
                              ? 'Unpin website'
                              : 'Pin website'
                          }
                          className={`${hasValidUrl ? '' : 'flex-1'} inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11.5px] font-medium border active:scale-95 transition cursor-pointer whitespace-nowrap ${
                            (isWantToBuy ? item.purchased : item.pinned)
                              ? 'bg-[#3B5BDB] text-white border-[#4C6EF5]'
                              : 'bg-[#121722] text-[#CBD5E1] border-[#2C374D] hover:text-white'
                          }`}
                        >
                          {isWantToBuy ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{item.purchased ? 'Bought' : 'Done'}</span>
                            </>
                          ) : (
                            <>
                              <Pin className="w-3 h-3" />
                              <span>{item.pinned ? 'Pinned' : 'Pin'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-0.5">
                          {hasValidUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(item)}
                                aria-label={`Copy link for ${item.name}`}
                                title="Copy link"
                                className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-white hover:bg-[#242D42] active:scale-90 transition cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleShare(item)}
                                aria-label={`Share ${item.name}`}
                                title="Share"
                                className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-white hover:bg-[#242D42] active:scale-90 transition cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openAddSheet(item)}
                            aria-label={`Edit ${item.name}`}
                            title="Edit"
                            className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-white hover:bg-[#242D42] active:scale-90 transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Delete ${item.name}`}
                            title="Delete"
                            className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-[#FF453A] hover:bg-[#2B1A20] active:scale-90 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <input
        ref={quickCardFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleQuickCardImagePick}
      />

      {/* Floating Add Button */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic('selection', true);
          openAddSheet();
        }}
        aria-label={config.sheetTitleAdd}
        className="fixed bottom-6 right-5 sm:right-8 z-30 w-14 h-14 rounded-full bg-[#F5F5F7] text-black flex items-center justify-center shadow-xl hover:bg-white active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Add/Edit Sheet */}
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-sheet-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
          onClick={() => setSheetOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#101012] border border-[#26262C] rounded-t-[26px] sm:rounded-[26px] px-5 pt-3.5 pb-6 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#3A3A40] mx-auto mb-3.5" />
            <div className="flex items-center justify-between mb-4">
              <h2
                id="vault-sheet-title"
                className="text-lg font-bold text-white"
              >
                {editingItem ? 'Edit Item' : config.sheetTitleAdd}
              </h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white hover:bg-[#1E1E24] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Image Preview Card */}
              <div className="p-3 rounded-[18px] bg-[#16161A] border border-[#282830]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={openImagePicker}
                    aria-label="Choose image from gallery"
                    className="relative w-16 h-16 rounded-2xl bg-[#222228] border border-[#34343C] flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:opacity-90 active:scale-95 transition"
                  >
                    {imageLoading || imageFileLoading ? (
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    ) : draftPreviewImage ? (
                      <img
                        src={draftPreviewImage}
                        alt="Item preview"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          if (!imageDataUrlRef.current) {
                            setImageUrlInput(null);
                            imageUrlRef.current = null;
                            setImageStatusMsg('Preview blocked — upload manually');
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="w-6 h-6 text-[#8E8E93]" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold text-white truncate">
                      {imageFileLoading || imageLoading
                        ? imageStatusMsg || 'Loading image…'
                        : draftPreviewImage
                        ? imageStatusMsg || 'Preview image ready'
                        : 'Item image'}
                    </div>
                    <p className="text-[11.5px] text-[#8E8E93] mt-0.5 leading-snug">
                      {imageStatusMsg && !imageLoading && !imageFileLoading && !draftPreviewImage
                        ? imageStatusMsg
                        : 'Auto-fills from link, gallery, or image URL'}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={openImagePicker}
                        className="px-2.5 py-1 rounded-lg bg-[#27272E] hover:bg-[#34343D] active:scale-95 text-[11.5px] font-medium text-white cursor-pointer select-none"
                      >
                        {draftPreviewImage ? 'Change' : 'Gallery'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowImageUrlBox((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-[#202026] hover:bg-[#2B2B33] active:scale-95 text-[11.5px] font-medium text-[#D1D1D6] cursor-pointer"
                      >
                        Image URL
                      </button>
                      {(parsedPreview?.normalizedUrl || resolvedUrlOverride) && (
                        <button
                          type="button"
                          onClick={handleRetryImageFetch}
                          disabled={imageLoading || imageFileLoading}
                          aria-label="Retry fetching image from link"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#202026] hover:bg-[#2B2B33] active:scale-95 text-[11.5px] font-medium text-[#D1D1D6] cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${imageLoading ? 'animate-spin' : ''}`} />
                          Auto
                        </button>
                      )}
                      {draftPreviewImage && (
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          aria-label="Remove image"
                          className="p-1 rounded-lg text-[#8E8E93] hover:text-[#FF453A] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {showImageUrlBox && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={manualImageUrlInput}
                      onChange={(e) => setManualImageUrlInput(e.target.value)}
                      placeholder="https://example.com/product.jpg"
                      aria-label="Direct image URL"
                      className="flex-1 bg-[#111114] border border-[#2F2F38] focus:border-white rounded-xl px-3 py-2 text-[12.5px] text-white placeholder-[#6E6E73] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyManualImageUrl}
                      className="px-3 py-2 rounded-xl bg-white text-black text-[12px] font-semibold cursor-pointer"
                    >
                      Use
                    </button>
                  </div>
                )}

                <input
                  ref={imageFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleManualImagePick}
                />
              </div>
              {imageError && (
                <p className="text-xs text-[#FF453A] px-1">{imageError}</p>
              )}

              {/* Link Input */}
              <div className="relative flex items-center">
                <label htmlFor="vault-link-input" className="sr-only">
                  {config.linkHint}
                </label>
                <input
                  id="vault-link-input"
                  type="text"
                  value={linkInput}
                  onChange={(e) => applyRawLinkInput(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text');
                    if (text) {
                      e.preventDefault();
                      applyRawLinkInput(text, true);
                    }
                  }}
                  placeholder={config.linkHint}
                  className="w-full bg-[#16161A] border border-[#2A2A32] focus:border-white rounded-[14px] pl-4 pr-12 py-3.5 text-[14px] text-white placeholder-[#6E6E73] outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={handlePasteLink}
                  aria-label="Paste link"
                  title="Paste from clipboard"
                  className="absolute right-2 p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#24242B] active:scale-90 transition cursor-pointer"
                >
                  <ClipboardPaste className="w-5 h-5" />
                </button>
              </div>

              {(parsedPreview || activeStore) && (
                <div className="px-3 py-2 rounded-xl bg-[#141418] border border-[#26262E] flex items-center gap-2">
                  <Link2 className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                  {activeStore && (
                    <span
                      className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${activeStore.badgeClass}`}
                    >
                      {activeStore.name}
                    </span>
                  )}
                  <span className="text-[12.5px] text-[#D1D1D6] truncate">
                    {nameInput.trim() ||
                      parsedPreview?.suggestedName ||
                      resolvedHostOverride ||
                      parsedPreview?.host}
                  </span>
                </div>
              )}

              <div>
                <label htmlFor="vault-name-input" className="sr-only">
                  {config.nameHint}
                </label>
                <input
                  id="vault-name-input"
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setNameManuallyEdited(true);
                  }}
                  placeholder={config.nameHint}
                  className="w-full bg-[#16161A] border border-[#2A2A32] focus:border-white rounded-[14px] px-4 py-3.5 text-[14.5px] text-white placeholder-[#6E6E73] outline-none"
                />
              </div>

              <div className={`grid gap-2.5 ${isWantToBuy ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <input
                  id="vault-category-input"
                  type="text"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder={config.categoryHint}
                  aria-label={config.categoryHint}
                  className="w-full bg-[#16161A] border border-[#2A2A32] focus:border-white rounded-[14px] px-3.5 py-3 text-[13.5px] text-white placeholder-[#6E6E73] outline-none"
                />
                {isWantToBuy && (
                  <input
                    id="vault-price-input"
                    type="text"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="Price (e.g. ₹1,499)"
                    aria-label="Price (optional)"
                    className="w-full bg-[#16161A] border border-[#2A2A32] focus:border-white rounded-[14px] px-3.5 py-3 text-[13.5px] text-white placeholder-[#6E6E73] outline-none"
                  />
                )}
              </div>

              {customCategories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {customCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection', true);
                        setCategoryInput(cat);
                      }}
                      className={`px-3 py-1 rounded-full text-xs border transition active:scale-95 cursor-pointer ${
                        categoryInput === cat
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-[#17171C] text-[#D1D1D6] border-[#2A2A32] hover:border-[#484852]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                id="vault-note-input"
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Note (optional — size, color, coupon, reminder…)"
                aria-label="Note"
                className="w-full bg-[#16161A] border border-[#2A2A32] focus:border-white rounded-[14px] px-3.5 py-2.5 text-[13.5px] text-white placeholder-[#6E6E73] outline-none resize-none"
              />
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex-1 py-3 rounded-[14px] bg-[#1A1A1F] border border-[#2C2C34] text-white font-medium hover:bg-[#24242B] active:scale-[0.98] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={imageFileLoading}
                className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold hover:bg-[#E5E5EA] active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
              >
                {imageFileLoading
                  ? 'Loading…'
                  : editingItem
                  ? 'Update'
                  : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview image"
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col items-center justify-center p-5"
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            aria-label="Close preview"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-[#1E1E24] text-white flex items-center justify-center hover:bg-[#2C2C34] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxItem.src}
            alt={lightboxItem.title}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[78vh] rounded-2xl object-contain border border-[#2E2E36]"
          />
          <p className="mt-3 text-sm font-medium text-[#D1D1D6] text-center max-w-sm truncate">
            {lightboxItem.title}
          </p>
        </div>
      )}
    </div>
  );
}
