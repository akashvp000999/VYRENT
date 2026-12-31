import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ChartData, ChartPoint, ChartType } from '../../types/vault';
import {
  buildSmoothLinePath,
  CHART_PALETTE,
  CHART_TYPES,
  computeNiceMax,
  computePieSlices,
  computeRadarPolygon,
  describeArcSlice,
  formatChartValue,
  polarToCartesian,
} from '../../utils/chartsData';
import { triggerHaptic } from '../../utils/haptics';
import { createId } from '../../utils/linkParser';

interface ChartEditorProps {
  chart: ChartData;
  title: string;
  onChange: (next: ChartData) => void;
  onSaved?: (fileName: string) => void;
}

const SVG_W = 520;
const SVG_H = 310;

export function ChartEditor({ chart, title, onChange, onSaved }: ChartEditorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const showLegend = chart.showLegend ?? (chart.type === 'pie' || chart.type === 'donut' || chart.type === 'scatter');
  const showValues = chart.showValues ?? true;
  const unit = chart.unit ?? '';

  const activePoint = useMemo(
    () => chart.points.find((p) => p.id === activeId) ?? null,
    [chart.points, activeId]
  );

  const totalValue = useMemo(
    () => chart.points.reduce((sum, p) => sum + Math.max(0, Number.isFinite(p.value) ? p.value : 0), 0),
    [chart.points]
  );

  const handleTypeSwitch = (nextType: ChartType) => {
    triggerHaptic('selection', true);
    setActiveId(null);
    const nextPoints =
      nextType === 'scatter'
        ? chart.points.map((p, idx) => ({
            ...p,
            x: p.x !== undefined && Number.isFinite(p.x) ? p.x : (idx + 1) * 15,
          }))
        : chart.points;
    onChange({
      ...chart,
      type: nextType,
      points: nextPoints,
      showLegend:
        nextType === 'pie' || nextType === 'donut' || nextType === 'scatter'
          ? true
          : chart.showLegend,
    });
  };

  const updatePoint = (id: string, patch: Partial<ChartPoint>) => {
    onChange({
      ...chart,
      points: chart.points.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const cycleColor = (point: ChartPoint) => {
    const idx = CHART_PALETTE.indexOf(
      point.color as (typeof CHART_PALETTE)[number]
    );
    const nextColor = CHART_PALETTE[(idx + 1) % CHART_PALETTE.length];
    updatePoint(point.id, { color: nextColor });
    triggerHaptic('selection', true);
  };

  const handleAddRow = () => {
    const idx = chart.points.length;
    const newPoint: ChartPoint = {
      id: createId(),
      label: `Item ${idx + 1}`,
      value: 50,
      x: chart.type === 'scatter' ? (idx + 1) * 15 : undefined,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    };
    onChange({
      ...chart,
      points: [...chart.points, newPoint],
    });
    triggerHaptic('selection', true);
  };

  const handleDeleteRow = (id: string) => {
    if (chart.points.length <= 1) return;
    if (activeId === id) setActiveId(null);
    onChange({
      ...chart,
      points: chart.points.filter((p) => p.id !== id),
    });
    triggerHaptic('medium', true);
  };

  const handleExportPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serialized = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([serialized], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = SVG_W * scale;
      canvas.height = (SVG_H + 54) * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#09090B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${20 * scale}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(title.trim() || 'Chart', 24 * scale, 34 * scale);
        ctx.drawImage(img, 0, 44 * scale, SVG_W * scale, SVG_H * scale);
        const pngUrl = canvas.toDataURL('image/png');
        const slug =
          (title.trim() || `${chart.type}-chart`)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'chart';
        const fileName = `${slug}.png`;
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        triggerHaptic('success', true);
        onSaved?.(fileName);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  // --- SVG Chart Renderers ---
  const renderChartBody = () => {
    const points = chart.points;
    if (points.length === 0) return null;

    if (chart.type === 'bar') {
      const padL = 48;
      const padR = 20;
      const padT = 26;
      const padB = 46;
      const plotW = SVG_W - padL - padR;
      const plotH = SVG_H - padT - padB;
      const maxVal = computeNiceMax(points.map((p) => p.value));
      const slotW = plotW / points.length;
      const barW = Math.min(54, Math.max(12, slotW * 0.62));
      const ticks = [0, 0.25, 0.5, 0.75, 1];

      return (
        <g>
          {ticks.map((t) => {
            const y = padT + plotH - plotH * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={SVG_W - padR}
                  y2={y}
                  stroke="#222228"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#71717A"
                  fontSize="11"
                >
                  {formatChartValue(maxVal * t, unit)}
                </text>
              </g>
            );
          })}

          {points.map((p, idx) => {
            const val = Math.max(0, Number.isFinite(p.value) ? p.value : 0);
            const h = maxVal > 0 ? (val / maxVal) * plotH : 0;
            const x = padL + idx * slotW + (slotW - barW) / 2;
            const y = padT + plotH - h;
            const isActive = activeId === p.id;
            return (
              <g
                key={p.id}
                onMouseEnter={() => setActiveId(p.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((cur) => (cur === p.id ? null : p.id))}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(2, h)}
                  rx={6}
                  fill={p.color}
                  opacity={activeId && !isActive ? 0.45 : 1}
                />
                {showValues && (
                  <text
                    x={x + barW / 2}
                    y={Math.max(14, y - 6)}
                    textAnchor="middle"
                    fill="#E4E4E7"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {formatChartValue(val, unit)}
                  </text>
                )}
                <text
                  x={x + barW / 2}
                  y={padT + plotH + 20}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : '#A1A1AA'}
                  fontSize="11.5"
                >
                  {p.label.length > 10 ? `${p.label.slice(0, 9)}…` : p.label}
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (chart.type === 'horizontal-bar') {
      const padL = 104;
      const padR = 58;
      const padT = 22;
      const padB = 22;
      const plotW = SVG_W - padL - padR;
      const plotH = SVG_H - padT - padB;
      const maxVal = computeNiceMax(points.map((p) => p.value));
      const rowH = plotH / points.length;
      const barH = Math.min(34, Math.max(12, rowH * 0.58));

      return (
        <g>
          {[0, 0.5, 1].map((t) => {
            const x = padL + plotW * t;
            return (
              <line
                key={t}
                x1={x}
                y1={padT}
                x2={x}
                y2={SVG_H - padB}
                stroke="#222228"
                strokeDasharray={t === 0 ? undefined : '4 4'}
              />
            );
          })}
          {points.map((p, idx) => {
            const val = Math.max(0, Number.isFinite(p.value) ? p.value : 0);
            const w = maxVal > 0 ? (val / maxVal) * plotW : 0;
            const y = padT + idx * rowH + (rowH - barH) / 2;
            const isActive = activeId === p.id;
            return (
              <g
                key={p.id}
                onMouseEnter={() => setActiveId(p.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((cur) => (cur === p.id ? null : p.id))}
                className="cursor-pointer"
              >
                <text
                  x={padL - 10}
                  y={y + barH / 2 + 4}
                  textAnchor="end"
                  fill={isActive ? '#FFFFFF' : '#D4D4D8'}
                  fontSize="12"
                >
                  {p.label.length > 13 ? `${p.label.slice(0, 12)}…` : p.label}
                </text>
                <rect
                  x={padL}
                  y={y}
                  width={plotW}
                  height={barH}
                  rx={6}
                  fill="#18181D"
                />
                <rect
                  x={padL}
                  y={y}
                  width={Math.max(4, w)}
                  height={barH}
                  rx={6}
                  fill={p.color}
                  opacity={activeId && !isActive ? 0.45 : 1}
                />
                {showValues && (
                  <text
                    x={padL + plotW + 8}
                    y={y + barH / 2 + 4}
                    fill="#E4E4E7"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {formatChartValue(val, unit)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      );
    }

    if (chart.type === 'line' || chart.type === 'area') {
      const padL = 48;
      const padR = 24;
      const padT = 28;
      const padB = 44;
      const plotW = SVG_W - padL - padR;
      const plotH = SVG_H - padT - padB;
      const maxVal = computeNiceMax(points.map((p) => p.value));
      const strokeColor = points[0]?.color || '#38BDF8';
      const coords = points.map((p, idx) => {
        const val = Math.max(0, Number.isFinite(p.value) ? p.value : 0);
        const x =
          points.length === 1
            ? padL + plotW / 2
            : padL + (idx / (points.length - 1)) * plotW;
        const y = padT + plotH - (maxVal > 0 ? (val / maxVal) * plotH : 0);
        return { x, y, point: p, val };
      });
      const linePath = buildSmoothLinePath(coords);
      const areaPath =
        coords.length > 0
          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(
              padT + plotH
            ).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padT + plotH).toFixed(
              2
            )} Z`
          : '';

      return (
        <g>
          <defs>
            <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.42" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH - plotH * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={SVG_W - padR}
                  y2={y}
                  stroke="#222228"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#71717A"
                  fontSize="11"
                >
                  {formatChartValue(maxVal * t, unit)}
                </text>
              </g>
            );
          })}
          {chart.type === 'area' && areaPath && (
            <path d={areaPath} fill="url(#chartAreaGrad)" />
          )}
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {coords.map((c) => {
            const isActive = activeId === c.point.id;
            return (
              <g
                key={c.point.id}
                onMouseEnter={() => setActiveId(c.point.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((cur) => (cur === c.point.id ? null : c.point.id))}
                className="cursor-pointer"
              >
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isActive ? 7.5 : 5}
                  fill="#09090B"
                  stroke={c.point.color || strokeColor}
                  strokeWidth="2.5"
                />
                {showValues && (
                  <text
                    x={c.x}
                    y={Math.max(14, c.y - 11)}
                    textAnchor="middle"
                    fill="#E4E4E7"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {formatChartValue(c.val, unit)}
                  </text>
                )}
                <text
                  x={c.x}
                  y={padT + plotH + 20}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : '#A1A1AA'}
                  fontSize="11.5"
                >
                  {c.point.label.length > 9
                    ? `${c.point.label.slice(0, 8)}…`
                    : c.point.label}
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (chart.type === 'pie' || chart.type === 'donut') {
      const cx = SVG_W / 2;
      const cy = SVG_H / 2;
      const outerR = 114;
      const innerR = chart.type === 'donut' ? 62 : 0;
      const { total, slices } = computePieSlices(points);

      return (
        <g>
          {total <= 0 ? (
            <text x={cx} y={cy} textAnchor="middle" fill="#71717A" fontSize="13">
              Enter positive values to render slices
            </text>
          ) : (
            slices.map((s) => {
              const isActive = activeId === s.point.id;
              const d = describeArcSlice(
                cx,
                cy,
                isActive ? outerR + 7 : outerR,
                innerR,
                s.startAngle,
                s.endAngle
              );
              const midAngle = (s.startAngle + s.endAngle) / 2;
              const labelPos = polarToCartesian(
                cx,
                cy,
                chart.type === 'donut' ? (outerR + innerR) / 2 : outerR * 0.62,
                midAngle
              );
              return (
                <g
                  key={s.point.id}
                  onMouseEnter={() => setActiveId(s.point.id)}
                  onMouseLeave={() => setActiveId(null)}
                  onClick={() => setActiveId((cur) => (cur === s.point.id ? null : s.point.id))}
                  className="cursor-pointer"
                >
                  <path
                    d={d}
                    fill={s.point.color}
                    stroke="#09090B"
                    strokeWidth="2"
                    opacity={activeId && !isActive ? 0.55 : 1}
                  />
                  {showValues && s.percent >= 8 && (
                    <text
                      x={labelPos.x}
                      y={labelPos.y + 4}
                      textAnchor="middle"
                      fill="#09090B"
                      fontSize="11.5"
                      fontWeight="700"
                    >
                      {Math.round(s.percent)}%
                    </text>
                  )}
                </g>
              );
            })
          )}
          {chart.type === 'donut' && total > 0 && (
            <g className="pointer-events-none">
              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="22"
                fontWeight="700"
              >
                {activePoint
                  ? formatChartValue(activePoint.value, unit)
                  : formatChartValue(total, unit)}
              </text>
              <text
                x={cx}
                y={cy + 16}
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="11.5"
              >
                {activePoint ? activePoint.label : 'Total'}
              </text>
            </g>
          )}
        </g>
      );
    }

    if (chart.type === 'scatter') {
      const padL = 48;
      const padR = 26;
      const padT = 26;
      const padB = 42;
      const plotW = SVG_W - padL - padR;
      const plotH = SVG_H - padT - padB;
      const xVals = points.map((p, idx) =>
        p.x !== undefined && Number.isFinite(p.x) ? p.x : (idx + 1) * 15
      );
      const yVals = points.map((p) => (Number.isFinite(p.value) ? p.value : 0));
      const maxX = computeNiceMax(xVals);
      const maxY = computeNiceMax(yVals);

      return (
        <g>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH - plotH * t;
            const x = padL + plotW * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={SVG_W - padR}
                  y2={y}
                  stroke="#222228"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="#1D1D23"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#71717A"
                  fontSize="11"
                >
                  {formatChartValue(maxY * t, unit)}
                </text>
                <text
                  x={x}
                  y={padT + plotH + 18}
                  textAnchor="middle"
                  fill="#71717A"
                  fontSize="11"
                >
                  {Math.round(maxX * t)}
                </text>
              </g>
            );
          })}
          {points.map((p, idx) => {
            const xv = Math.max(0, xVals[idx]);
            const yv = Math.max(0, yVals[idx]);
            const cx = padL + (maxX > 0 ? (xv / maxX) * plotW : 0);
            const cy = padT + plotH - (maxY > 0 ? (yv / maxY) * plotH : 0);
            const isActive = activeId === p.id;
            return (
              <g
                key={p.id}
                onMouseEnter={() => setActiveId(p.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((cur) => (cur === p.id ? null : p.id))}
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 10 : 7.5}
                  fill={p.color}
                  fillOpacity={0.85}
                  stroke={isActive ? '#FFFFFF' : '#09090B'}
                  strokeWidth={isActive ? 2.5 : 1.5}
                />
                {showValues && (
                  <text
                    x={cx}
                    y={Math.max(14, cy - 12)}
                    textAnchor="middle"
                    fill="#D4D4D8"
                    fontSize="10.5"
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      );
    }

    // Radar chart
    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 4;
    const maxR = 104;
    const { vertices } = computeRadarPolygon(points, cx, cy, maxR);
    const polyPts = vertices.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ');
    const rings = [0.25, 0.5, 0.75, 1];

    return (
      <g>
        {rings.map((r) => {
          const ringPts = points
            .map((_, idx) => {
              const pt = polarToCartesian(cx, cy, maxR * r, (idx / points.length) * 360);
              return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={r}
              points={ringPts}
              fill="none"
              stroke="#24242C"
              strokeWidth="1"
            />
          );
        })}
        {vertices.map((v) => {
          const lbl = polarToCartesian(
            cx,
            cy,
            maxR + 22,
            (vertices.indexOf(v) / vertices.length) * 360
          );
          return (
            <g key={`axis-${v.point.id}`}>
              <line x1={cx} y1={cy} x2={v.axisX} y2={v.axisY} stroke="#24242C" />
              <text
                x={lbl.x}
                y={lbl.y + 4}
                textAnchor="middle"
                fill="#D4D4D8"
                fontSize="11.5"
              >
                {v.point.label}
              </text>
            </g>
          );
        })}
        <polygon
          points={polyPts}
          fill="#38BDF8"
          fillOpacity="0.24"
          stroke="#38BDF8"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {vertices.map((v) => {
          const isActive = activeId === v.point.id;
          return (
            <circle
              key={`dot-${v.point.id}`}
              cx={v.x}
              cy={v.y}
              r={isActive ? 7 : 4.5}
              fill={v.point.color}
              stroke="#FFFFFF"
              strokeWidth={isActive ? 2 : 1}
              onMouseEnter={() => setActiveId(v.point.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => setActiveId((cur) => (cur === v.point.id ? null : v.point.id))}
              className="cursor-pointer"
            />
          );
        })}
      </g>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Chart Type Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CHART_TYPES.map((ct) => {
          const active = chart.type === ct.type;
          return (
            <button
              key={ct.type}
              type="button"
              onClick={() => handleTypeSwitch(ct.type)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap border transition active:scale-95 cursor-pointer ${
                active
                  ? 'bg-white text-black border-white'
                  : 'bg-[#101014] text-[#A1A1AA] border-[#24242C] hover:text-white hover:bg-[#1A1A20]'
              }`}
            >
              {ct.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Live SVG Chart Card */}
      <div className="rounded-[22px] bg-[#0B0B0E] border border-[#22222A] p-3">
        <div className="flex items-center justify-between gap-2 mb-2 px-1">
          <div className="text-[12px] text-[#9CA3AF] truncate">
            {activePoint
              ? `${activePoint.label}: ${formatChartValue(activePoint.value, unit)}${
                  totalValue > 0 && (chart.type === 'pie' || chart.type === 'donut')
                    ? ` (${Math.round((Math.max(0, activePoint.value) / totalValue) * 100)}%)`
                    : ''
                }${chart.type === 'scatter' ? ` · X: ${activePoint.x ?? 0}` : ''}`
              : `${chart.points.length} data points · Tap or hover to inspect`}
          </div>
          <button
            type="button"
            onClick={handleExportPng}
            aria-label="Save chart as PNG"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[11.5px] font-semibold hover:bg-[#E5E5EA] active:scale-95 transition cursor-pointer shrink-0"
          >
            <Download className="w-3 h-3" />
            Save PNG
          </button>
        </div>

        <div className="w-full overflow-hidden rounded-xl bg-[#09090B]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label={`${title || chart.type} chart`}
          >
            {renderChartBody()}
          </svg>
        </div>

        {showLegend && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1">
            {chart.points.map((p) => (
              <button
                key={`leg-${p.id}`}
                type="button"
                onClick={() => setActiveId((cur) => (cur === p.id ? null : p.id))}
                className="inline-flex items-center gap-1.5 text-[11.5px] text-[#D4D4D8] hover:text-white cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate max-w-[110px]">{p.label}</span>
                <span className="text-[#71717A] tabular-nums">
                  {formatChartValue(p.value, unit)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Options Row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onChange({ ...chart, showValues: !showValues });
            triggerHaptic('selection', true);
          }}
          className={`px-3 py-1.5 rounded-xl text-[12px] font-medium border cursor-pointer ${
            showValues
              ? 'bg-[#1D1D24] border-white/40 text-white'
              : 'bg-[#0E0E12] border-[#23232B] text-[#8E8E93]'
          }`}
        >
          Values: {showValues ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={() => {
            onChange({ ...chart, showLegend: !showLegend });
            triggerHaptic('selection', true);
          }}
          className={`px-3 py-1.5 rounded-xl text-[12px] font-medium border cursor-pointer ${
            showLegend
              ? 'bg-[#1D1D24] border-white/40 text-white'
              : 'bg-[#0E0E12] border-[#23232B] text-[#8E8E93]'
          }`}
        >
          Legend: {showLegend ? 'On' : 'Off'}
        </button>
        <input
          type="text"
          value={unit}
          onChange={(e) => onChange({ ...chart, unit: e.target.value.slice(0, 6) })}
          placeholder="Unit (e.g. $, %, kg)"
          aria-label="Chart value unit"
          className="w-36 bg-[#0E0E12] border border-[#23232B] focus:border-white/50 rounded-xl px-3 py-1.5 text-[12px] text-white placeholder-[#6E6E73] outline-none"
        />
      </div>

      {/* Data Table */}
      <section className="rounded-[20px] bg-[#0B0B0E] border border-[#22222A] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[13.5px] font-semibold text-white">Chart Data</h3>
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A1A22] hover:bg-[#252530] text-[12px] font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
        </div>

        <div className="space-y-2">
          {chart.points.map((p, idx) => (
            <div key={p.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => cycleColor(p)}
                aria-label={`Change color for ${p.label}`}
                title="Tap to change color"
                className="w-7 h-7 rounded-full border border-white/25 shrink-0 cursor-pointer active:scale-90 transition"
                style={{ backgroundColor: p.color }}
              />
              <input
                type="text"
                value={p.label}
                onChange={(e) => updatePoint(p.id, { label: e.target.value })}
                placeholder={`Label ${idx + 1}`}
                aria-label={`Label row ${idx + 1}`}
                className="flex-1 min-w-0 bg-[#141418] border border-[#26262E] focus:border-white/50 rounded-xl px-2.5 py-2 text-[13px] text-white outline-none"
              />
              {chart.type === 'scatter' && (
                <input
                  type="number"
                  value={p.x ?? 0}
                  onChange={(e) =>
                    updatePoint(p.id, { x: Number(e.target.value) || 0 })
                  }
                  placeholder="X"
                  aria-label={`X value row ${idx + 1}`}
                  className="w-16 bg-[#141418] border border-[#26262E] focus:border-white/50 rounded-xl px-2 py-2 text-[13px] text-white outline-none tabular-nums"
                />
              )}
              <input
                type="number"
                value={p.value}
                onChange={(e) =>
                  updatePoint(p.id, { value: Number(e.target.value) || 0 })
                }
                placeholder="Value"
                aria-label={`Value row ${idx + 1}`}
                className="w-20 bg-[#141418] border border-[#26262E] focus:border-white/50 rounded-xl px-2.5 py-2 text-[13px] text-white outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() => handleDeleteRow(p.id)}
                disabled={chart.points.length <= 1}
                aria-label={`Delete row ${idx + 1}`}
                className="p-1.5 rounded-lg text-[#71717A] hover:text-[#FF453A] disabled:opacity-30 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
