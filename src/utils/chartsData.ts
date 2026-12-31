import type { ChartData, ChartPoint, ChartType } from '../types/vault';
import { createId } from './linkParser';

export const CHART_PALETTE = [
  '#38BDF8', // Sky
  '#A78BFA', // Violet
  '#34D399', // Emerald
  '#FBBF24', // Amber
  '#FB7185', // Rose
  '#60A5FA', // Blue
  '#F472B6', // Pink
  '#2DD4BF', // Teal
] as const;

export interface ChartTypeMeta {
  type: ChartType;
  label: string;
  shortLabel: string;
  description: string;
}

export const CHART_TYPES: ChartTypeMeta[] = [
  {
    type: 'bar',
    label: 'Bar Chart',
    shortLabel: 'Bar',
    description: 'Compare values vertically across categories',
  },
  {
    type: 'horizontal-bar',
    label: 'Horizontal Bar',
    shortLabel: 'H-Bar',
    description: 'Ranked comparisons with wide category labels',
  },
  {
    type: 'line',
    label: 'Line Chart',
    shortLabel: 'Line',
    description: 'Track trends and changes over time',
  },
  {
    type: 'area',
    label: 'Area Chart',
    shortLabel: 'Area',
    description: 'Emphasize volume and momentum over time',
  },
  {
    type: 'pie',
    label: 'Pie Chart',
    shortLabel: 'Pie',
    description: 'Show proportional shares of a whole',
  },
  {
    type: 'donut',
    label: 'Donut Chart',
    shortLabel: 'Donut',
    description: 'Clean share breakdown with total in center',
  },
  {
    type: 'scatter',
    label: 'Scatter Plot',
    shortLabel: 'Scatter',
    description: 'Plot X / Y relationships and clusters',
  },
  {
    type: 'radar',
    label: 'Radar Chart',
    shortLabel: 'Radar',
    description: 'Compare strengths across multiple axes',
  },
];

export function isValidChartType(val: unknown): val is ChartType {
  return CHART_TYPES.some((c) => c.type === val);
}

export function getChartTypeMeta(type: ChartType): ChartTypeMeta {
  return CHART_TYPES.find((c) => c.type === type) ?? CHART_TYPES[0];
}

export function createChartFromTemplate(type: ChartType): ChartData {
  const mk = (label: string, value: number, idx: number, x?: number): ChartPoint => ({
    id: createId(),
    label,
    value,
    x,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
  });

  switch (type) {
    case 'pie':
    case 'donut':
      return {
        type,
        unit: '',
        showLegend: true,
        showValues: true,
        points: [
          mk('Category A', 40, 0),
          mk('Category B', 28, 1),
          mk('Category C', 20, 2),
          mk('Category D', 12, 3),
        ],
      };
    case 'scatter':
      return {
        type,
        unit: '',
        showLegend: true,
        showValues: true,
        points: [
          mk('Point 1', 25, 0, 10),
          mk('Point 2', 52, 1, 24),
          mk('Point 3', 44, 2, 38),
          mk('Point 4', 76, 3, 55),
          mk('Point 5', 68, 4, 72),
          mk('Point 6', 90, 5, 88),
        ],
      };
    case 'radar':
      return {
        type,
        unit: '',
        showLegend: true,
        showValues: true,
        points: [
          mk('Focus', 82, 0),
          mk('Energy', 70, 1),
          mk('Speed', 64, 2),
          mk('Quality', 90, 3),
          mk('Consistency', 76, 4),
        ],
      };
    case 'line':
    case 'area':
      return {
        type,
        unit: '',
        showLegend: false,
        showValues: true,
        points: [
          mk('Jan', 30, 0),
          mk('Feb', 48, 0),
          mk('Mar', 42, 0),
          mk('Apr', 68, 0),
          mk('May', 61, 0),
          mk('Jun', 86, 0),
        ],
      };
    case 'horizontal-bar':
      return {
        type,
        unit: '',
        showLegend: false,
        showValues: true,
        points: [
          mk('Item 1', 88, 0),
          mk('Item 2', 72, 1),
          mk('Item 3', 56, 2),
          mk('Item 4', 41, 3),
        ],
      };
    case 'bar':
    default:
      return {
        type: 'bar',
        unit: '',
        showLegend: false,
        showValues: true,
        points: [
          mk('Q1', 42, 0),
          mk('Q2', 64, 1),
          mk('Q3', 55, 2),
          mk('Q4', 82, 3),
        ],
      };
  }
}

export function sanitizeChartData(raw: unknown): ChartData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const type: ChartType = isValidChartType(r.type) ? r.type : 'bar';
  const rawPoints = Array.isArray(r.points) ? r.points : [];
  const points: ChartPoint[] = rawPoints
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => {
      const value = Number(p.value);
      const xRaw = p.x !== undefined && p.x !== null && p.x !== '' ? Number(p.x) : undefined;
      return {
        id: typeof p.id === 'string' && p.id ? p.id : createId(),
        label: typeof p.label === 'string' ? p.label : `Item ${idx + 1}`,
        value: Number.isFinite(value) ? value : 0,
        x: xRaw !== undefined && Number.isFinite(xRaw) ? xRaw : undefined,
        color:
          typeof p.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.color)
            ? p.color
            : CHART_PALETTE[idx % CHART_PALETTE.length],
      };
    });

  return {
    type,
    subtitle: typeof r.subtitle === 'string' ? r.subtitle : undefined,
    unit: typeof r.unit === 'string' ? r.unit : '',
    showLegend: r.showLegend !== undefined ? Boolean(r.showLegend) : type === 'pie' || type === 'donut' || type === 'scatter',
    showValues: r.showValues !== undefined ? Boolean(r.showValues) : true,
    points: points.length > 0 ? points : createChartFromTemplate(type).points,
  };
}

export function formatChartValue(value: number, unit?: string): string {
  const num = Number.isFinite(value)
    ? Math.abs(value) >= 100
      ? Math.round(value).toString()
      : Number(value.toFixed(1)).toString()
    : '0';
  return unit ? `${num}${unit}` : num;
}

export function computeNiceMax(values: number[]): number {
  const maxVal = Math.max(0, ...values.map((v) => (Number.isFinite(v) ? v : 0)));
  if (maxVal <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let nice: number;
  if (normalized <= 1) nice = 1;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 2.5) nice = 2.5;
  else if (normalized <= 5) nice = 5;
  else nice = 10;
  return nice * magnitude;
}

export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Generates an SVG arc path for a pie or donut slice.
 * Handles 360° single-slice case cleanly by splitting into two semicircles.
 */
export function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const sweep = Math.max(0, Math.min(359.99, endAngle - startAngle));
  if (sweep <= 0.01) return '';
  const largeArc = sweep > 180 ? 1 : 0;

  const outerStart = polarToCartesian(cx, cy, outerR, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle + sweep);

  if (innerR <= 0.1) {
    return [
      `M ${cx} ${cy}`,
      `L ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const innerStart = polarToCartesian(cx, cy, innerR, startAngle + sweep);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export interface PieSlice {
  point: ChartPoint;
  value: number;
  percent: number;
  startAngle: number;
  endAngle: number;
}

export function computePieSlices(points: ChartPoint[]): { total: number; slices: PieSlice[] } {
  const positive = points.map((p) => ({ point: p, value: Math.max(0, Number.isFinite(p.value) ? p.value : 0) }));
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) {
    return { total: 0, slices: [] };
  }
  let cursor = 0;
  const slices: PieSlice[] = positive.map((item) => {
    const percent = (item.value / total) * 100;
    const sweep = (item.value / total) * 360;
    const slice: PieSlice = {
      point: item.point,
      value: item.value,
      percent,
      startAngle: cursor,
      endAngle: cursor + sweep,
    };
    cursor += sweep;
    return slice;
  });
  return { total, slices };
}

export function computeRadarPolygon(
  points: ChartPoint[],
  cx: number,
  cy: number,
  maxRadius: number
): { maxVal: number; vertices: Array<{ x: number; y: number; axisX: number; axisY: number; point: ChartPoint }> } {
  const count = Math.max(points.length, 1);
  const maxVal = computeNiceMax(points.map((p) => p.value));
  const vertices = points.map((p, idx) => {
    const angle = (idx / count) * 360;
    const ratio = maxVal > 0 ? Math.max(0, Math.min(1, (Number.isFinite(p.value) ? p.value : 0) / maxVal)) : 0;
    const outer = polarToCartesian(cx, cy, maxRadius, angle);
    const valPos = polarToCartesian(cx, cy, maxRadius * ratio, angle);
    return { x: valPos.x, y: valPos.y, axisX: outer.x, axisY: outer.y, point: p };
  });
  return { maxVal, vertices };
}

export function buildSmoothLinePath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  const parts = [`M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`];
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = (prev.x + curr.x) / 2;
    parts.push(
      `C ${midX.toFixed(2)} ${prev.y.toFixed(2)}, ${midX.toFixed(2)} ${curr.y.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`
    );
  }
  return parts.join(' ');
}
