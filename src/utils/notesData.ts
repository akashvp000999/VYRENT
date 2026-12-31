import type {
  ChartType,
  GraphData,
  GraphEdge,
  GraphNode,
  NoteItem,
  NoteKind,
  NotePaperStyle,
} from '../types/vault';
import {
  createChartFromTemplate,
  getChartTypeMeta,
  sanitizeChartData,
} from './chartsData';
import { createId } from './linkParser';

export interface GraphTemplate {
  id: string;
  name: string;
  description: string;
  paper: NotePaperStyle;
  createGraph: () => GraphData;
}

export const GRAPH_NODE_COLORS = [
  '#222226', // Graphite
  '#1E3A5F', // Slate Blue
  '#1D4037', // Deep Teal
  '#4A3319', // Warm Amber
  '#3F234A', // Plum
  '#4E2326', // Burgundy
] as const;

export const GRAPH_TEMPLATES: GraphTemplate[] = [
  {
    id: 'mind-map',
    name: 'Mind Map',
    description: 'Central idea branching into 4 topics',
    paper: 'dots',
    createGraph: () => {
      const center = 'n-center';
      const n1 = 'n-1';
      const n2 = 'n-2';
      const n3 = 'n-3';
      const n4 = 'n-4';
      return {
        templateId: 'mind-map',
        paper: 'dots',
        nodes: [
          { id: center, text: 'Main Idea', x: 300, y: 185, color: '#1E3A5F', shape: 'pill' },
          { id: n1, text: 'Topic 1', x: 105, y: 75, color: '#222226', shape: 'rounded' },
          { id: n2, text: 'Topic 2', x: 495, y: 75, color: '#222226', shape: 'rounded' },
          { id: n3, text: 'Topic 3', x: 105, y: 295, color: '#222226', shape: 'rounded' },
          { id: n4, text: 'Topic 4', x: 495, y: 295, color: '#222226', shape: 'rounded' },
        ],
        edges: [
          { id: 'e-1', from: center, to: n1 },
          { id: 'e-2', from: center, to: n2 },
          { id: 'e-3', from: center, to: n3 },
          { id: 'e-4', from: center, to: n4 },
        ],
      };
    },
  },
  {
    id: 'flowchart',
    name: 'Flowchart',
    description: 'Step-by-step process with decision branch',
    paper: 'grid',
    createGraph: () => {
      const s = 'f-start';
      const p1 = 'f-step1';
      const d = 'f-check';
      const yes = 'f-yes';
      const no = 'f-no';
      return {
        templateId: 'flowchart',
        paper: 'grid',
        nodes: [
          { id: s, text: 'Start', x: 300, y: 55, color: '#1D4037', shape: 'pill' },
          { id: p1, text: 'Action Step', x: 300, y: 145, color: '#222226', shape: 'rect' },
          { id: d, text: 'Decision?', x: 300, y: 245, color: '#4A3319', shape: 'diamond' },
          { id: yes, text: 'Ship / Done', x: 145, y: 345, color: '#1D4037', shape: 'rounded' },
          { id: no, text: 'Revise', x: 455, y: 345, color: '#4E2326', shape: 'rounded' },
        ],
        edges: [
          { id: 'fe-1', from: s, to: p1 },
          { id: 'fe-2', from: p1, to: d },
          { id: 'fe-3', from: d, to: yes, label: 'Yes' },
          { id: 'fe-4', from: d, to: no, label: 'No' },
        ],
      };
    },
  },
  {
    id: 'pros-cons',
    name: 'Pros & Cons',
    description: 'Weigh trade-offs for any decision',
    paper: 'grid',
    createGraph: () => {
      const topic = 'pc-topic';
      const pro = 'pc-pro';
      const con = 'pc-con';
      const p1 = 'pc-p1';
      const c1 = 'pc-c1';
      return {
        templateId: 'pros-cons',
        paper: 'grid',
        nodes: [
          { id: topic, text: 'Decision Topic', x: 300, y: 55, color: '#1E3A5F', shape: 'pill' },
          { id: pro, text: 'Pros', x: 150, y: 160, color: '#1D4037', shape: 'rounded' },
          { id: con, text: 'Cons', x: 450, y: 160, color: '#4E2326', shape: 'rounded' },
          { id: p1, text: 'Add benefit', x: 150, y: 270, color: '#222226', shape: 'rect' },
          { id: c1, text: 'Add risk', x: 450, y: 270, color: '#222226', shape: 'rect' },
        ],
        edges: [
          { id: 'pe-1', from: topic, to: pro },
          { id: 'pe-2', from: topic, to: con },
          { id: 'pe-3', from: pro, to: p1 },
          { id: 'pe-4', from: con, to: c1 },
        ],
      };
    },
  },
  {
    id: 'roadmap',
    name: 'Project Roadmap',
    description: 'Plan → Build → Test → Launch timeline',
    paper: 'dots',
    createGraph: () => {
      const a = 'rm-1';
      const b = 'rm-2';
      const c = 'rm-3';
      const d = 'rm-4';
      return {
        templateId: 'roadmap',
        paper: 'dots',
        nodes: [
          { id: a, text: '1. Research', x: 95, y: 175, color: '#1E3A5F', shape: 'rounded' },
          { id: b, text: '2. Build', x: 245, y: 175, color: '#3F234A', shape: 'rounded' },
          { id: c, text: '3. Test', x: 395, y: 175, color: '#4A3319', shape: 'rounded' },
          { id: d, text: '4. Launch', x: 545, y: 175, color: '#1D4037', shape: 'pill' },
        ],
        edges: [
          { id: 're-1', from: a, to: b, label: 'Week 1' },
          { id: 're-2', from: b, to: c, label: 'Week 2' },
          { id: 're-3', from: c, to: d, label: 'Week 3' },
        ],
      };
    },
  },
  {
    id: 'comparison',
    name: 'Comparison',
    description: 'Compare Option A vs Option B by criteria',
    paper: 'grid',
    createGraph: () => {
      const root = 'cmp-root';
      const optA = 'cmp-a';
      const optB = 'cmp-b';
      const price = 'cmp-price';
      const quality = 'cmp-quality';
      return {
        templateId: 'comparison',
        paper: 'grid',
        nodes: [
          { id: root, text: 'Compare', x: 300, y: 55, color: '#222226', shape: 'pill' },
          { id: optA, text: 'Option A', x: 140, y: 155, color: '#1E3A5F', shape: 'rounded' },
          { id: optB, text: 'Option B', x: 460, y: 155, color: '#3F234A', shape: 'rounded' },
          { id: price, text: 'Price', x: 300, y: 235, color: '#4A3319', shape: 'rect' },
          { id: quality, text: 'Quality', x: 300, y: 325, color: '#1D4037', shape: 'rect' },
        ],
        edges: [
          { id: 'ce-1', from: root, to: optA },
          { id: 'ce-2', from: root, to: optB },
          { id: 'ce-3', from: optA, to: price },
          { id: 'ce-4', from: optB, to: price },
          { id: 'ce-5', from: optA, to: quality },
          { id: 'ce-6', from: optB, to: quality },
        ],
      };
    },
  },
  {
    id: 'blank',
    name: 'Blank Graph',
    description: 'Start from an empty canvas',
    paper: 'dots',
    createGraph: () => ({
      templateId: 'blank',
      paper: 'dots',
      nodes: [
        { id: 'b-1', text: 'Node 1', x: 300, y: 180, color: '#222226', shape: 'rounded' },
      ],
      edges: [],
    }),
  },
];

export function createGraphFromTemplate(templateId: string): GraphData {
  const found =
    GRAPH_TEMPLATES.find((t) => t.id === templateId) ?? GRAPH_TEMPLATES[0];
  const raw = found.createGraph();
  // Assign unique IDs per created graph so multiple graphs never collide
  const idMap = new Map<string, string>();
  const nodes: GraphNode[] = raw.nodes.map((n) => {
    const newId = createId();
    idMap.set(n.id, newId);
    return { ...n, id: newId };
  });
  const edges: GraphEdge[] = raw.edges.map((e) => ({
    ...e,
    id: createId(),
    from: idMap.get(e.from) ?? e.from,
    to: idMap.get(e.to) ?? e.to,
  }));
  return {
    templateId: found.id,
    paper: raw.paper,
    nodes,
    edges,
  };
}

export function createNewNote(
  kind: NoteKind,
  opts?: {
    title?: string;
    content?: string;
    category?: string;
    templateId?: string;
    chartType?: ChartType;
    drawingPaper?: NotePaperStyle;
  }
): NoteItem {
  const now = new Date().toISOString();
  const resolvedChartType: ChartType = opts?.chartType ?? 'bar';
  const baseTitle =
    opts?.title?.trim() ||
    (kind === 'graph'
      ? GRAPH_TEMPLATES.find((t) => t.id === opts?.templateId)?.name || 'Untitled Graph'
      : kind === 'chart'
      ? getChartTypeMeta(resolvedChartType).label
      : kind === 'drawing'
      ? 'Quick Memo'
      : 'Untitled Note');

  return {
    id: createId(),
    kind,
    title: baseTitle,
    content: opts?.content ?? '',
    category: opts?.category?.trim() ?? '',
    pinned: false,
    createdAt: now,
    updatedAt: now,
    graph: kind === 'graph' ? createGraphFromTemplate(opts?.templateId ?? 'mind-map') : undefined,
    chart: kind === 'chart' ? createChartFromTemplate(resolvedChartType) : undefined,
    drawingDataUrl: null,
    drawingPages: kind === 'drawing' ? [''] : undefined,
    drawingPaper: kind === 'drawing' ? opts?.drawingPaper ?? 'black' : undefined,
    aodPinned: kind === 'drawing' ? false : undefined,
  };
}

export function filterAndSortNotes(
  notes: NoteItem[],
  kindFilter: 'all' | NoteKind,
  query: string
): NoteItem[] {
  const q = query.trim().toLowerCase();
  const filtered = notes.filter((n) => {
    if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
    if (!q) return true;
    if (n.title.toLowerCase().includes(q)) return true;
    if (n.content.toLowerCase().includes(q)) return true;
    if (n.category.toLowerCase().includes(q)) return true;
    if (
      n.graph &&
      n.graph.nodes.some((node) => node.text.toLowerCase().includes(q))
    ) {
      return true;
    }
    if (
      n.chart &&
      (n.chart.type.toLowerCase().includes(q) ||
        n.chart.points.some((p) => p.label.toLowerCase().includes(q)))
    ) {
      return true;
    }
    return false;
  });

  return [...filtered].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function serializeNotes(notes: NoteItem[]): string {
  return JSON.stringify(notes);
}

export function deserializeNotes(raw: string | null): NoteItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: NoteItem[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const kind: NoteKind =
        r.kind === 'graph' || r.kind === 'chart' || r.kind === 'drawing'
          ? r.kind
          : 'text';
      const now = new Date().toISOString();

      let graph: GraphData | undefined;
      if (kind === 'graph' && r.graph && typeof r.graph === 'object') {
        const g = r.graph as Record<string, unknown>;
        const paper: NotePaperStyle =
          g.paper === 'grid' || g.paper === 'blank' || g.paper === 'black' || g.paper === 'ruled'
            ? g.paper
            : 'dots';
        const nodes: GraphNode[] = Array.isArray(g.nodes)
          ? g.nodes
              .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
              .map((n) => ({
                id: String(n.id ?? createId()),
                text: String(n.text ?? ''),
                x: Number.isFinite(Number(n.x)) ? Number(n.x) : 200,
                y: Number.isFinite(Number(n.y)) ? Number(n.y) : 150,
                color: typeof n.color === 'string' ? n.color : '#222226',
                shape:
                  n.shape === 'pill' || n.shape === 'rect' || n.shape === 'diamond'
                    ? n.shape
                    : 'rounded',
              }))
          : [];
        const nodeIds = new Set(nodes.map((n) => n.id));
        const edges: GraphEdge[] = Array.isArray(g.edges)
          ? g.edges
              .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
              .map((e) => ({
                id: String(e.id ?? createId()),
                from: String(e.from ?? ''),
                to: String(e.to ?? ''),
                label: typeof e.label === 'string' && e.label.trim() ? e.label : undefined,
              }))
              .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to) && e.from !== e.to)
          : [];
        graph = {
          templateId: typeof g.templateId === 'string' ? g.templateId : undefined,
          paper,
          nodes,
          edges,
        };
      }

      const chart = kind === 'chart' ? sanitizeChartData(r.chart) ?? createChartFromTemplate('bar') : undefined;
      const drawingPaper: NotePaperStyle | undefined =
        r.drawingPaper === 'black' ||
        r.drawingPaper === 'grid' ||
        r.drawingPaper === 'blank' ||
        r.drawingPaper === 'ruled' ||
        r.drawingPaper === 'dots'
          ? r.drawingPaper
          : kind === 'drawing'
          ? 'black'
          : undefined;
      const drawingDataUrl =
        typeof r.drawingDataUrl === 'string' ? r.drawingDataUrl : null;
      const drawingPages =
        kind === 'drawing'
          ? Array.isArray(r.drawingPages) && r.drawingPages.length > 0
            ? r.drawingPages.map((p) => (typeof p === 'string' ? p : ''))
            : [drawingDataUrl ?? '']
          : undefined;

      results.push({
        id: String(r.id ?? createId()),
        kind,
        title: String(r.title ?? 'Untitled'),
        content: typeof r.content === 'string' ? r.content : '',
        category: typeof r.category === 'string' ? r.category : '',
        pinned: Boolean(r.pinned),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
        graph,
        chart,
        drawingDataUrl,
        drawingPages,
        drawingPaper,
        aodPinned: kind === 'drawing' ? Boolean(r.aodPinned) : undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}
