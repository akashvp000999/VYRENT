import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstagramAppHref,
  buildInstagramHref,
  buildTelHref,
  buildWhatsAppHref,
  extractInstagramUsername,
  getConnectionsForPerson,
  getInitials,
} from './peopleExtras';
import { inferMimeType } from './fileStore';

test('getInitials computes clean 1- or 2-letter initials', () => {
  assert.equal(getInitials('Aarav Mehta'), 'AM');
  assert.equal(getInitials('Diya'), 'DI');
  assert.equal(getInitials('  '), '?');
});

test('getConnectionsForPerson returns bidirectional active links only', () => {
  const relations = [
    { id: 'r1', sourceId: 'p1', targetId: 'p2', label: 'Friend' },
    { id: 'r2', sourceId: 'p3', targetId: 'p1', label: 'Father' },
    { id: 'r3', sourceId: 'p1', targetId: 'deleted', label: 'Colleague' },
  ];
  const active = new Set(['p1', 'p2', 'p3']);
  const conns = getConnectionsForPerson('p1', relations, active);
  assert.equal(conns.length, 2);
  assert.deepEqual(conns, [
    { relationId: 'r1', otherId: 'p2', label: 'Friend' },
    { relationId: 'r2', otherId: 'p3', label: 'Father' },
  ]);
});

test('buildTelHref cleans phone strings and rejects invalid numbers', () => {
  assert.equal(buildTelHref('+91 98765-43210'), 'tel:+919876543210');
  assert.equal(buildTelHref(''), null);
  assert.equal(buildTelHref('12'), null);
});

test('buildInstagramHref supports handles, URLs, custom fields, and blocks unsafe schemes', () => {
  assert.equal(
    buildInstagramHref('@aarav.mehta'),
    'https://instagram.com/aarav.mehta'
  );
  assert.equal(
    buildInstagramHref('instagram.com/diya'),
    'https://instagram.com/diya'
  );
  assert.equal(
    buildInstagramHref('https://www.instagram.com/rohan/'),
    'https://www.instagram.com/rohan/'
  );
  assert.equal(
    buildInstagramHref(undefined, [{ label: 'Instagram', value: '@maya_lin' }]),
    'https://instagram.com/maya_lin'
  );
  assert.equal(buildInstagramHref('javascript:alert(1)'), null);
  assert.equal(buildInstagramHref(''), null);
});

test('buildWhatsAppHref prefers whatsapp number, falls back to phone, and strips punctuation', () => {
  assert.equal(
    buildWhatsAppHref('+91 98765 43210', '+1 222 333 4444'),
    'https://wa.me/919876543210'
  );
  assert.equal(
    buildWhatsAppHref('', '+1 (415) 555-0199'),
    'https://wa.me/14155550199'
  );
  assert.equal(buildWhatsAppHref('12345'), null);
  assert.equal(buildWhatsAppHref(), null);
});

test('extractInstagramUsername and buildInstagramAppHref build native Android/iOS deep links', () => {
  assert.equal(extractInstagramUsername('@aarav.design'), 'aarav.design');
  assert.equal(
    extractInstagramUsername('https://www.instagram.com/diya_codes/'),
    'diya_codes'
  );
  assert.equal(extractInstagramUsername('javascript:alert(1)'), null);

  const android = buildInstagramAppHref('android', '@aarav.design');
  assert.ok(android.appUrl?.startsWith('intent://instagram.com/_u/aarav.design#Intent;package=com.instagram.android;'));
  assert.equal(android.webUrl, 'https://instagram.com/aarav.design');

  const ios = buildInstagramAppHref('ios', '@aarav.design');
  assert.equal(ios.appUrl, 'instagram://user?username=aarav.design');
  assert.equal(ios.webUrl, 'https://instagram.com/aarav.design');

  const desktop = buildInstagramAppHref('desktop', '@aarav.design');
  assert.equal(desktop.appUrl, null);
  assert.equal(desktop.webUrl, 'https://instagram.com/aarav.design');
});

test('inferMimeType resolves PDF, audio, image, and document MIME types accurately', () => {
  assert.equal(inferMimeType('notes.pdf'), 'application/pdf');
  assert.equal(inferMimeType('song.mp3'), 'audio/mpeg');
  assert.equal(inferMimeType('voice.m4a'), 'audio/mp4');
  assert.equal(inferMimeType('pic.webp'), 'image/webp');
  assert.equal(inferMimeType('file.bin', 'application/pdf'), 'application/pdf');
});

