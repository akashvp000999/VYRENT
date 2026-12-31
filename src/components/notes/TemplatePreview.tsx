import type { ChartData, ChartType, GraphData } from '../../types/vault';

interface ChartPreviewSvgProps {
  type: ChartType;
  data?: ChartData;
}

const DEFAULT_MULTI_COLORS = [
  '#0A84FF',
  '#5AC8FA',
  '#34C759',
  '#FF9500',
  '#FF3B30',
  '#8E7BFF',
  '#2DD4BF',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcWedge(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function ChartPreviewSvg({ type, data }: ChartPreviewSvgProps) {
  const points = data?.points?.filter((p) => Number.isFinite(p.value));
  const hasReal = Boolean(points && points.length >= 2);

  if (type === 'bar') {
    const vals = hasReal ? points!.slice(0, 6).map((p) => Math.max(4, p.value)) : [20, 38, 60, 82, 100];
    const maxV = Math.max(...vals, 1);
    const slot = 160 / vals.length;
    const barW = Math.min(22, slot * 0.68);
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {vals.map((v, i) => {
          const h = Math.max(10, (v / maxV) * 76);
          const x = 10 + i * slot + (slot - barW) / 2;
          const y = 88 - h;
          const fill = hasReal
            ? points![i]?.color || DEFAULT_MULTI_COLORS[i % DEFAULT_MULTI_COLORS.length]
            : DEFAULT_MULTI_COLORS[i % DEFAULT_MULTI_COLORS.length];
          return <rect key={i} x={x} y={y} width={barW} height={h} rx="4" fill={fill} />;
        })}
      </svg>
    );
  }

  if (type === 'horizontal-bar') {
    const vals = hasReal ? points!.slice(0, 4).map((p) => Math.max(4, p.value)) : [92, 72, 54, 36];
    const maxV = Math.max(...vals, 1);
    const colors = ['#0D9488', '#2563EB', '#10B981', '#F59E0B'];
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {vals.map((v, i) => {
          const w = Math.max(18, (v / maxV) * 140);
          const y = 14 + i * 20;
          const fill = hasReal ? points![i]?.color || colors[i % colors.length] : colors[i % colors.length];
          return (
            <g key={i}>
              <rect x="20" y={y} width="140" height="12" rx="4" fill="#EEF2F6" />
              <rect x="20" y={y} width={w} height="12" rx="4" fill={fill} />
            </g>
          );
        })}
      </svg>
    );
  }

  if (type === 'line') {
    const vals = hasReal ? points!.slice(0, 7).map((p) => p.value) : [18, 36, 33, 49, 66, 74, 88];
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals, minV + 1);
    const coords = vals.map((v, i) => ({
      x: 20 + (i * 140) / Math.max(1, vals.length - 1),
      y: 80 - ((v - minV) / (maxV - minV)) * 60,
    }));
    const d = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <path d={d} fill="none" stroke="#22C55E" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r="4.5" fill="#22C55E" />
        ))}
      </svg>
    );
  }

  if (type === 'area') {
    const vals = hasReal ? points!.slice(0, 7).map((p) => p.value) : [20, 34, 42, 56, 62, 74, 88];
    const minV = Math.min(...vals, 0);
    const maxV = Math.max(...vals, minV + 1);
    const coords = vals.map((v, i) => ({
      x: 18 + (i * 144) / Math.max(1, vals.length - 1),
      y: 82 - ((v - minV) / (maxV - minV)) * 62,
    }));
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x} 86 L ${coords[0].x} 86 Z`;
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <path d={areaD} fill="#6366F1" fillOpacity="0.26" />
        <path d={lineD} fill="none" stroke="#6366F1" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r="4" fill="#6366F1" />
        ))}
      </svg>
    );
  }

  if (type === 'pie') {
    const vals = hasReal ? points!.slice(0, 5).map((p) => Math.max(1, p.value)) : [30, 26, 20, 14, 10];
    const colors = ['#7C6CF6', '#2DD4BF', '#60A5FA', '#FCD34D', '#FB923C'];
    const total = vals.reduce((s, v) => s + v, 0) || 1;
    let angle = 0;
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {vals.map((v, i) => {
          const span = (v / total) * 360;
          const d = describeArcWedge(90, 50, 36, angle, angle + span);
          angle += span;
          const fill = hasReal ? points![i]?.color || colors[i % colors.length] : colors[i % colors.length];
          return <path key={i} d={d} fill={fill} />;
        })}
      </svg>
    );
  }

  if (type === 'donut') {
    const vals = hasReal ? points!.slice(0, 5).map((p) => Math.max(1, p.value)) : [30, 25, 22, 23];
    const colors = ['#0A84FF', '#34C759', '#FACC15', '#FF9500', '#A78BFA'];
    const total = vals.reduce((s, v) => s + v, 0) || 1;
    let angle = 0;
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {vals.map((v, i) => {
          const span = (v / total) * 360;
          const d = describeArcWedge(90, 50, 36, angle, angle + span);
          angle += span;
          const fill = hasReal ? points![i]?.color || colors[i % colors.length] : colors[i % colors.length];
          return <path key={i} d={d} fill={fill} />;
        })}
        <circle cx="90" cy="50" r="20" fill="#FFFFFF" />
      </svg>
    );
  }

  if (type === 'scatter') {
    const pts = hasReal
      ? points!.slice(0, 8).map((p, idx) => ({
          x: 18 + (((p.x ?? (idx + 1) * 14) % 100) / 100) * 144,
          y: 84 - Math.min(1, Math.max(0, p.value / 100)) * 68,
        }))
      : [
          { x: 18, y: 84 },
          { x: 52, y: 68 },
          { x: 86, y: 52 },
          { x: 120, y: 36 },
          { x: 158, y: 20 },
        ];
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {pts.map((pt, i) => (
          <circle key={i} cx={pt.x} cy={pt.y} r="6.5" fill="#F97316" />
        ))}
      </svg>
    );
  }

  // Radar
  const vals = hasReal ? points!.slice(0, 6).map((p) => Math.min(100, Math.max(15, p.value))) : [82, 58, 70, 88, 66];
  const n = Math.max(3, vals.length);
  const cx = 90;
  const cy = 50;
  const R = 36;
  const spokeEnds = Array.from({ length: n }).map((_, i) =>
    polarToCartesian(cx, cy, R, (360 / n) * i)
  );
  const polyPts = vals.map((v, i) =>
    polarToCartesian(cx, cy, (v / 100) * R, (360 / n) * i)
  );
  const polyStr = polyPts.map((p) => `${p.x},${p.y}`).join(' ');
  return (
    <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
      {spokeEnds.map((end, i) => (
        <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="#CBD5E1" strokeWidth="1.2" />
      ))}
      <polygon
        points={polyStr}
        fill="#6366F1"
        fillOpacity="0.28"
        stroke="#6366F1"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {polyPts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill="#6366F1" />
      ))}
    </svg>
  );
}

interface DiagramPreviewSvgProps {
  templateId?: string;
  graph?: GraphData;
}

export function DiagramPreviewSvg({ templateId, graph }: DiagramPreviewSvgProps) {
  if (graph && graph.nodes.length > 0) {
    const xs = graph.nodes.map((n) => n.x);
    const ys = graph.nodes.map((n) => n.y);
    const minX = Math.min(...xs) - 60;
    const maxX = Math.max(...xs) + 60;
    const minY = Math.min(...ys) - 36;
    const maxY = Math.max(...ys) + 36;
    const spanX = Math.max(180, maxX - minX);
    const spanY = Math.max(100, maxY - minY);
    const sx = (x: number) => 10 + ((x - minX) / spanX) * 160;
    const sy = (y: number) => 8 + ((y - minY) / spanY) * 84;
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {graph.edges.map((e) => {
          const from = graph.nodes.find((n) => n.id === e.from);
          const to = graph.nodes.find((n) => n.id === e.to);
          if (!from || !to) return null;
          return (
            <line
              key={e.id}
              x1={sx(from.x)}
              y1={sy(from.y)}
              x2={sx(to.x)}
              y2={sy(to.y)}
              stroke="#94A3B8"
              strokeWidth="2"
            />
          );
        })}
        {graph.nodes.map((n, idx) => {
          const fill = DEFAULT_MULTI_COLORS[idx % DEFAULT_MULTI_COLORS.length];
          return (
            <rect
              key={n.id}
              x={sx(n.x) - 16}
              y={sy(n.y) - 7}
              width="32"
              height="14"
              rx="4"
              fill={fill}
            />
          );
        })}
      </svg>
    );
  }

  if (templateId === 'flowchart') {
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <line x1="90" y1="24" x2="90" y2="38" stroke="#64748B" strokeWidth="2.5" />
        <line x1="90" y1="58" x2="52" y2="76" stroke="#64748B" strokeWidth="2.5" />
        <line x1="90" y1="58" x2="128" y2="76" stroke="#64748B" strokeWidth="2.5" />
        <rect x="64" y="10" width="52" height="16" rx="8" fill="#0D9488" />
        <polygon points="90,34 118,50 90,66 62,50" fill="#F59E0B" />
        <rect x="26" y="72" width="50" height="16" rx="4" fill="#10B981" />
        <rect x="104" y="72" width="50" height="16" rx="4" fill="#EF4444" />
      </svg>
    );
  }

  if (templateId === 'pros-cons') {
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <rect x="16" y="14" width="66" height="16" rx="5" fill="#10B981" />
        <rect x="16" y="38" width="66" height="11" rx="4" fill="#A7F3D0" />
        <rect x="16" y="55" width="56" height="11" rx="4" fill="#6EE7B7" />
        <rect x="16" y="72" width="62" height="11" rx="4" fill="#A7F3D0" />
        <rect x="98" y="14" width="66" height="16" rx="5" fill="#EF4444" />
        <rect x="98" y="38" width="66" height="11" rx="4" fill="#FECACA" />
        <rect x="98" y="55" width="52" height="11" rx="4" fill="#FCA5A5" />
        <rect x="98" y="72" width="60" height="11" rx="4" fill="#FECACA" />
      </svg>
    );
  }

  if (templateId === 'roadmap') {
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <rect x="16" y="14" width="44" height="13" rx="4" fill="#0D9488" />
        <rect x="44" y="34" width="58" height="13" rx="4" fill="#3B82F6" />
        <rect x="74" y="54" width="52" height="13" rx="4" fill="#F59E0B" />
        <rect x="108" y="74" width="54" height="13" rx="4" fill="#8B5CF6" />
      </svg>
    );
  }

  if (templateId === 'comparison') {
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        <rect x="16" y="16" width="42" height="68" rx="6" fill="#0D9488" fillOpacity="0.88" />
        <rect x="69" y="16" width="42" height="68" rx="6" fill="#3B82F6" fillOpacity="0.88" />
        <rect x="122" y="16" width="42" height="68" rx="6" fill="#8B5CF6" fillOpacity="0.88" />
        <rect x="24" y="30" width="26" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.7" />
        <rect x="77" y="30" width="26" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.7" />
        <rect x="130" y="30" width="26" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.7" />
        <rect x="24" y="44" width="20" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.5" />
        <rect x="77" y="44" width="22" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.5" />
        <rect x="130" y="44" width="18" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.5" />
      </svg>
    );
  }

  if (templateId === 'blank') {
    return (
      <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
        {[24, 52, 80, 108, 136, 156].map((x) =>
          [20, 40, 60, 80].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="#CBD5E1" />
          ))
        )}
        <rect x="66" y="37" width="48" height="26" rx="7" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 3" />
        <line x1="90" y1="45" x2="90" y2="55" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="85" y1="50" x2="95" y2="50" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // Mind Map default
  return (
    <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
      <line x1="90" y1="50" x2="36" y2="22" stroke="#94A3B8" strokeWidth="2.5" />
      <line x1="90" y1="50" x2="144" y2="22" stroke="#94A3B8" strokeWidth="2.5" />
      <line x1="90" y1="50" x2="36" y2="78" stroke="#94A3B8" strokeWidth="2.5" />
      <line x1="90" y1="50" x2="144" y2="78" stroke="#94A3B8" strokeWidth="2.5" />
      <rect x="16" y="12" width="40" height="18" rx="5" fill="#0A84FF" />
      <rect x="124" y="12" width="40" height="18" rx="5" fill="#34C759" />
      <rect x="16" y="70" width="40" height="18" rx="5" fill="#FF9500" />
      <rect x="124" y="70" width="40" height="18" rx="5" fill="#A78BFA" />
      <rect x="64" y="38" width="52" height="24" rx="12" fill="#1E3A8A" />
    </svg>
  );
}

export function TextNotePreview({ content }: { content: string }) {
  const snippet = content.trim();
  if (!snippet) {
    return (
      <div className="w-full h-full p-3 flex flex-col justify-center gap-2 bg-white">
        <div className="h-2.5 w-3/5 rounded-full bg-slate-200" />
        <div className="h-2 w-full rounded-full bg-slate-100" />
        <div className="h-2 w-4/5 rounded-full bg-slate-100" />
      </div>
    );
  }
  return (
    <div className="w-full h-full p-3 bg-white flex flex-col justify-between overflow-hidden">
      <p className="text-[11px] leading-[1.45] text-slate-700 line-clamp-4 font-medium break-words">
        {snippet}
      </p>
      <div className="h-1.5 w-10 rounded-full bg-slate-200 shrink-0" />
    </div>
  );
}
