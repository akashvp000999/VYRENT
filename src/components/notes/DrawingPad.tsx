import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Grid3X3,
  Highlighter,
  PenTool,
  Pin,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { NotePaperStyle } from '../../types/vault';
import { triggerHaptic } from '../../utils/haptics';

interface DrawingPadProps {
  initialPages: string[];
  paper: NotePaperStyle;
  title: string;
  aodPinned?: boolean;
  onTitleChange: (title: string) => void;
  onPagesChange: (pages: string[]) => void;
  onPaperChange: (paper: NotePaperStyle) => void;
  onAodPinChange?: (pinned: boolean) => void;
  onBack: () => void;
  onSaved?: (fileName: string) => void;
}

type Tool = 'pen' | 'marker' | 'eraser';
type Popover = 'none' | 'pen' | 'color' | 'eraser' | 'paper';

const SPEN_COLORS = [
  { hex: '#FFFFFF', label: 'White' },
  { hex: '#FFF3B0', label: 'Warm Chalk' },
  { hex: '#A8F0D8', label: 'Mint' },
  { hex: '#9BE2FF', label: 'Ice Blue' },
  { hex: '#FFB4A2', label: 'Coral' },
  { hex: '#F5C451', label: 'Ultra Gold' },
] as const;

const PEN_SIZES = [2, 3.5, 5.5, 8.5, 13] as const;
const ERASER_SIZES = [18, 34, 58] as const;
const PAPER_CYCLE: NotePaperStyle[] = ['black', 'dots', 'grid', 'ruled'];
const PAPER_LABELS: Record<NotePaperStyle, string> = {
  black: 'AMOLED',
  dots: 'Dots',
  grid: 'Grid',
  ruled: 'Ruled',
  blank: 'Blank',
};

const MAX_UNDO_STEPS = 25;

interface StrokeSample {
  x: number;
  y: number;
  pressure: number;
  time: number;
}

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  paper: NotePaperStyle
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  if (paper === 'dots') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    const gap = 26;
    for (let y = gap; y < h; y += gap) {
      for (let x = gap; x < w; x += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (paper === 'grid') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    const gap = 28;
    ctx.beginPath();
    for (let x = gap; x < w; x += gap) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = gap; y < h; y += gap) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
  } else if (paper === 'ruled') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.lineWidth = 1;
    const gap = 34;
    ctx.beginPath();
    for (let y = gap * 2; y < h; y += gap) {
      ctx.moveTo(20, y + 0.5);
      ctx.lineTo(w - 20, y + 0.5);
    }
    ctx.stroke();
  }
}

export function DrawingPad({
  initialPages,
  paper,
  title,
  aodPinned = false,
  onTitleChange,
  onPagesChange,
  onPaperChange,
  onAodPinChange,
  onBack,
  onSaved,
}: DrawingPadProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const pagesRef = useRef<string[]>(
    initialPages.length > 0 ? [...initialPages] : ['']
  );
  const [pageCount, setPageCount] = useState(pagesRef.current.length);
  const [pageIndex, setPageIndex] = useState(0);
  const pageIndexRef = useRef(0);

  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<string>('#FFFFFF');
  const [penSize, setPenSize] = useState<number>(3.5);
  const [eraserSize, setEraserSize] = useState<number>(34);
  const [popover, setPopover] = useState<Popover>('none');
  const [stylusOnly, setStylusOnly] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [aodClock, setAodClock] = useState(() => new Date());
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastSampleRef = useRef<StrokeSample | null>(null);
  const midPointRef = useRef<{ x: number; y: number } | null>(null);
  const currentWidthRef = useRef<number>(penSize);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);
  const canvasCssSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const titleRef = useRef(title);
  const paperRef = useRef<NotePaperStyle>(paper);
  const onPagesChangeRef = useRef(onPagesChange);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);
  useEffect(() => {
    paperRef.current = paper;
  }, [paper]);
  useEffect(() => {
    onPagesChangeRef.current = onPagesChange;
  }, [onPagesChange]);
  useEffect(() => {
    pageIndexRef.current = pageIndex;
  }, [pageIndex]);

  // Keep Screen Wake Lock active while writing a Quick Memo
  useEffect(() => {
    let active = true;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (active) wakeLockRef.current = sentinel;
          else void sentinel.release();
        })
        .catch(() => {
          // Wake lock not permitted or unsupported
        });
    }
    return () => {
      active = false;
      void wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
    };
  }, []);

  // Update Always-On Display clock only while pinned preview is enabled
  useEffect(() => {
    if (!aodPinned) return;
    setAodClock(new Date());
    const id = window.setInterval(() => setAodClock(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [aodPinned]);

  const syncUndoFlags = useCallback(() => {
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, []);

  const drawDataUrlToCanvas = useCallback((dataUrl: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.restore();

    if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current;
      if (!c) return;
      const context = c.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const cw = c.width / ratio;
      const ch = c.height / ratio;
      context.save();
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, cw, ch);
      const scale = Math.min(cw / img.width, ch / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      context.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      context.restore();
    };
    img.src = dataUrl;
  }, []);

  const resizeCanvas = useCallback((preserveExisting: boolean) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const rect = stage.getBoundingClientRect();
    const cssW = Math.max(240, Math.floor(rect.width));
    const cssH = Math.max(320, Math.floor(rect.height));
    if (
      preserveExisting &&
      cssW === canvasCssSizeRef.current.w &&
      cssH === canvasCssSizeRef.current.h
    ) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let snapshot: HTMLCanvasElement | null = null;
    if (preserveExisting && canvas.width > 0 && canvas.height > 0) {
      snapshot = document.createElement('canvas');
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext('2d', { willReadFrequently: true })?.drawImage(canvas, 0, 0);
    }

    canvasCssSizeRef.current = { w: cssW, h: cssH };
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (snapshot) {
      ctx.drawImage(snapshot, 0, 0, cssW, cssH);
    } else {
      const currentPageUrl = pagesRef.current[pageIndexRef.current] ?? '';
      if (currentPageUrl) {
        drawDataUrlToCanvas(currentPageUrl);
      }
    }
  }, [drawDataUrlToCanvas]);

  useEffect(() => {
    resizeCanvas(false);
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => resizeCanvas(true));
    observer.observe(stage);
    return () => observer.disconnect();
  }, [resizeCanvas]);

  const exportTransparentLayer = useCallback((): string => {
    const canvas = canvasRef.current;
    if (!canvas) return '';
    return canvas.toDataURL('image/png');
  }, []);

  const exportCompositePng = useCallback((): string => {
    const canvas = canvasRef.current;
    if (!canvas) return '';
    const composite = document.createElement('canvas');
    composite.width = canvas.width;
    composite.height = canvas.height;
    const cctx = composite.getContext('2d', { willReadFrequently: true });
    if (!cctx) return '';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cctx.save();
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperPattern(cctx, canvas.width / dpr, canvas.height / dpr, paperRef.current);
    cctx.restore();
    cctx.drawImage(canvas, 0, 0);
    return composite.toDataURL('image/png');
  }, []);

  const persistCurrentPage = useCallback(() => {
    const compositeUrl = exportCompositePng();
    const next = [...pagesRef.current];
    next[pageIndexRef.current] = compositeUrl;
    pagesRef.current = next;
    onPagesChangeRef.current(next);
  }, [exportCompositePng]);

  const saveUndoSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > MAX_UNDO_STEPS) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    syncUndoFlags();
  };

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>): StrokeSample => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : -1,
      time: performance.now(),
    };
  };

  const computeStrokeWidth = (sample: StrokeSample, prev: StrokeSample | null): number => {
    if (tool === 'eraser') return eraserSize;
    if (tool === 'marker') {
      const p = sample.pressure > 0 ? 0.75 + sample.pressure * 0.5 : 1;
      return penSize * 2.8 * p;
    }
    // Authentic S Pen stylus pressure curve
    if (sample.pressure > 0) {
      const curved = Math.pow(Math.min(1, Math.max(0.05, sample.pressure)), 0.72);
      const target = penSize * (0.38 + curved * 1.45);
      currentWidthRef.current = currentWidthRef.current * 0.65 + target * 0.35;
      return currentWidthRef.current;
    }
    // Velocity-sensitive natural handwriting for finger/mouse
    if (prev) {
      const dx = sample.x - prev.x;
      const dy = sample.y - prev.y;
      const dt = Math.max(1, sample.time - prev.time);
      const speed = Math.hypot(dx, dy) / dt; // px per ms
      const factor = Math.max(0.55, Math.min(1.22, 1.18 - speed * 0.28));
      const target = penSize * factor;
      currentWidthRef.current = currentWidthRef.current * 0.72 + target * 0.28;
      return currentWidthRef.current;
    }
    currentWidthRef.current = penSize;
    return penSize;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Stylus-only palm rejection mode
    if (stylusOnly && e.pointerType === 'touch') return;
    if (activePointerIdRef.current !== null) return;
    e.preventDefault();
    setPopover('none');
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    drawingRef.current = true;
    setIsDrawing(true);

    saveUndoSnapshot();
    const sample = getPointerPos(e);
    lastSampleRef.current = sample;
    midPointRef.current = { x: sample.x, y: sample.y };
    currentWidthRef.current = tool === 'eraser' ? eraserSize : penSize;

    const ctx = canvasRef.current?.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const width = computeStrokeWidth(sample, null);
      ctx.save();
      ctx.globalCompositeOperation =
        tool === 'eraser' ? 'destination-out' : 'source-over';
      ctx.globalAlpha = tool === 'marker' ? 0.34 : 1;
      ctx.fillStyle = tool === 'eraser' ? '#000000' : color;
      ctx.beginPath();
      ctx.arc(sample.x, sample.y, Math.max(0.8, width / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sample = getPointerPos(e);
    if (e.pointerType === 'pen') {
      setHoverPos({ x: sample.x, y: sample.y, visible: true });
    }
    if (!drawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const prev = lastSampleRef.current;
    const prevMid = midPointRef.current;
    const ctx = canvasRef.current?.getContext('2d', { willReadFrequently: true });
    if (!ctx || !prev || !prevMid) return;

    const nextMid = {
      x: (prev.x + sample.x) / 2,
      y: (prev.y + sample.y) / 2,
    };
    const width = computeStrokeWidth(sample, prev);

    ctx.save();
    ctx.globalCompositeOperation =
      tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = tool === 'marker' ? 0.34 : 1;
    ctx.strokeStyle = tool === 'eraser' ? '#000000' : color;
    ctx.lineWidth = Math.max(0.8, width);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prevMid.x, prevMid.y);
    ctx.quadraticCurveTo(prev.x, prev.y, nextMid.x, nextMid.y);
    ctx.stroke();
    ctx.restore();

    lastSampleRef.current = sample;
    midPointRef.current = nextMid;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsDrawing(false);
    lastSampleRef.current = null;
    midPointRef.current = null;
    persistCurrentPage();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    redoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    const prev = undoStackRef.current.pop()!;
    ctx.putImageData(prev, 0, 0);
    syncUndoFlags();
    triggerHaptic('selection', true);
    persistCurrentPage();
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    if (!canvas || redoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    const next = redoStackRef.current.pop()!;
    ctx.putImageData(next, 0, 0);
    syncUndoFlags();
    triggerHaptic('selection', true);
    persistCurrentPage();
  };

  const handleClearPage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    saveUndoSnapshot();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    ctx.restore();
    setPopover('none');
    triggerHaptic('medium', true);
    persistCurrentPage();
  };

  const switchToPage = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= pagesRef.current.length) return;
    if (targetIdx === pageIndexRef.current) return;
    persistCurrentPage();
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncUndoFlags();
    pageIndexRef.current = targetIdx;
    setPageIndex(targetIdx);
    const targetUrl = pagesRef.current[targetIdx] ?? '';
    drawDataUrlToCanvas(targetUrl);
    triggerHaptic('selection', true);
  };

  const handleAddPage = () => {
    persistCurrentPage();
    const nextPages = [...pagesRef.current, ''];
    pagesRef.current = nextPages;
    const newIdx = nextPages.length - 1;
    pageIndexRef.current = newIdx;
    setPageCount(nextPages.length);
    setPageIndex(newIdx);
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncUndoFlags();
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx?.save();
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx?.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      ctx?.restore();
    }
    onPagesChangeRef.current(nextPages);
    triggerHaptic('success', true);
  };

  const handleCyclePaper = () => {
    const idx = PAPER_CYCLE.indexOf(paper);
    const next = PAPER_CYCLE[(idx + 1) % PAPER_CYCLE.length];
    onPaperChange(next);
    triggerHaptic('selection', true);
  };

  const handleSaveAndDownload = () => {
    const compositeUrl = exportCompositePng();
    if (!compositeUrl) return;
    const nextPages = [...pagesRef.current];
    nextPages[pageIndexRef.current] = compositeUrl;
    pagesRef.current = nextPages;
    onPagesChangeRef.current(nextPages);

    const slug =
      (titleRef.current.trim() || 'screen-off-memo')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'screen-off-memo';
    const suffix = nextPages.length > 1 ? `-p${pageIndexRef.current + 1}` : '';
    const fileName = `${slug}${suffix}.png`;

    const link = document.createElement('a');
    link.href = compositeUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Keep transparent layer intact in case user continues erasing after save
    void exportTransparentLayer;
    triggerHaptic('success', true);
    onSaved?.(fileName);
  };

  const handleClose = () => {
    persistCurrentPage();
    triggerHaptic('selection', true);
    onBack();
  };

  const paperBgStyle: React.CSSProperties | undefined =
    paper === 'dots'
      ? {
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.16) 1.2px, transparent 1.2px)',
          backgroundSize: '26px 26px',
        }
      : paper === 'grid'
      ? {
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }
      : paper === 'ruled'
      ? {
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
          backgroundSize: '100% 34px',
        }
      : undefined;

  const formattedClock = aodClock.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const formattedDate = aodClock.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-40 bg-black text-white select-none overflow-hidden flex flex-col"
      role="application"
      aria-label="Quick Memo"
    >
      {/* Pure AMOLED Edge-to-Edge Drawing Surface */}
      <div
        ref={stageRef}
        className="relative flex-1 w-full bg-black overflow-hidden touch-none"
        style={paperBgStyle}
      >
        {/* Subtle Always On Display Preview Header when pinned */}
        {aodPinned && (
          <div className="pointer-events-none absolute top-16 left-0 right-0 flex flex-col items-center opacity-55">
            <div className="text-[42px] font-extralight tracking-[0.06em] leading-none text-white tabular-nums">
              {formattedClock}
            </div>
            <div className="mt-1 text-[12px] font-medium tracking-[0.12em] uppercase text-[#C7C7CC]">
              {formattedDate} · Pinned Memo
            </div>
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setHoverPos((h) => ({ ...h, visible: false }))}
          aria-label="Quick Memo canvas"
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
        />

        {/* Stylus Hover Cursor */}
        {hoverPos.visible && !isDrawing && (
          <span
            className="pointer-events-none absolute rounded-full border border-white/60 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: hoverPos.x,
              top: hoverPos.y,
              width: tool === 'eraser' ? eraserSize : Math.max(8, penSize * 2),
              height: tool === 'eraser' ? eraserSize : Math.max(8, penSize * 2),
              backgroundColor: tool === 'eraser' ? 'transparent' : `${color}33`,
            }}
          />
        )}
      </div>

      {/* Minimal One UI Floating Top Bar */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 px-3 pt-2.5 pb-2 flex items-center gap-2 transition-opacity duration-200 ${
          isDrawing ? 'opacity-20 pointer-events-none' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close Quick Memo"
          className="w-9 h-9 rounded-full bg-[#111113]/85 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:bg-[#1E1E22] active:scale-95 transition cursor-pointer shrink-0"
        >
          <X className="w-4.5 h-4.5" />
        </button>

        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Quick Memo"
          aria-label="Memo title"
          className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-white/90 placeholder-white/40 outline-none truncate px-1"
        />

        {/* Page Controls */}
        <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[#111113]/85 backdrop-blur-md border border-white/10 shrink-0">
          {pageCount > 1 && (
            <button
              type="button"
              onClick={() => switchToPage(pageIndex - 1)}
              disabled={pageIndex === 0}
              aria-label="Previous page"
              className="p-1 text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="text-[11px] font-semibold text-white/85 tabular-nums px-1">
            {pageIndex + 1}/{pageCount}
          </span>
          {pageCount > 1 && (
            <button
              type="button"
              onClick={() => switchToPage(pageIndex + 1)}
              disabled={pageIndex >= pageCount - 1}
              aria-label="Next page"
              className="p-1 text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleAddPage}
            aria-label="Add memo page"
            title="Add new page"
            className="p-1 text-white/85 hover:text-white active:scale-90 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Pin to Always On Display Toggle */}
        <button
          type="button"
          onClick={() => {
            onAodPinChange?.(!aodPinned);
            triggerHaptic('selection', true);
          }}
          aria-label={aodPinned ? 'Unpin from Always On Display' : 'Pin to Always On Display'}
          title={aodPinned ? 'Unpin AOD preview' : 'Pin to AOD preview'}
          className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0 ${
            aodPinned
              ? 'bg-white text-black border-white'
              : 'bg-[#111113]/85 text-white/80 border-white/10 hover:text-white'
          }`}
        >
          <Pin className={`w-4 h-4 ${aodPinned ? 'fill-black' : ''}`} />
        </button>

        {/* Save PNG */}
        <button
          type="button"
          onClick={handleSaveAndDownload}
          aria-label="Save memo as image"
          className="h-9 px-3.5 rounded-full bg-white text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#E5E5EA] active:scale-95 transition cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Save</span>
        </button>
      </header>

      {/* Popovers (above floating Pen toolbar) */}
      {popover !== 'none' && !isDrawing && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#141416]/95 backdrop-blur-xl border border-white/15 rounded-2xl px-3.5 py-2.5 shadow-2xl flex items-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          {popover === 'pen' && (
            <>
              <div className="flex items-center gap-2">
                {PEN_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setPenSize(sz);
                      triggerHaptic('selection', true);
                    }}
                    aria-label={`Stroke size ${sz}`}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                      penSize === sz ? 'bg-white/20 ring-1 ring-white' : 'hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="rounded-full"
                      style={{
                        width: Math.max(4, Math.min(20, sz * 1.45)),
                        height: Math.max(4, Math.min(20, sz * 1.45)),
                        backgroundColor: color,
                      }}
                    />
                  </button>
                ))}
              </div>
              <span className="w-px h-5 bg-white/15" />
              <button
                type="button"
                onClick={() => {
                  setStylusOnly((v) => !v);
                  triggerHaptic('selection', true);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  stylusOnly
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {stylusOnly ? 'Stylus only' : 'Finger + Pen'}
              </button>
            </>
          )}

          {popover === 'color' && (
            <div className="flex items-center gap-2.5">
              {SPEN_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => {
                    setColor(c.hex);
                    if (tool === 'eraser') setTool('pen');
                    setPopover('none');
                    triggerHaptic('selection', true);
                  }}
                  aria-label={c.label}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 cursor-pointer ${
                    color === c.hex ? 'border-white scale-110' : 'border-white/25'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          )}

          {popover === 'eraser' && (
            <div className="flex items-center gap-2.5">
              {ERASER_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setEraserSize(sz);
                    setTool('eraser');
                    triggerHaptic('selection', true);
                  }}
                  aria-label={`Eraser size ${sz}`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    eraserSize === sz ? 'bg-white/20 ring-1 ring-white' : 'hover:bg-white/10'
                  }`}
                >
                  <span
                    className="rounded-full border border-white/80"
                    style={{
                      width: sz === 18 ? 10 : sz === 34 ? 16 : 22,
                      height: sz === 18 ? 10 : sz === 34 ? 16 : 22,
                    }}
                  />
                </button>
              ))}
              <span className="w-px h-5 bg-white/15" />
              <button
                type="button"
                onClick={handleClearPage}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2A1515] text-[#FF6961] text-[11.5px] font-semibold hover:bg-[#3A1C1C] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Erase all
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom Memo Toolbar */}
      <nav
        aria-label="Memo tools"
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-2.5 py-1.5 rounded-full bg-[#151517]/92 backdrop-blur-xl border border-white/12 shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex items-center gap-1 transition-opacity duration-200 max-w-[96vw] ${
          isDrawing ? 'opacity-15 pointer-events-none' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (tool === 'pen') {
              setPopover((p) => (p === 'pen' ? 'none' : 'pen'));
            } else {
              setTool('pen');
              setPopover('none');
            }
            triggerHaptic('selection', true);
          }}
          aria-label="Pen"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition active:scale-90 cursor-pointer ${
            tool === 'pen'
              ? 'bg-white text-black'
              : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <PenTool className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (tool === 'marker') {
              setPopover((p) => (p === 'pen' ? 'none' : 'pen'));
            } else {
              setTool('marker');
              setPopover('none');
            }
            triggerHaptic('selection', true);
          }}
          aria-label="Chalk marker"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition active:scale-90 cursor-pointer ${
            tool === 'marker'
              ? 'bg-white text-black'
              : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <Highlighter className="w-4 h-4" />
        </button>

        {/* Active Color Dot */}
        <button
          type="button"
          onClick={() => {
            setPopover((p) => (p === 'color' ? 'none' : 'color'));
            triggerHaptic('selection', true);
          }}
          aria-label="Pen color"
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 transition active:scale-90 cursor-pointer"
        >
          <span
            className="w-5 h-5 rounded-full border-2 border-white/75 shadow-inner"
            style={{ backgroundColor: color }}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            if (tool === 'eraser') {
              setPopover((p) => (p === 'eraser' ? 'none' : 'eraser'));
            } else {
              setTool('eraser');
              setPopover('eraser');
            }
            triggerHaptic('selection', true);
          }}
          aria-label="Eraser"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition active:scale-90 cursor-pointer ${
            tool === 'eraser'
              ? 'bg-white text-black'
              : 'text-white/75 hover:text-white hover:bg-white/10'
          }`}
        >
          <Eraser className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-white/12 mx-0.5" />

        <button
          type="button"
          onClick={handleUndo}
          disabled={!canUndo}
          aria-label="Undo"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 active:scale-90 transition cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleRedo}
          disabled={!canRedo}
          aria-label="Redo"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 active:scale-90 transition cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-white/12 mx-0.5" />

        <button
          type="button"
          onClick={handleCyclePaper}
          aria-label={`Paper style: ${PAPER_LABELS[paper]}`}
          title={`Paper: ${PAPER_LABELS[paper]}`}
          className="h-9 px-2.5 rounded-full flex items-center gap-1 text-[11px] font-medium text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">{PAPER_LABELS[paper]}</span>
        </button>
      </nav>
    </div>
  );
}
