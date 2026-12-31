import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldTriggerHaptic } from './haptics';
import {
  parseFullVaultBackupJson,
  searchAllVault,
  summarizeImportedBackup,
} from './vaultSearch';

test('searchAllVault matches across people, want to buy, and websites', () => {
  const people = [
    {
      id: 'p1',
      name: 'Maya Lin',
      role: 'Designer',
      location: 'Tokyo',
      isFavourite: false,
      updatedAt: '2026-12-01T00:00:00.000Z',
      customFields: [{ label: 'Coffee', value: 'Matcha' }],
      entries: [
        {
          id: 'e1',
          title: 'Tokyo café',
          content: 'Great pour over',
          type: 'note' as const,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      isDeleted: false,
    },
  ];
  const wantToBuy = [
    {
      id: 'w1',
      name: 'Sony Headphones',
      category: 'Tech',
      createdAt: '2026-12-01T00:00:00.000Z',
      url: 'https://sony.example/headphones',
      host: 'sony.example',
    },
  ];
  const websites = [
    {
      id: 's1',
      name: 'MDN Docs',
      category: 'Dev',
      createdAt: '2026-12-01T00:00:00.000Z',
      url: 'https://developer.mozilla.org',
      host: 'developer.mozilla.org',
    },
    {
      id: 's2',
      name: 'Tokyo Guide',
      category: 'Travel',
      createdAt: '2026-12-01T00:00:00.000Z',
      url: 'https://tokyo.example',
      host: 'tokyo.example',
    },
  ];

  assert.deepEqual(searchAllVault('   ', people, [], wantToBuy, websites), []);

  const tokyoMatches = searchAllVault('tokyo', people, [], wantToBuy, websites);
  assert.equal(tokyoMatches.length, 3);
  assert.equal(tokyoMatches[0].section, 'people');
  assert.equal(tokyoMatches[2].section, 'website');

  const sonyMatches = searchAllVault('headphones', people, [], wantToBuy, websites);
  assert.equal(sonyMatches.length, 1);
  assert.equal(sonyMatches[0].section, 'want-to-buy');
});

test('parseFullVaultBackupJson parses full backups with storeHost and rejects invalid data', () => {
  const fullJson = JSON.stringify({
    version: '1.0.0',
    profile: { name: 'Akash', imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ' },
    people: [
      {
        id: 'p1',
        name: 'Sam',
        role: 'Friend',
        location: 'Delhi',
        isFavourite: true,
        updatedAt: '2026-12-01T00:00:00.000Z',
        avatarBase64: 'data:image/png;base64,iVBORw0KGgo=',
        customFields: [],
        entries: [],
        isDeleted: false,
      },
    ],
    files: [
      {
        id: 'f1',
        name: 'guide.pdf',
        sizeBytes: 4096,
        mimeType: 'application/pdf',
        category: 'document',
        uploadedAt: '2026-12-01T00:00:00.000Z',
        personId: 'p1',
        dataBase64: 'data:application/pdf;base64,JVBERi0xLjQ=',
        isDeleted: false,
      },
    ],
    relations: [
      { id: 'r1', sourceId: 'p1', targetId: 'p2', label: 'Friend' },
    ],
    categories: [
      { id: 'cat-custom', name: 'Design Crew', description: 'Custom group' },
    ],
    fieldDefs: [
      { id: 'fd-1', name: 'Birthday Cake', type: 'Text' },
    ],
    rated: true,
    starred: true,
    wantToBuy: [
      {
        id: 'w1',
        name: 'Keyboard',
        category: 'Tech',
        createdAt: '2026-12-01T00:00:00.000Z',
        url: 'https://store.example/kb',
        storeHost: 'store.example',
      },
    ],
    websites: [],
  });

  const parsed = parseFullVaultBackupJson(fullJson);
  assert.ok(parsed);
  assert.equal(parsed.profile?.name, 'Akash');
  assert.equal(parsed.profile?.imageDataUrl, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(parsed.people?.length, 1);
  assert.equal(parsed.people?.[0].avatarBase64, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(parsed.files?.[0].dataBase64, 'data:application/pdf;base64,JVBERi0xLjQ=');
  assert.equal(parsed.relations?.length, 1);
  assert.equal(parsed.categories?.[0].name, 'Design Crew');
  assert.equal(parsed.fieldDefs?.[0].name, 'Birthday Cake');
  assert.equal(parsed.rated, true);
  assert.equal(parsed.starred, true);
  assert.equal(parsed.wantToBuy?.[0].host, 'store.example');
  assert.equal(
    summarizeImportedBackup(parsed),
    'Imported 1 people, 1 files, 1 relations, 1 categories, 1 shopping items, 0 websites'
  );

  assert.equal(parseFullVaultBackupJson('not json'), null);
  assert.equal(parseFullVaultBackupJson('[]'), null);
  assert.equal(parseFullVaultBackupJson('{"unrelated": true}'), null);
});

test('shouldTriggerHaptic respects debounce gap and force flag', () => {
  assert.equal(shouldTriggerHaptic(100, 90, 28, false), false);
  assert.equal(shouldTriggerHaptic(130, 90, 28, false), true);
  assert.equal(shouldTriggerHaptic(100, 95, 28, true), true);
});
