import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFullVaultBackupJson, summarizeImportedBackup } from './vaultSearch.ts';

describe('Full vault backup round-trip integrity', () => {
  it('preserves every section, attachment, DP, chart, graph, and multi-page memo', () => {
    const sampleImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const samplePdf = 'data:application/pdf;base64,JVBERi0xLjQK';
    const payload = JSON.stringify({
      version: '2.3.0',
      exportedAt: '2026-12-31T00:00:00.000Z',
      profile: { name: 'Akash', imageDataUrl: sampleImg },
      people: [
        {
          id: 'self-you',
          name: 'YOU',
          role: 'Owner',
          location: 'India',
          phone: '+91 9876543210',
          instagram: '@akash',
          whatsapp: '+91 9876543210',
          email: 'akash@example.com',
          dateOfBirth: '2000-01-01',
          school: 'ABC School',
          college: 'XYZ College',
          relationWithMe: 'Me',
          notes: 'My own profile',
          categoryId: 'cat-1',
          isFavourite: true,
          updatedAt: '2026-12-31T00:00:00.000Z',
          upcomingDate: '2027-01-01',
          avatarBase64: sampleImg,
          customFields: [{ label: 'Blood', value: 'O+' }],
          entries: [
            {
              id: 'e-1',
              title: 'GitHub',
              content: 'https://github.com/akashvp000999',
              type: 'link',
              createdAt: '2026-12-31T00:00:00.000Z',
            },
          ],
          isDeleted: false,
          isSelf: true,
        },
        {
          id: 'p-deleted',
          name: 'Archived Contact',
          role: 'Alumni',
          location: 'Pune',
          isFavourite: false,
          updatedAt: '2026-12-30T00:00:00.000Z',
          upcomingDate: null,
          avatarBase64: sampleImg,
          customFields: [],
          entries: [],
          isDeleted: true,
        },
      ],
      files: [
        {
          id: 'f-1',
          name: 'Resume.pdf',
          sizeBytes: 1234,
          mimeType: 'application/pdf',
          category: 'document',
          uploadedAt: '2026-12-31T00:00:00.000Z',
          personId: 'self-you',
          previewBase64: null,
          dataBase64: samplePdf,
          isDeleted: false,
        },
      ],
      relations: [
        { id: 'r-1', sourceId: 'self-you', targetId: 'p-deleted', label: 'Friend' },
      ],
      categories: [
        { id: 'cat-1', name: 'Core', description: 'Close group' },
      ],
      fieldDefs: [
        { id: 'fd-1', name: 'Blood', type: 'Text' },
      ],
      wantToBuy: [
        {
          id: 'w-1',
          name: 'Shoes',
          category: 'Fashion',
          createdAt: '2026-12-31T00:00:00.000Z',
          url: 'https://amazon.in/dp/B0TEST1234',
          storeHost: 'amazon.in',
          storeName: 'Amazon',
          price: '₹2,499',
          note: 'Size 9',
          purchased: false,
          pinned: false,
          imageUrl: 'https://example.com/shoe.jpg',
          imageDataUrl: sampleImg,
        },
      ],
      websites: [
        {
          id: 's-1',
          name: 'GitHub',
          category: 'Dev',
          createdAt: '2026-12-31T00:00:00.000Z',
          url: 'https://github.com',
          storeHost: 'github.com',
          pinned: true,
          imageDataUrl: sampleImg,
        },
      ],
      notes: [
        {
          id: 'n-text',
          kind: 'text',
          title: 'Daily',
          content: 'Milk & eggs',
          category: 'Home',
          pinned: true,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
        },
        {
          id: 'n-chart',
          kind: 'chart',
          title: 'Expenses',
          content: '',
          category: 'Finance',
          pinned: false,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
          chart: {
            type: 'donut',
            unit: '₹',
            showValues: true,
            points: [{ id: 'pt-1', label: 'Food', value: 500, color: '#38BDF8' }],
          },
        },
        {
          id: 'n-graph',
          kind: 'graph',
          title: 'Mind Map',
          content: '',
          category: 'Plans',
          pinned: false,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
          graph: {
            templateId: 'mind-map',
            paper: 'dots',
            nodes: [{ id: 'nd-1', text: 'Center', x: 300, y: 180, color: '#1E3A5F', shape: 'pill' }],
            edges: [],
          },
        },
        {
          id: 'n-memo',
          kind: 'drawing',
          title: 'Quick Memo',
          content: '',
          category: '',
          pinned: false,
          createdAt: '2026-12-31T00:00:00.000Z',
          updatedAt: '2026-12-31T00:00:00.000Z',
          drawingDataUrl: sampleImg,
          drawingPages: [sampleImg, sampleImg],
          drawingPaper: 'black',
          aodPinned: true,
        },
      ],
      rated: true,
      starred: true,
    });

    const parsed = parseFullVaultBackupJson(payload);
    assert.ok(parsed);
    assert.equal(parsed.profile?.imageDataUrl, sampleImg);
    assert.equal(parsed.people?.length, 2);
    assert.equal(parsed.people?.[0].isSelf, true);
    assert.equal(parsed.people?.[0].avatarBase64, sampleImg);
    assert.equal(parsed.people?.[1].isDeleted, true);
    assert.equal(parsed.files?.[0].dataBase64, samplePdf);
    assert.equal(parsed.relations?.length, 1);
    assert.equal(parsed.categories?.length, 1);
    assert.equal(parsed.fieldDefs?.length, 1);
    assert.equal(parsed.wantToBuy?.[0].imageDataUrl, sampleImg);
    assert.equal(parsed.wantToBuy?.[0].price, '₹2,499');
    assert.equal(parsed.websites?.[0].pinned, true);
    assert.equal(parsed.websites?.[0].imageDataUrl, sampleImg);
    assert.equal(parsed.notes?.length, 4);
    assert.equal(parsed.notes?.[1].chart?.type, 'donut');
    assert.equal(parsed.notes?.[2].graph?.nodes.length, 1);
    assert.equal(parsed.notes?.[3].drawingPages?.length, 2);
    assert.equal(parsed.notes?.[3].aodPinned, true);
    assert.equal(parsed.rated, true);
    assert.equal(parsed.starred, true);
    assert.ok(summarizeImportedBackup(parsed).includes('2 people'));
    assert.ok(summarizeImportedBackup(parsed).includes('4 notes'));
  });
});
