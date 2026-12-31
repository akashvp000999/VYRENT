import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Brush,
  Copy,
  FileText,
  GitFork,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChartType,
  NoteItem,
  NoteKind,
  NotePaperStyle,
} from '../../types/vault';
import { CHART_TYPES, getChartTypeMeta } from '../../utils/chartsData';
import { triggerHaptic } from '../../utils/haptics';
import { createId, formatRelativeTime } from '../../utils/linkParser';
import {
  createNewNote,
  filterAndSortNotes,
  GRAPH_TEMPLATES,
} from '../../utils/notesData';
import {
  deleteNoteDrawing,
  hydrateNotes,
  loadNotes,
  saveNotes,
} from '../../utils/storage';
import { TabIcon } from '../TabIcon';
import { ChartEditor } from './ChartEditor';
import { DrawingPad } from './DrawingPad';
import { GraphEditor } from './GraphEditor';

interface NotesScreenProps {
  initialSharedUrl?: string | null;
  initialSharedTitle?: string | null;
  initialNoteId?: string | null;
  initialQuickMemo?: boolean;
  onQuickMemoHandled?: () => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

export function NotesScreen({
  initialSharedUrl,
  initialSharedTitle,
  initialNoteId,
  initialQuickMemo = false,
  onQuickMemoHandled,
  onBack,
  onToast,
}: NotesScreenProps) {
  const [notes, setNotes] = useState<NoteItem[]>(() => loadNotes());
  const [kindFilter, setKindFilter] = useState<'all' | 'text' | 'graphs' | 'drawing'>('all');
  const [query, setQuery] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(
    initialNoteId ?? null
  );
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [visualPickerOpen, setVisualPickerOpen] = useState(false);
  const [visualPickerTab, setVisualPickerTab] = useState<'charts' | 'diagrams'>('charts');
  const quickMemoHandledRef = useRef(false);

  // Hydrate full-resolution drawings & multi-page memos from IndexedDB on load
  // without clobbering a note created during mount (e.g. via ?memo=1 quick-launch).
  useEffect(() => {
    let cancelled = false;
    void hydrateNotes().then((hydrated) => {
      if (cancelled) return;
      setNotes((prev) => {
        if (prev.length === 0) return hydrated;
        const hydratedMap = new Map(hydrated.map((n) => [n.id, n]));
        const inPrevIds = new Set(prev.map((n) => n.id));
        const merged = prev.map((n) => {
          const fromDb = hydratedMap.get(n.id);
          if (!fromDb) return n;
          if (n.kind === 'drawing' && !n.drawingDataUrl && fromDb.drawingDataUrl) {
            return fromDb;
          }
          return n;
        });
        const extraFromDb = hydrated.filter((n) => !inPrevIds.has(n.id));
        return [...merged, ...extraFromDb];
      });
    });
    const onVaultChange = () => {
      void hydrateNotes().then((hydrated) => {
        if (!cancelled) setNotes(hydrated);
      });
    };
    window.addEventListener('storage', onVaultChange);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onVaultChange);
    };
  }, []);

  // Instant-access launch into a fresh Quick Memo (via ?memo=1)
  useEffect(() => {
    if (!initialQuickMemo || quickMemoHandledRef.current) return;
    quickMemoHandledRef.current = true;
    const created = createNewNote('drawing', { drawingPaper: 'black' });
    setNotes((prev) => {
      const next = [created, ...prev];
      saveNotes(next);
      return next;
    });
    setActiveNoteId(created.id);
    onQuickMemoHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuickMemo]);

  // Create a note prefilled if shared from Home "+" sheet
  useEffect(() => {
    if (!initialSharedUrl || !initialSharedUrl.trim()) return;
    const created = createNewNote('text', {
      title: initialSharedTitle?.trim() || 'Saved Link Note',
      content: initialSharedUrl.trim(),
    });
    setNotes((prev) => {
      const next = [created, ...prev];
      saveNotes(next);
      return next;
    });
    setActiveNoteId(created.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSharedUrl, initialSharedTitle]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  const displayedNotes = useMemo(() => {
    if (kindFilter === 'graphs') {
      return filterAndSortNotes(notes, 'all', query).filter(
        (n) => n.kind === 'graph' || n.kind === 'chart'
      );
    }
    return filterAndSortNotes(notes, kindFilter, query);
  }, [notes, kindFilter, query]);

  const counts = useMemo(() => {
    let text = 0;
    let graphs = 0;
    let drawing = 0;
    for (const n of notes) {
      if (n.kind === 'graph' || n.kind === 'chart') graphs += 1;
      else if (n.kind === 'drawing') drawing += 1;
      else text += 1;
    }
    return { all: notes.length, text, graphs, drawing };
  }, [notes]);

  const commitNotes = (next: NoteItem[]) => {
    setNotes(next);
    saveNotes(next);
  };

  const updateActiveNote = (patch: Partial<NoteItem>) => {
    if (!activeNoteId) return;
    const now = new Date().toISOString();
    setNotes((prev) => {
      const next = prev.map((n) =>
        n.id === activeNoteId ? { ...n, ...patch, updatedAt: now } : n
      );
      saveNotes(next);
      return next;
    });
  };

  const handleCreateNote = (
    kind: NoteKind,
    opts?: { templateId?: string; chartType?: ChartType }
  ) => {
    triggerHaptic('success', true);
    const created = createNewNote(kind, {
      templateId: opts?.templateId,
      chartType: opts?.chartType,
      drawingPaper: kind === 'drawing' ? 'black' : undefined,
    });
    commitNotes([created, ...notes]);
    setCreateMenuOpen(false);
    setVisualPickerOpen(false);
    setActiveNoteId(created.id);
  };

  const handleTogglePin = (note: NoteItem) => {
    triggerHaptic('selection', true);
    commitNotes(
      notes.map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned } : n))
    );
    onToast(note.pinned ? 'Unpinned' : 'Pinned to top');
  };

  const handleDuplicate = (note: NoteItem) => {
    triggerHaptic('selection', true);
    const now = new Date().toISOString();
    const copy: NoteItem = {
      ...note,
      id: createId(),
      title: `${note.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
      graph: note.graph
        ? {
            ...note.graph,
            nodes: note.graph.nodes.map((nd) => ({ ...nd })),
            edges: note.graph.edges.map((ed) => ({ ...ed })),
          }
        : undefined,
      chart: note.chart
        ? {
            ...note.chart,
            points: note.chart.points.map((p) => ({ ...p, id: createId() })),
          }
        : undefined,
      drawingPages: note.drawingPages ? [...note.drawingPages] : undefined,
    };
    commitNotes([copy, ...notes]);
    onToast('Duplicated');
  };

  const handleDelete = (note: NoteItem) => {
    triggerHaptic('medium', true);
    commitNotes(notes.filter((n) => n.id !== note.id));
    deleteNoteDrawing(note.id, note.drawingPages?.length ?? 1);
    if (activeNoteId === note.id) setActiveNoteId(null);
    onToast('Note deleted');
  };

  // Active Editor View
  if (activeNote) {
    if (activeNote.kind === 'drawing') {
      const initialPages =
        activeNote.drawingPages && activeNote.drawingPages.length > 0
          ? activeNote.drawingPages
          : [activeNote.drawingDataUrl ?? ''];
      return (
        <DrawingPad
          key={activeNote.id}
          initialPages={initialPages}
          paper={activeNote.drawingPaper ?? 'black'}
          title={activeNote.title}
          aodPinned={Boolean(activeNote.aodPinned)}
          onTitleChange={(nextTitle) => updateActiveNote({ title: nextTitle })}
          onPagesChange={(pages) =>
            updateActiveNote({
              drawingPages: pages,
              drawingDataUrl: pages[0] || null,
            })
          }
          onPaperChange={(paper: NotePaperStyle) =>
            updateActiveNote({ drawingPaper: paper })
          }
          onAodPinChange={(aodPinned) => {
            updateActiveNote({ aodPinned });
            onToast(aodPinned ? 'Pinned to AOD preview' : 'Unpinned from AOD');
          }}
          onBack={() => setActiveNoteId(null)}
          onSaved={(fileName) => onToast(`Saved as ${fileName}`)}
        />
      );
    }

    const editorKindLabel =
      activeNote.kind === 'graph'
        ? 'Graph'
        : activeNote.kind === 'chart'
        ? 'Chart'
        : 'Note';

    return (
      <div className="min-h-screen bg-black text-white flex flex-col">
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 pb-12">
          <header className="sticky top-0 z-20 h-14 bg-black/95 backdrop-blur-md flex items-center justify-between gap-2 border-b border-[#16161A]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection', true);
                setActiveNoteId(null);
              }}
              aria-label="Back to notes"
              className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1F] active:scale-95 transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <span className="text-[11.5px] font-medium text-[#8E8E93] flex-1 truncate">
              {editorKindLabel} · Auto-saved
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleTogglePin(activeNote)}
                aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                className="p-2 rounded-full hover:bg-[#1A1A1F] cursor-pointer"
              >
                <Pin
                  className={`w-4 h-4 ${
                    activeNote.pinned
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-[#9CA3AF]'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => handleDuplicate(activeNote)}
                aria-label="Duplicate note"
                className="p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-[#1A1A1F] cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(activeNote)}
                aria-label="Delete note"
                className="p-2 rounded-full text-[#9CA3AF] hover:text-[#FF453A] hover:bg-[#1F1212] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </header>

          <div className="mt-4 space-y-3">
            <input
              type="text"
              value={activeNote.title}
              onChange={(e) => updateActiveNote({ title: e.target.value })}
              placeholder="Title"
              aria-label="Note title"
              className="w-full bg-transparent text-[22px] font-bold text-white placeholder-[#55555E] outline-none"
            />

            <input
              type="text"
              value={activeNote.category}
              onChange={(e) => updateActiveNote({ category: e.target.value })}
              placeholder="Tag / category (optional)"
              aria-label="Note category"
              className="w-full max-w-xs bg-[#111114] border border-[#24242A] focus:border-[#484852] rounded-xl px-3 py-1.5 text-[12.5px] text-[#D1D1D6] placeholder-[#6E6E73] outline-none"
            />

            {activeNote.kind === 'text' && (
              <textarea
                value={activeNote.content}
                onChange={(e) => updateActiveNote({ content: e.target.value })}
                placeholder="Start writing… everything saves automatically."
                aria-label="Note content"
                rows={16}
                className="w-full bg-[#0C0C0E] border border-[#222228] focus:border-[#3A3A42] rounded-[20px] p-4 text-[15px] leading-relaxed text-white placeholder-[#5A5A62] outline-none resize-y"
              />
            )}

            {activeNote.kind === 'graph' && activeNote.graph && (
              <GraphEditor
                graph={activeNote.graph}
                onChange={(nextGraph) => updateActiveNote({ graph: nextGraph })}
              />
            )}

            {activeNote.kind === 'chart' && activeNote.chart && (
              <ChartEditor
                chart={activeNote.chart}
                title={activeNote.title}
                onChange={(nextChart) => updateActiveNote({ chart: nextChart })}
                onSaved={(fileName) => onToast(`Saved as ${fileName}`)}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  // Notes Hub View (Charts & Graphs merged into Graphs)
  const filterTabs: Array<{
    id: 'all' | 'text' | 'graphs' | 'drawing';
    label: string;
    count: number;
  }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'text', label: 'Notes', count: counts.text },
    { id: 'graphs', label: 'Graphs', count: counts.graphs },
    { id: 'drawing', label: 'Memo', count: counts.drawing },
  ];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <div className="flex-1 w-full max-w-2xl mx-auto px-4 pb-28">
        <header className="sticky top-0 z-20 bg-black/95 backdrop-blur-md pt-1 pb-2.5 border-b border-[#141416]">
          <div className="h-12 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection', true);
                onBack();
              }}
              aria-label="Back"
              className="p-2 -ml-2 rounded-full text-white hover:bg-[#1A1A1F] active:scale-95 transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <TabIcon name="notes" className="w-6 h-6" />
            <h1 className="text-[19px] font-bold flex-1 truncate">Notes</h1>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection', true);
                setVisualPickerTab('charts');
                setVisualPickerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141418] border border-[#26262E] text-[12px] font-medium text-white hover:bg-[#1E1E24] active:scale-95 transition cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-300" />
              Graphs
            </button>
          </div>

          {/* Search */}
          {notes.length > 0 && (
            <div className="mt-2 relative flex items-center">
              <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes, charts, graphs, memos…"
                aria-label="Search notes"
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#111113] border border-[#222226] focus:border-[#48484E] text-[13.5px] text-white placeholder-[#6E6E73] outline-none [&::-webkit-search-cancel-button]:hidden"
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

          {/* Compact Filter Pills — all 5 fit cleanly on 390px */}
          <div className="mt-2.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {filterTabs.map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection', true);
                    setKindFilter(tab.id);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition active:scale-95 cursor-pointer shrink-0 ${
                    active
                      ? 'bg-white text-black border-white'
                      : 'bg-[#101012] text-[#A1A1AA] border-[#222226] hover:text-white hover:bg-[#19191D]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[9.5px] px-1 rounded-full ${
                      active ? 'bg-black/15 text-black' : 'bg-[#1F1F24] text-[#8E8E93]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Quick Create Bar — 3 clean actions (Note, Graphs, Memo) */}
        <div className="grid grid-cols-3 gap-2 mt-3">
          <button
            type="button"
            onClick={() => handleCreateNote('text')}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#0F0F12] border border-[#24242A] hover:bg-[#18181D] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#D1D1D6]" />
            Note
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection', true);
              setVisualPickerTab('charts');
              setVisualPickerOpen(true);
            }}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#0F0F12] border border-[#24242A] hover:bg-[#18181D] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-emerald-300" />
            Graphs
          </button>
          <button
            type="button"
            onClick={() => handleCreateNote('drawing')}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#0F0F12] border border-[#24242A] hover:bg-[#18181D] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <Brush className="w-4 h-4 text-amber-300" />
            Memo
          </button>
        </div>

        {/* Notes Grid / List */}
        {displayedNotes.length === 0 ? (
          <div className="py-20 flex flex-col items-center text-center px-6">
            <TabIcon name="notes" className="w-14 h-14 mb-3 opacity-80" />
            <h2 className="text-[17px] font-semibold text-white">
              {query.trim() ? 'No matching notes' : 'No notes yet'}
            </h2>
            <p className="text-sm text-[#8E8E93] mt-1.5 max-w-xs">
              {query.trim()
                ? 'Try another search keyword.'
                : 'Write a note, build an interactive graph or chart, or launch a Quick Memo.'}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {displayedNotes.map((note) => {
              const KindIcon =
                note.kind === 'graph'
                  ? GitFork
                  : note.kind === 'chart'
                  ? BarChart3
                  : note.kind === 'drawing'
                  ? Brush
                  : FileText;
              const pageTotal = note.drawingPages?.length ?? 1;
              return (
                <article
                  key={note.id}
                  onClick={() => {
                    triggerHaptic('selection', true);
                    setActiveNoteId(note.id);
                  }}
                  className="bg-[#0E0E10] border border-[#232328] hover:border-[#35353E] rounded-[20px] p-4 flex flex-col gap-2.5 cursor-pointer active:scale-[0.99] transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#19191E] border border-[#2B2B33] flex items-center justify-center shrink-0">
                        <KindIcon
                          className={`w-4 h-4 ${
                            note.kind === 'graph'
                              ? 'text-sky-300'
                              : note.kind === 'chart'
                              ? 'text-emerald-300'
                              : note.kind === 'drawing'
                              ? 'text-amber-300'
                              : 'text-white'
                          }`}
                        />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-white truncate">
                          {note.title}
                        </h3>
                        <p className="text-[11px] text-[#8E8E93]">
                          {formatRelativeTime(note.updatedAt)}
                          {note.category ? ` · ${note.category}` : ''}
                        </p>
                      </div>
                    </div>
                    {(note.pinned || note.aodPinned) && (
                      <Pin className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                    )}
                  </div>

                  {note.kind === 'drawing' && note.drawingDataUrl ? (
                    <div className="relative w-full h-28 rounded-xl bg-black border border-[#202026] overflow-hidden">
                      <img
                        src={note.drawingDataUrl}
                        alt={note.title}
                        className="w-full h-full object-contain"
                      />
                      {pageTotal > 1 && (
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] font-semibold text-white">
                          {pageTotal} pages
                        </span>
                      )}
                    </div>
                  ) : note.kind === 'chart' && note.chart ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#A1A1AA]">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-400/20">
                        {getChartTypeMeta(note.chart.type).shortLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#18181D] border border-[#292931]">
                        {note.chart.points.length} points
                      </span>
                    </div>
                  ) : note.kind === 'graph' && note.graph ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#A1A1AA]">
                      <span className="px-2 py-0.5 rounded-md bg-[#18181D] border border-[#292931]">
                        {note.graph.nodes.length} nodes
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#18181D] border border-[#292931]">
                        {note.graph.edges.length} links
                      </span>
                      {note.graph.templateId && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-400/20 capitalize">
                          {note.graph.templateId.replace('-', ' ')}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#A1A1AA] line-clamp-3 leading-relaxed">
                      {note.content.trim() || 'Empty — tap to open'}
                    </p>
                  )}

                  <div
                    className="flex items-center justify-end gap-1 pt-1 border-t border-[#1A1A1F]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleTogglePin(note)}
                      aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                      className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
                    >
                      <Pin
                        className={`w-3.5 h-3.5 ${
                          note.pinned ? 'text-amber-400 fill-amber-400' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(note)}
                      aria-label={`Duplicate ${note.title}`}
                      className="p-1.5 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(note)}
                      aria-label={`Delete ${note.title}`}
                      className="p-1.5 rounded-lg text-[#8E8E93] hover:text-[#FF453A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Add Button */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic('selection', true);
          setCreateMenuOpen(true);
        }}
        aria-label="Create note"
        className="fixed bottom-6 right-5 sm:right-8 z-30 w-14 h-14 rounded-full bg-[#F5F5F7] text-black flex items-center justify-center shadow-xl hover:bg-white active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Create Type Sheet */}
      {createMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New note type"
          onClick={() => setCreateMenuOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#101012] border border-[#26262C] rounded-t-[26px] sm:rounded-[26px] px-5 pt-3.5 pb-6 space-y-2.5"
          >
            <div className="w-10 h-1 rounded-full bg-[#3A3A40] mx-auto mb-3" />
            <h2 className="text-lg font-bold text-white mb-3">Create new</h2>
            <button
              type="button"
              onClick={() => handleCreateNote('drawing')}
              className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-[#16161A] border border-[#282830] hover:bg-[#1F1F26] text-left cursor-pointer"
            >
              <Brush className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-[15px] font-semibold text-white">Quick Memo</div>
                <div className="text-xs text-[#8E8E93]">Pure AMOLED drawing with stylus pressure & pages</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateMenuOpen(false);
                setVisualPickerTab('charts');
                setVisualPickerOpen(true);
              }}
              className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-[#16161A] border border-[#282830] hover:bg-[#1F1F26] text-left cursor-pointer"
            >
              <BarChart3 className="w-5 h-5 text-emerald-300 shrink-0" />
              <div>
                <div className="text-[15px] font-semibold text-white">Graphs & Charts</div>
                <div className="text-xs text-[#8E8E93]">Bar, Pie, Donut, Scatter, Area, Mind Map & Flowchart</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleCreateNote('text')}
              className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-[#16161A] border border-[#282830] hover:bg-[#1F1F26] text-left cursor-pointer"
            >
              <TabIcon name="notes" className="w-6 h-6 shrink-0" />
              <div>
                <div className="text-[15px] font-semibold text-white">Text Note</div>
                <div className="text-xs text-[#8E8E93]">Write lists, ideas, or links</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Combined Graphs & Charts Template Picker */}
      {visualPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="graphs-charts-title"
          onClick={() => setVisualPickerOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#101012] border border-[#26262C] rounded-t-[26px] sm:rounded-[26px] px-5 pt-3.5 pb-6 max-h-[88vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#3A3A40] mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3">
              <h2
                id="graphs-charts-title"
                className="text-lg font-bold text-white"
              >
                Graphs & Charts
              </h2>
              <button
                type="button"
                onClick={() => setVisualPickerOpen(false)}
                aria-label="Close templates"
                className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#18181D] border border-[#26262E] mb-4">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection', true);
                  setVisualPickerTab('charts');
                }}
                className={`py-2 rounded-lg text-[12.5px] font-semibold transition cursor-pointer ${
                  visualPickerTab === 'charts'
                    ? 'bg-white text-black'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Charts
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection', true);
                  setVisualPickerTab('diagrams');
                }}
                className={`py-2 rounded-lg text-[12.5px] font-semibold transition cursor-pointer ${
                  visualPickerTab === 'diagrams'
                    ? 'bg-white text-black'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Diagrams
              </button>
            </div>

            {visualPickerTab === 'charts' ? (
              <div className="grid grid-cols-2 gap-2.5">
                {CHART_TYPES.map((ct) => (
                  <button
                    key={ct.type}
                    type="button"
                    onClick={() => handleCreateNote('chart', { chartType: ct.type })}
                    className="p-3.5 rounded-2xl bg-[#16161A] border border-[#282830] hover:border-emerald-400/50 hover:bg-[#1E1E24] active:scale-[0.97] transition text-left cursor-pointer flex flex-col gap-1.5"
                  >
                    <BarChart3 className="w-5 h-5 text-emerald-300" />
                    <div className="text-[14px] font-semibold text-white">
                      {ct.label}
                    </div>
                    <div className="text-[11.5px] text-[#8E8E93] leading-snug">
                      {ct.description}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {GRAPH_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleCreateNote('graph', { templateId: tpl.id })}
                    className="p-3.5 rounded-2xl bg-[#16161A] border border-[#282830] hover:border-sky-400/50 hover:bg-[#1E1E24] active:scale-[0.97] transition text-left cursor-pointer flex flex-col gap-1.5"
                  >
                    <GitFork className="w-5 h-5 text-sky-300" />
                    <div className="text-[14px] font-semibold text-white">
                      {tpl.name}
                    </div>
                    <div className="text-[11.5px] text-[#8E8E93] leading-snug">
                      {tpl.description}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
