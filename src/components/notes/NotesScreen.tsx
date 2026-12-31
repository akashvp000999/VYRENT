import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Brush,
  Copy,
  FileText,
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
import {
  ChartPreviewSvg,
  DiagramPreviewSvg,
  TextNotePreview,
} from './TemplatePreview';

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

        {/* Compact Filter Tabs — clean rounded segmented buttons */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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

        {/* Quick Create Bar — 3 clean actions matching dark slate UI */}
        <div className="grid grid-cols-3 gap-2.5 mt-3">
          <button
            type="button"
            onClick={() => handleCreateNote('text')}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#171C28] border border-[#262E40] hover:bg-[#1F2636] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#CBD5E1]" />
            Note
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection', true);
              setVisualPickerTab('charts');
              setVisualPickerOpen(true);
            }}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#171C28] border border-[#262E40] hover:bg-[#1F2636] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-emerald-300" />
            Graphs
          </button>
          <button
            type="button"
            onClick={() => handleCreateNote('drawing')}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#171C28] border border-[#262E40] hover:bg-[#1F2636] active:scale-[0.97] transition text-[12px] font-semibold text-white cursor-pointer"
          >
            <Brush className="w-4 h-4 text-amber-300" />
            Memo
          </button>
        </div>

        {/* Notes 2-Column Visual Card Grid (Reference UI) */}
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
          <div className="mt-3.5 grid grid-cols-2 gap-3">
            {displayedNotes.map((note) => {
              const pageTotal = note.drawingPages?.length ?? 1;
              const kindSubtitle =
                note.kind === 'chart' && note.chart
                  ? getChartTypeMeta(note.chart.type).label
                  : note.kind === 'graph' && note.graph
                  ? note.graph.templateId
                    ? note.graph.templateId
                        .split('-')
                        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                        .join(' ')
                    : `${note.graph.nodes.length} nodes`
                  : note.kind === 'drawing'
                  ? pageTotal > 1
                    ? `Memo · ${pageTotal} pages`
                    : 'Quick Memo'
                  : note.category || 'Text Note';

              return (
                <article
                  key={note.id}
                  onClick={() => {
                    triggerHaptic('selection', true);
                    setActiveNoteId(note.id);
                  }}
                  className="bg-[#1B2232] border border-[#283145] hover:border-[#3D4B68] rounded-[18px] overflow-hidden flex flex-col cursor-pointer active:scale-[0.98] transition"
                >
                  {/* Visual Preview Top Canvas */}
                  <div className="relative w-full h-[104px] bg-white overflow-hidden">
                    {note.kind === 'chart' && note.chart ? (
                      <ChartPreviewSvg type={note.chart.type} data={note.chart} />
                    ) : note.kind === 'graph' && note.graph ? (
                      <DiagramPreviewSvg
                        templateId={note.graph.templateId}
                        graph={note.graph}
                      />
                    ) : note.kind === 'drawing' ? (
                      note.drawingDataUrl ? (
                        <div className="w-full h-full bg-[#090B10] flex items-center justify-center">
                          <img
                            src={note.drawingDataUrl}
                            alt={note.title}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-full h-full bg-[#090B10] flex items-center justify-center">
                          <Brush className="w-7 h-7 text-amber-300/80" />
                        </div>
                      )
                    ) : (
                      <TextNotePreview content={note.content} />
                    )}
                    {(note.pinned || note.aodPinned) && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center">
                        <Pin className="w-3 h-3 text-amber-400 fill-amber-400" />
                      </span>
                    )}
                  </div>

                  {/* Dark Slate Footer */}
                  <div className="px-3 pt-2.5 pb-2 flex flex-col flex-1 justify-between gap-1.5">
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-bold text-white leading-tight truncate">
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-[#9AA4B8] mt-0.5 truncate">
                        {kindSubtitle} · {formatRelativeTime(note.updatedAt)}
                      </p>
                    </div>

                    <div
                      className="flex items-center justify-end gap-0.5 pt-1 border-t border-[#263044]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleTogglePin(note)}
                        aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                        className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-white cursor-pointer"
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
                        className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(note)}
                        aria-label={`Delete ${note.title}`}
                        className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-[#FF453A] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
              <div className="grid grid-cols-2 gap-3">
                {CHART_TYPES.map((ct) => (
                  <button
                    key={ct.type}
                    type="button"
                    onClick={() => handleCreateNote('chart', { chartType: ct.type })}
                    className="rounded-[18px] bg-[#1B2232] border border-[#283145] hover:border-[#4C6EF5] active:scale-[0.97] transition text-left cursor-pointer flex flex-col overflow-hidden"
                  >
                    <div className="w-full h-[92px] bg-white px-2 pt-2 pb-1 flex items-center justify-center">
                      <ChartPreviewSvg type={ct.type} />
                    </div>
                    <div className="px-3 py-2.5 flex flex-col gap-0.5">
                      <div className="text-[13.5px] font-bold text-white leading-tight truncate">
                        {ct.label}
                      </div>
                      <div className="text-[11px] text-[#9AA4B8] truncate">
                        {ct.shortLabel} template
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {GRAPH_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleCreateNote('graph', { templateId: tpl.id })}
                    className="rounded-[18px] bg-[#1B2232] border border-[#283145] hover:border-[#4C6EF5] active:scale-[0.97] transition text-left cursor-pointer flex flex-col overflow-hidden"
                  >
                    <div className="w-full h-[92px] bg-white px-2 pt-2 pb-1 flex items-center justify-center">
                      <DiagramPreviewSvg templateId={tpl.id} />
                    </div>
                    <div className="px-3 py-2.5 flex flex-col gap-0.5">
                      <div className="text-[13.5px] font-bold text-white leading-tight truncate">
                        {tpl.name}
                      </div>
                      <div className="text-[11px] text-[#9AA4B8] truncate">
                        Diagram
                      </div>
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
