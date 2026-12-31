import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRAPH_TEMPLATES,
  createGraphFromTemplate,
  createNewNote,
  deserializeNotes,
  filterAndSortNotes,
  serializeNotes,
} from './notesData';

test('all graph templates create unique IDs and valid non-self edges', () => {
  assert.equal(GRAPH_TEMPLATES.length, 6);
  const templateIds = new Set(GRAPH_TEMPLATES.map((t) => t.id));
  assert.ok(templateIds.has('mind-map'));
  assert.ok(templateIds.has('flowchart'));
  assert.ok(templateIds.has('pros-cons'));
  assert.ok(templateIds.has('roadmap'));
  assert.ok(templateIds.has('comparison'));
  assert.ok(templateIds.has('blank'));

  for (const template of GRAPH_TEMPLATES) {
    const g1 = createGraphFromTemplate(template.id);
    const g2 = createGraphFromTemplate(template.id);

    assert.equal(g1.templateId, template.id);
    assert.ok(g1.nodes.length >= 1, `Expected nodes for ${template.id}`);

    const ids1 = new Set(g1.nodes.map((n) => n.id));
    const ids2 = new Set(g2.nodes.map((n) => n.id));
    assert.equal(ids1.size, g1.nodes.length, `Duplicate node IDs in ${template.id}`);

    for (const id of ids1) {
      assert.equal(ids2.has(id), false, `IDs should be unique per instance in ${template.id}`);
    }

    const edgeIds = new Set<string>();
    for (const edge of g1.edges) {
      assert.equal(edgeIds.has(edge.id), false, `Duplicate edge ID in ${template.id}`);
      edgeIds.add(edge.id);
      assert.ok(ids1.has(edge.from), `Edge from missing node in ${template.id}`);
      assert.ok(ids1.has(edge.to), `Edge to missing node in ${template.id}`);
      assert.notEqual(edge.from, edge.to, `Self-loop edge in ${template.id}`);
    }
  }
});

test('createNewNote sets sensible defaults per note kind', () => {
  const text = createNewNote('text');
  assert.equal(text.kind, 'text');
  assert.equal(text.title, 'Untitled Note');
  assert.equal(text.graph, undefined);
  assert.equal(text.drawingDataUrl, null);

  const graph = createNewNote('graph', { templateId: 'flowchart' });
  assert.equal(graph.kind, 'graph');
  assert.equal(graph.title, 'Flowchart');
  assert.equal(graph.graph?.templateId, 'flowchart');
  assert.ok((graph.graph?.nodes.length ?? 0) >= 4);

  const drawing = createNewNote('drawing', { drawingPaper: 'grid', title: 'UI Wireframe' });
  assert.equal(drawing.kind, 'drawing');
  assert.equal(drawing.title, 'UI Wireframe');
  assert.equal(drawing.drawingPaper, 'grid');
  assert.equal(drawing.drawingDataUrl, null);
});

test('filterAndSortNotes prioritizes pinned notes and searches graph node labels', () => {
  const n1 = {
    ...createNewNote('text', { title: 'Shopping List', content: 'Buy milk', category: 'Home' }),
    pinned: false,
    updatedAt: '2026-01-03T00:00:00.000Z',
  };
  const n2 = {
    ...createNewNote('graph', { title: 'Launch Plan', templateId: 'mind-map' }),
    pinned: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  n2.graph!.nodes[0].text = 'Beta Launch Checklist';

  const n3 = {
    ...createNewNote('drawing', { title: 'Logo Sketch' }),
    pinned: false,
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  const sortedAll = filterAndSortNotes([n1, n2, n3], 'all', '');
  assert.deepEqual(
    sortedAll.map((n) => n.title),
    ['Launch Plan', 'Shopping List', 'Logo Sketch']
  );

  const onlyGraphs = filterAndSortNotes([n1, n2, n3], 'graph', '');
  assert.equal(onlyGraphs.length, 1);
  assert.equal(onlyGraphs[0].title, 'Launch Plan');

  const byNodeText = filterAndSortNotes([n1, n2, n3], 'all', 'checklist');
  assert.equal(byNodeText.length, 1);
  assert.equal(byNodeText[0].title, 'Launch Plan');
});

test('serializeNotes and deserializeNotes roundtrip valid notes and reject garbage', () => {
  const graphNote = createNewNote('graph', {
    title: 'Architecture',
    templateId: 'comparison',
    category: 'Work',
  });
  const drawingNote = {
    ...createNewNote('drawing', { title: 'Diagram', drawingPaper: 'blank' }),
    drawingDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    pinned: true,
  };

  const raw = serializeNotes([graphNote, drawingNote]);
  const roundtrip = deserializeNotes(raw);
  assert.equal(roundtrip.length, 2);
  assert.equal(roundtrip[0].title, 'Architecture');
  assert.equal(roundtrip[0].category, 'Work');
  assert.equal(roundtrip[0].graph?.nodes.length, graphNote.graph?.nodes.length);
  assert.equal(roundtrip[0].graph?.edges.length, graphNote.graph?.edges.length);
  assert.equal(roundtrip[1].drawingDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(roundtrip[1].pinned, true);
  assert.equal(roundtrip[1].drawingPaper, 'blank');

  assert.deepEqual(deserializeNotes(null), []);
  assert.deepEqual(deserializeNotes('not json'), []);
  assert.deepEqual(deserializeNotes('{"bad":true}'), []);

  // Filters dangling & self-loop edges
  const dirty = JSON.stringify([
    {
      id: 'g1',
      kind: 'graph',
      title: 'Dirty Graph',
      graph: {
        paper: 'invalid',
        nodes: [{ id: 'a', text: 'A', x: 10, y: 20 }],
        edges: [
          { id: 'e1', from: 'a', to: 'a' },
          { id: 'e2', from: 'a', to: 'missing' },
        ],
      },
    },
  ]);
  const cleaned = deserializeNotes(dirty);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].graph?.paper, 'dots');
  assert.equal(cleaned[0].graph?.edges.length, 0);
});
