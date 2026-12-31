import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSmoothLinePath,
  CHART_TYPES,
  computeNiceMax,
  computePieSlices,
  computeRadarPolygon,
  createChartFromTemplate,
  describeArcSlice,
  formatChartValue,
  isValidChartType,
  sanitizeChartData,
} from './chartsData.ts';
import {
  createNewNote,
  deserializeNotes,
  filterAndSortNotes,
  serializeNotes,
} from './notesData.ts';

test('CHART_TYPES exposes all 8 requested chart styles', () => {
  const types = CHART_TYPES.map((t) => t.type);
  assert.deepEqual(types, [
    'bar',
    'horizontal-bar',
    'line',
    'area',
    'pie',
    'donut',
    'scatter',
    'radar',
  ]);
  for (const t of types) {
    assert.equal(isValidChartType(t), true);
    const data = createChartFromTemplate(t);
    assert.equal(data.type, t);
    assert.ok(data.points.length >= 4);
  }
  assert.equal(isValidChartType('unknown'), false);
});

test('computePieSlices and describeArcSlice compute valid geometry', () => {
  const pie = createChartFromTemplate('pie');
  const { total, slices } = computePieSlices(pie.points);
  assert.equal(total, 100);
  assert.equal(slices.length, 4);
  assert.equal(slices[0].startAngle, 0);
  assert.equal(Math.round(slices[slices.length - 1].endAngle), 360);

  const solidPath = describeArcSlice(100, 100, 80, 0, 0, 90);
  assert.ok(solidPath.startsWith('M 100 100'));
  assert.ok(solidPath.endsWith('Z'));

  const donutPath = describeArcSlice(100, 100, 80, 44, 0, 120);
  assert.ok(donutPath.includes('A 80 80'));
  assert.ok(donutPath.includes('A 44 44'));
  assert.equal(describeArcSlice(100, 100, 80, 0, 50, 50), '');

  const zeroPie = computePieSlices([
    { id: '1', label: 'A', value: 0, color: '#fff' },
  ]);
  assert.equal(zeroPie.total, 0);
  assert.equal(zeroPie.slices.length, 0);
});

test('computeNiceMax, computeRadarPolygon, buildSmoothLinePath, formatChartValue', () => {
  assert.equal(computeNiceMax([0]), 100);
  assert.equal(computeNiceMax([18, 42, 77]), 100);
  assert.equal(computeNiceMax([11, 14]), 20);
  assert.equal(formatChartValue(45.5, '%'), '45.5%');
  assert.equal(formatChartValue(124.8, 'k'), '125k');

  const radar = createChartFromTemplate('radar');
  const poly = computeRadarPolygon(radar.points, 150, 150, 100);
  assert.equal(poly.vertices.length, 5);
  assert.ok(poly.maxVal >= 90);

  const path = buildSmoothLinePath([
    { x: 10, y: 100 },
    { x: 50, y: 60 },
    { x: 90, y: 80 },
  ]);
  assert.ok(path.startsWith('M 10.00 100.00'));
  assert.ok(path.includes('C '));
});

test('sanitizeChartData and notesData roundtrip preserve chart & multi-page memos', () => {
  const sanitized = sanitizeChartData({
    type: 'scatter',
    unit: 'ms',
    points: [{ label: 'Req 1', value: '42', x: '12', color: '#38BDF8' }],
  });
  assert.ok(sanitized);
  assert.equal(sanitized.type, 'scatter');
  assert.equal(sanitized.points[0].value, 42);
  assert.equal(sanitized.points[0].x, 12);

  const chartNote = createNewNote('chart', { chartType: 'donut', title: 'Budget' });
  const memoNote = createNewNote('drawing', { title: 'Quick Memo' });
  memoNote.drawingPages = ['data:image/png;base64,AAA', 'data:image/png;base64,BBB'];
  memoNote.aodPinned = true;

  const restored = deserializeNotes(serializeNotes([chartNote, memoNote]));
  assert.equal(restored.length, 2);
  assert.equal(restored[0].kind, 'chart');
  assert.equal(restored[0].chart?.type, 'donut');
  assert.equal(restored[1].kind, 'drawing');
  assert.equal(restored[1].drawingPaper, 'black');
  assert.equal(restored[1].drawingPages?.length, 2);
  assert.equal(restored[1].aodPinned, true);

  const found = filterAndSortNotes(restored, 'all', 'Category A');
  assert.equal(found.length, 1);
  assert.equal(found[0].id, chartNote.id);
});
