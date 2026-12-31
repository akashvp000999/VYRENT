import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFileCategory,
  deserializeLinkItems,
  detectStoreInfo,
  extractFirstUrl,
  extractShareTextAndUrl,
  filterAndSortPeople,
  formatFileSize,
  isPersonIncomplete,
  parseLinkInfo,
  parsePeopleBackupJson,
  searchPeopleVault,
  serializeLinkItems,
} from './linkParser';
import type { MediaFileItem, PersonProfile } from '../types/vault';

test('parseLinkInfo extracts clean Amazon product title and host', () => {
  const info = parseLinkInfo(
    'https://www.amazon.com/Sony-WH-1000XM5-Headphones/dp/B09XS7JWHH',
    'Item'
  );
  assert.ok(info);
  assert.equal(info.host, 'amazon.com');
  assert.equal(info.suggestedName, 'Sony WH 1000XM5 Headphones');
});

test('parseLinkInfo normalizes bare domain without scheme', () => {
  const info = parseLinkInfo('www.example.com', '');
  assert.ok(info);
  assert.equal(info.normalizedUrl, 'https://www.example.com/');
  assert.equal(info.host, 'example.com');
  assert.equal(info.suggestedName, 'Example');
});

test('parseLinkInfo uses fallback suffix when URL has no slug', () => {
  const info = parseLinkInfo('https://bestbuy.com/', 'Item');
  assert.ok(info);
  assert.equal(info.suggestedName, 'Best Buy Item');
});

test('parseLinkInfo rejects invalid inputs', () => {
  assert.equal(parseLinkInfo(''), null);
  assert.equal(parseLinkInfo('just text without domain'), null);
});

test('extractFirstUrl finds first URL inside shared browser text', () => {
  assert.equal(
    extractFirstUrl('Check this out https://github.com/akashvp000999/data_vault thanks'),
    'https://github.com/akashvp000999/data_vault'
  );
  assert.equal(
    extractFirstUrl('Look here: https://amzn.in/d/abc123).'),
    'https://amzn.in/d/abc123'
  );
  assert.equal(extractFirstUrl('no url here'), null);
});

test('detectStoreInfo identifies major shopping apps and short links', () => {
  assert.equal(detectStoreInfo('https://www.amazon.in/dp/B09XS7JWHH')?.name, 'Amazon');
  assert.equal(detectStoreInfo('https://amzn.in/d/xyz')?.isShortLink, true);
  assert.equal(detectStoreInfo('https://dl.flipkart.com/s/test123')?.name, 'Flipkart');
  assert.equal(detectStoreInfo('https://dl.flipkart.com/s/test123')?.isShortLink, true);
  assert.equal(detectStoreInfo('https://www.meesho.com/s/p/abc')?.name, 'Meesho');
  assert.equal(detectStoreInfo('https://myntr.it/12345')?.name, 'Myntra');
  assert.equal(detectStoreInfo('https://www.ajio.com/product/p/1')?.name, 'Ajio');
  assert.equal(detectStoreInfo('Flipkart')?.name, 'Flipkart');
  assert.equal(detectStoreInfo('Amazon')?.shortLabel, 'AMZ');
  assert.equal(detectStoreInfo('https://example.org/blog'), null);
});

test('extractShareTextAndUrl splits messy Flipkart, Amazon, and Meesho share messages', () => {
  const fk = extractShareTextAndUrl(
    'Take a look at this Puma Running Shoes on Flipkart https://dl.flipkart.com/s/test123'
  );
  assert.equal(fk.url, 'https://dl.flipkart.com/s/test123');
  assert.equal(fk.titleHint, 'Puma Running Shoes');

  const amz = extractShareTextAndUrl(
    'Check out this Sony WH-1000XM5 Headphones on Amazon.in! https://amzn.in/d/xyz99'
  );
  assert.equal(amz.url, 'https://amzn.in/d/xyz99');
  assert.equal(amz.titleHint, 'Sony WH-1000XM5 Headphones');

  const msh = extractShareTextAndUrl(
    'Cotton Kurti Set https://www.meesho.com/s/p/abc123'
  );
  assert.equal(msh.url, 'https://www.meesho.com/s/p/abc123');
  assert.equal(msh.titleHint, 'Cotton Kurti Set');

  const bareFk = extractShareTextAndUrl(
    'Take a look at this Puma Running Shoes on Flipkart dl.flipkart.com/s/test123'
  );
  assert.equal(bareFk.url, 'https://dl.flipkart.com/s/test123');
  assert.equal(bareFk.titleHint, 'Puma Running Shoes');

  const bareAmz = extractShareTextAndUrl(
    'Sony Earbuds amzn.in/d/abc987'
  );
  assert.equal(bareAmz.url, 'https://amzn.in/d/abc987');
  assert.equal(bareAmz.titleHint, 'Sony Earbuds');
  assert.equal(detectStoreInfo('https://www.boat-lifestyle.com/products/airdopes')?.name, 'boAt');
});

test('parseLinkInfo uses title hint and detects storeName for short shopping links', () => {
  const fkInfo = parseLinkInfo(
    'Take a look at this Puma Running Shoes on Flipkart https://dl.flipkart.com/s/test123',
    'Product'
  );
  assert.ok(fkInfo);
  assert.equal(fkInfo.normalizedUrl, 'https://dl.flipkart.com/s/test123');
  assert.equal(fkInfo.storeName, 'Flipkart');
  assert.equal(fkInfo.suggestedName, 'Puma Running Shoes');
});

test('serializeLinkItems preserves Flutter storeHost key compatibility', () => {
  const raw = serializeLinkItems([
    {
      id: '1',
      name: 'Keyboard',
      category: 'Tech',
      createdAt: '2026-01-01T00:00:00.000Z',
      url: 'https://keychron.com',
      host: 'keychron.com',
    },
  ]);
  assert.ok(raw.includes('"storeHost":"keychron.com"'));
  const roundtrip = deserializeLinkItems(raw);
  assert.equal(roundtrip[0].host, 'keychron.com');
});

test('formatFileSize and classifyFileCategory work accurately', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(1024 * 1024 * 2.5), '2.5 MB');
  assert.equal(classifyFileCategory('photo.jpg', 'image/jpeg'), 'photo');
  assert.equal(classifyFileCategory('notes.pdf', 'application/pdf'), 'document');
  assert.equal(classifyFileCategory('clip.mp3', 'audio/mpeg'), 'audio');
  assert.equal(classifyFileCategory('archive.zip', ''), 'other');
});

const samplePeople: PersonProfile[] = [
  {
    id: 'p1',
    name: 'Zara Patel',
    role: 'Designer',
    location: 'Mumbai',
    isFavourite: true,
    updatedAt: '2026-01-02T00:00:00.000Z',
    upcomingDate: '12 May',
    customFields: [{ label: 'Instagram', value: '@zara' }],
    entries: [
      {
        id: 'e1',
        title: 'Portfolio',
        content: 'https://zara.design',
        type: 'link',
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    isDeleted: false,
  },
  {
    id: 'p2',
    name: 'Arjun',
    role: '',
    location: 'Delhi',
    isFavourite: false,
    updatedAt: '2026-01-03T00:00:00.000Z',
    customFields: [],
    entries: [],
    isDeleted: false,
  },
  {
    id: 'p3',
    name: 'Deleted Person',
    role: 'Old',
    location: 'Nowhere',
    isFavourite: true,
    updatedAt: '2026-01-04T00:00:00.000Z',
    customFields: [],
    entries: [],
    isDeleted: true,
  },
];

const sampleFiles: MediaFileItem[] = [
  {
    id: 'f1',
    name: 'passport.pdf',
    sizeBytes: 150000,
    category: 'document',
    uploadedAt: '2026-01-02T00:00:00.000Z',
    personId: 'p1',
    isDeleted: false,
  },
];

test('filterAndSortPeople excludes deleted and filters/sorts properly', () => {
  assert.equal(isPersonIncomplete(samplePeople[0]), false);
  assert.equal(isPersonIncomplete(samplePeople[1]), true);

  const allRecent = filterAndSortPeople(samplePeople, 0, false);
  assert.deepEqual(
    allRecent.map((p) => p.name),
    ['Arjun', 'Zara Patel']
  );

  const allAZ = filterAndSortPeople(samplePeople, 0, true);
  assert.deepEqual(
    allAZ.map((p) => p.name),
    ['Arjun', 'Zara Patel']
  );

  const favs = filterAndSortPeople(samplePeople, 1, false);
  assert.deepEqual(
    favs.map((p) => p.name),
    ['Zara Patel']
  );

  const incomplete = filterAndSortPeople(samplePeople, 2, false);
  assert.deepEqual(
    incomplete.map((p) => p.name),
    ['Arjun']
  );
});

test('searchPeopleVault finds people, links, custom fields, and files', () => {
  const byQuery = searchPeopleVault(samplePeople, sampleFiles, 'zara', 0, null);
  assert.ok(byQuery.some((r) => r.kind === 'person' && r.title === 'Zara Patel'));
  assert.ok(byQuery.some((r) => r.kind === 'link' && r.title === 'Portfolio'));
  assert.ok(byQuery.some((r) => r.kind === 'field' && r.title === 'Instagram: @zara'));

  const onlyFiles = searchPeopleVault(samplePeople, sampleFiles, 'pass', 3, null);
  assert.equal(onlyFiles.length, 1);
  assert.equal(onlyFiles[0].title, 'passport.pdf');

  const fieldFiltered = searchPeopleVault(
    samplePeople,
    sampleFiles,
    '',
    0,
    'Instagram'
  );
  assert.ok(fieldFiltered.some((r) => r.kind === 'field'));
  assert.ok(!fieldFiltered.some((r) => r.title === 'Arjun'));
});

test('parsePeopleBackupJson roundtrips valid backup and rejects garbage', () => {
  const json = JSON.stringify({ people: [samplePeople[0]], files: sampleFiles });
  const parsed = parsePeopleBackupJson(json);
  assert.ok(parsed);
  assert.equal(parsed.people.length, 1);
  assert.equal(parsed.files.length, 1);
  assert.equal(parsePeopleBackupJson('not json'), null);
  assert.equal(parsePeopleBackupJson('{"foo":"bar"}'), null);
});

test('parsePeopleBackupJson drops status and preserves instagram, whatsapp, and file payloads', () => {
  const raw = JSON.stringify({
    people: [
      {
        ...samplePeople[0],
        phone: '+91 98765 43210',
        instagram: '@zara.design',
        whatsapp: '+91 98765 43210',
        email: 'zara@example.com',
        dateOfBirth: '1995-05-12',
        school: 'National Public School',
        college: 'RV College of Engineering',
        relationWithMe: 'Best Friend',
        status: 'Active',
        notes: 'Prefers morning calls',
        categoryId: 'cat-friends',
        avatarBase64: 'data:image/png;base64,iVBORw0KGgo=',
        isSelf: true,
      },
    ],
    files: [
      {
        id: 'f-pdf',
        name: 'brochure.pdf',
        sizeBytes: 2048,
        mimeType: 'application/pdf',
        category: 'document',
        uploadedAt: '2026-01-02T00:00:00.000Z',
        personId: 'p1',
        dataBase64: 'data:application/pdf;base64,JVBERi0xLjQ=',
        isDeleted: false,
      },
    ],
  });
  const parsed = parsePeopleBackupJson(raw);
  assert.ok(parsed);
  assert.equal('status' in parsed.people[0], false);
  assert.equal(parsed.people[0].phone, '+91 98765 43210');
  assert.equal(parsed.people[0].instagram, '@zara.design');
  assert.equal(parsed.people[0].whatsapp, '+91 98765 43210');
  assert.equal(parsed.people[0].email, 'zara@example.com');
  assert.equal(parsed.people[0].dateOfBirth, '1995-05-12');
  assert.equal(parsed.people[0].school, 'National Public School');
  assert.equal(parsed.people[0].college, 'RV College of Engineering');
  assert.equal(parsed.people[0].relationWithMe, 'Best Friend');
  assert.equal(parsed.people[0].notes, 'Prefers morning calls');
  assert.equal(parsed.people[0].categoryId, 'cat-friends');
  assert.equal(parsed.people[0].avatarBase64, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(parsed.people[0].isSelf, true);
  assert.equal(parsed.files[0].mimeType, 'application/pdf');
  assert.equal(
    parsed.files[0].dataBase64,
    'data:application/pdf;base64,JVBERi0xLjQ='
  );
});

