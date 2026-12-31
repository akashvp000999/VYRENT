import { useEffect, useRef, useState } from 'react';
import {
  Grid3X3,
  Link2,
  Plus,
  Trash2,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  GraphData,
  GraphEdge,
  GraphNode,
  NotePaperStyle,
} from '../../types/vault';
import { triggerHaptic } from '../../utils/haptics';
import { createId } from '../../utils/linkParser';
import { GRAPH_NODE_COLORS } from '../../utils/notesData';

interface GraphEditorProps {
  graph: GraphData;
  onChange: (next: GraphData) => void;
}

const NODE_SHAPES: Array<{ id: GraphNode['shape']; label: string }> = [
  { id: 'rounded', label: 'Round' },
  { id: 'pill', label: 'Pill' },
  { id: 'rect', label: 'Box' },
  { id: 'diamond', label: 'Diamond' },
];

const CANVAS_W = 620;
const CANVAS_H = 430;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z * 100) / 100));
}

export function GraphEditor({ graph, onChange }: GraphEditorProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const dragRef = useRef<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId) ?? null;

  useEffect(() => {
    const el = scrollerRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    }
  }, []);

  // Non-passive touch & wheel listeners so 2-finger pinch smoothly zooms the graph
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        dragRef.current = null;
        pinchRef.current = {
          startDist: Math.max(10, getTouchDist(e.touches[0], e.touches[1])),
          startZoom: zoomRef.current,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const nextZoom = clampZoom(
          pinchRef.current.startZoom * (dist / pinchRef.current.startDist)
        );
        setZoom(nextZoom);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((prev) => clampZoom(prev + delta));
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const updateGraph = (partial: Partial<GraphData>) => {
    onChange({ ...graph, ...partial });
  };

  const handleAddNode = () => {
    triggerHaptic('selection', true);
    const count = graph.nodes.length;
    const x = 140 + ((count * 52) % 340);
    const y = 90 + ((count * 44) % 240);
    const newNode: GraphNode = {
      id: createId(),
      text: `Node ${count + 1}`,
      x,
      y,
      color: GRAPH_NODE_COLORS[0],
      shape: 'rounded',
    };
    updateGraph({ nodes: [...graph.nodes, newNode] });
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
  };

  const handleDeleteNode = (nodeId: string) => {
    triggerHaptic('medium', true);
    updateGraph({
      nodes: graph.nodes.filter((n) => n.id !== nodeId),
      edges: graph.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
    });
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    if (connectFromId === nodeId) setConnectFromId(null);
  };

  const handleUpdateNode = (nodeId: string, patch: Partial<GraphNode>) => {
    updateGraph({
      nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    });
  };

  const handleDeleteEdge = (edgeId: string) => {
    triggerHaptic('selection', true);
    updateGraph({ edges: graph.edges.filter((e) => e.id !== edgeId) });
    if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
  };

  const handleNodePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    node: GraphNode
  ) => {
    if (pinchRef.current) return;
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const z = zoomRef.current;
    dragRef.current = {
      nodeId: node.id,
      offsetX: (e.clientX - rect.left) / z - node.x,
      offsetY: (e.clientY - rect.top) / z - node.y,
      moved: false,
    };
  };

  const handleNodePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || pinchRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const z = zoomRef.current;
    const nextX = Math.max(
      58,
      Math.min(CANVAS_W - 58, (e.clientX - rect.left) / z - drag.offsetX)
    );
    const nextY = Math.max(
      30,
      Math.min(CANVAS_H - 30, (e.clientY - rect.top) / z - drag.offsetY)
    );
    drag.moved = true;
    handleUpdateNode(drag.nodeId, { x: Math.round(nextX), y: Math.round(nextY) });
  };

  const handleNodePointerUp = (node: GraphNode) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) return;

    triggerHaptic('selection', true);
    if (connectFromId) {
      if (connectFromId !== node.id) {
        const exists = graph.edges.some(
          (edge) =>
            (edge.from === connectFromId && edge.to === node.id) ||
            (edge.from === node.id && edge.to === connectFromId)
        );
        if (!exists) {
          const newEdge: GraphEdge = {
            id: createId(),
            from: connectFromId,
            to: node.id,
          };
          updateGraph({ edges: [...graph.edges, newEdge] });
        }
      }
      setConnectFromId(null);
      setSelectedNodeId(node.id);
      return;
    }

    setSelectedEdgeId(null);
    setSelectedNodeId(node.id);
  };

  const cyclePaper = () => {
    triggerHaptic('selection', true);
    const next: NotePaperStyle =
      graph.paper === 'dots' ? 'grid' : graph.paper === 'grid' ? 'blank' : 'dots';
    updateGraph({ paper: next });
  };

  const paperBgStyle =
    graph.paper === 'grid'
      ? {
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }
      : graph.paper === 'dots'
      ? {
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }
      : undefined;

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleAddNode}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-[#E5E5EA] active:scale-95 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add node
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection', true);
            if (connectFromId) {
              setConnectFromId(null);
            } else if (selectedNode) {
              setConnectFromId(selectedNode.id);
            } else if (graph.nodes[0]) {
              setConnectFromId(graph.nodes[0].id);
            }
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border active:scale-95 transition cursor-pointer ${
            connectFromId
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
              : 'bg-[#141418] text-white border-[#282830] hover:bg-[#1E1E24]'
          }`}
        >
          {connectFromId ? (
            <>
              <Unlink className="w-3.5 h-3.5" />
              Tap target node…
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5" />
              Connect
            </>
          )}
        </button>

        <button
          type="button"
          onClick={cyclePaper}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#141418] border border-[#282830] text-xs font-medium text-[#D1D1D6] hover:bg-[#1E1E24] active:scale-95 transition cursor-pointer capitalize"
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          {graph.paper}
        </button>

        {/* Zoom Controls (mirrors pinch-to-zoom) */}
        <div className="ml-auto inline-flex items-center gap-0.5 rounded-xl bg-[#141418] border border-[#282830] p-0.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection', true);
              setZoom((prev) => clampZoom(prev - 0.25));
            }}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            className="p-1.5 rounded-lg text-[#D1D1D6] hover:text-white hover:bg-[#1F1F26] disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection', true);
              setZoom(1);
            }}
            aria-label="Reset zoom"
            title="Reset zoom to 100%"
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-white hover:bg-[#1F1F26] tabular-nums cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection', true);
              setZoom((prev) => clampZoom(prev + 0.25));
            }}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            className="p-1.5 rounded-lg text-[#D1D1D6] hover:text-white hover:bg-[#1F1F26] disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Graph Canvas (pinch with two fingers to zoom) */}
      <div
        ref={scrollerRef}
        className="w-full max-h-[480px] overflow-auto rounded-[20px] border border-[#26262C] bg-[#0B0B0D] touch-pan-x touch-pan-y"
      >
        <div
          style={{
            width: Math.round(CANVAS_W * zoom),
            height: Math.round(CANVAS_H * zoom),
            minWidth: '100%',
          }}
          className="relative"
        >
          <div
            ref={canvasRef}
            onClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
              setConnectFromId(null);
            }}
            style={{
              ...paperBgStyle,
              width: CANVAS_W,
              height: CANVAS_H,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
            className="relative bg-[#0B0B0D] overflow-hidden select-none"
          >
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <marker
              id="graph-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="rgba(255,255,255,0.45)" />
            </marker>
          </defs>
          {graph.edges.map((edge) => {
            const from = graph.nodes.find((n) => n.id === edge.from);
            const to = graph.nodes.find((n) => n.id === edge.to);
            if (!from || !to) return null;
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2;
            const active = selectedEdgeId === edge.id;
            return (
              <g key={edge.id}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={active ? '#ffffff' : 'rgba(255,255,255,0.34)'}
                  strokeWidth={active ? 2.5 : 1.75}
                  markerEnd="url(#graph-arrow)"
                />
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="transparent"
                  strokeWidth={18}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic('selection', true);
                    setSelectedNodeId(null);
                    setSelectedEdgeId(edge.id);
                  }}
                />
                {edge.label && (
                  <g>
                    <rect
                      x={mx - 28}
                      y={my - 10}
                      width={56}
                      height={20}
                      rx={6}
                      fill="#141418"
                      stroke="rgba(255,255,255,0.2)"
                    />
                    <text
                      x={mx}
                      y={my + 4}
                      textAnchor="middle"
                      fill="#E5E5EA"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {graph.nodes.map((node) => {
          const isSelected = selectedNodeId === node.id;
          const isConnectSource = connectFromId === node.id;
          const shapeClass =
            node.shape === 'pill'
              ? 'rounded-full px-4 py-2'
              : node.shape === 'rect'
              ? 'rounded-md px-3.5 py-2'
              : node.shape === 'diamond'
              ? 'rounded-xl px-3 py-2 border-dashed'
              : 'rounded-2xl px-3.5 py-2';

          return (
            <div
              key={node.id}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              onPointerMove={handleNodePointerMove}
              onPointerUp={() => handleNodePointerUp(node)}
              onClick={(e) => e.stopPropagation()}
              style={{
                left: node.x,
                top: node.y,
                backgroundColor: node.color,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute max-w-[140px] min-w-[78px] text-center border text-[12.5px] font-semibold text-white shadow-lg cursor-grab active:cursor-grabbing transition-shadow ${shapeClass} ${
                isConnectSource
                  ? 'border-sky-400 ring-2 ring-sky-400/50'
                  : isSelected
                  ? 'border-white ring-2 ring-white/30'
                  : 'border-white/25'
              }`}
            >
              <span className="line-clamp-2 break-words">{node.text || 'Node'}</span>
            </div>
          );
        })}

        {graph.nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#6E6E73] pointer-events-none">
            Tap &quot;Add node&quot; to start building your graph
          </div>
        )}
        </div>
        </div>
      </div>

      {/* Selected Node Inspector */}
      {selectedNode && (
        <div className="p-3.5 rounded-2xl bg-[#111114] border border-[#282830] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#A1A1AA] uppercase tracking-wider">
              Edit Node
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleDeleteNode(selectedNode.id)}
                aria-label="Delete node"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#FF453A] hover:bg-[#241313] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close inspector"
                className="p-1 rounded-lg text-[#8E8E93] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={selectedNode.text}
            onChange={(e) =>
              handleUpdateNode(selectedNode.id, { text: e.target.value })
            }
            placeholder="Node label"
            aria-label="Node text"
            className="w-full bg-[#1A1A1F] border border-[#2E2E36] focus:border-white rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
          />

          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              {GRAPH_NODE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection', true);
                    handleUpdateNode(selectedNode.id, { color: hex });
                  }}
                  style={{ backgroundColor: hex }}
                  aria-label={`Set color ${hex}`}
                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                    selectedNode.color === hex
                      ? 'border-white ring-2 ring-white/30'
                      : 'border-white/25'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1">
              {NODE_SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection', true);
                    handleUpdateNode(selectedNode.id, { shape: s.id });
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    selectedNode.shape === s.id
                      ? 'bg-white text-black border-white'
                      : 'bg-[#1A1A1F] text-[#C4C4CC] border-[#2C2C34]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Selected Edge Inspector */}
      {selectedEdge && (
        <div className="p-3.5 rounded-2xl bg-[#111114] border border-[#282830] flex items-center gap-2">
          <input
            type="text"
            value={selectedEdge.label ?? ''}
            onChange={(e) =>
              updateGraph({
                edges: graph.edges.map((ed) =>
                  ed.id === selectedEdge.id
                    ? { ...ed, label: e.target.value || undefined }
                    : ed
                ),
              })
            }
            placeholder="Edge label (e.g. Yes, Next)"
            aria-label="Edge label"
            className="flex-1 bg-[#1A1A1F] border border-[#2E2E36] focus:border-white rounded-xl px-3 py-2 text-sm text-white outline-none"
          />
          <button
            type="button"
            onClick={() => handleDeleteEdge(selectedEdge.id)}
            aria-label="Remove connection"
            className="px-3 py-2 rounded-xl bg-[#241313] text-[#FF453A] text-xs font-semibold cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      <p className="text-[11.5px] text-[#8E8E93] px-1">
        Pinch with two fingers (or use +/-) to zoom. Drag any node to move it.
        Tap a node to edit, or use Connect to link nodes.
      </p>
    </div>
  );
}
