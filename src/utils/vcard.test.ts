import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPeopleFromVCards,
  exportPeopleToVCards,
  parseVCards,
  unfoldVCardLines,
} from './vcard.ts';
import type { PersonProfile } from '../types/vault.ts';

describe('vCard import & export', () => {
  it('unfolds RFC folded lines properly', () => {
    const raw = 'BEGIN:VCARD\r\nNOTE:First line\r\n  continued here\r\nEND:VCARD\r\n';
    const lines = unfoldVCardLines(raw);
    assert.deepEqual(lines, [
      'BEGIN:VCARD',
      'NOTE:First line continued here',
      'END:VCARD',
      '',
    ]);
  });

  it('parses full vCard 3.0 contact fields including photo & social profile', () => {
    const tinyPng =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Aarav Sharma',
      'N:Sharma;Aarav;;;',
      'TEL;TYPE=CELL:+91 98765 43210',
      'TEL;TYPE=WORK:+91 91234 56789',
      'EMAIL;TYPE=INTERNET:aarav@example.com',
      'BDAY:19990514',
      'ADR;TYPE=HOME:;;12 MG Road;Bengaluru;KA;560001;India',
      'ORG:NIT Surathkal College',
      'TITLE:Software Engineer',
      'X-SOCIALPROFILE;TYPE=instagram:https://instagram.com/aarav.sh',
      'URL:https://aarav.dev',
      'NOTE:Met at hackathon\\nLoves cycling',
      `PHOTO;ENCODING=b;TYPE=PNG:${tinyPng}`,
      'END:VCARD',
    ].join('\r\n');

    const parsed = parseVCards(vcf);
    assert.equal(parsed.length, 1);
    const c = parsed[0];
    assert.equal(c.name, 'Aarav Sharma');
    assert.equal(c.phone, '+91 98765 43210');
    assert.equal(c.whatsapp, '+91 98765 43210');
    assert.equal(c.email, 'aarav@example.com');
    assert.equal(c.dateOfBirth, '1999-05-14');
    assert.ok(c.location?.includes('Bengaluru'));
    assert.equal(c.college, 'NIT Surathkal College');
    assert.equal(c.instagram, '@aarav.sh');
    assert.equal(c.notes, 'Met at hackathon\nLoves cycling');
    assert.ok(c.avatarBase64?.startsWith('data:image/png;base64,'));
    assert.equal(c.extraFields.some((f) => f.label === 'Phone 2'), true);
    assert.equal(c.extraLinks[0]?.url, 'https://aarav.dev');
  });

  it('round-trips people through exportPeopleToVCards and parseVCards', () => {
    const sample: PersonProfile = {
      id: 'p-1',
      name: 'Maya Patel',
      role: 'Designer',
      location: 'Mumbai',
      phone: '+91 90000 11111',
      whatsapp: '+91 90000 11111',
      email: 'maya@example.com',
      dateOfBirth: '2000-08-21',
      school: 'St. Xaviers School',
      college: 'NID College',
      instagram: '@mayapatel',
      notes: 'Friend from studio',
      categoryId: null,
      isFavourite: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
      upcomingDate: '2026-08-21',
      avatarBase64:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      customFields: [{ label: 'Coffee', value: 'Cold brew' }],
      entries: [
        {
          id: 'e-1',
          title: 'Portfolio',
          content: 'https://maya.design',
          type: 'link',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      isDeleted: false,
    };

    const exported = exportPeopleToVCards([sample]);
    assert.ok(exported.includes('BEGIN:VCARD'));
    assert.ok(exported.includes('FN:Maya Patel'));
    assert.ok(exported.includes('PHOTO;ENCODING=b;TYPE=PNG:'));

    const reimported = parseVCards(exported);
    assert.equal(reimported.length, 1);
    assert.equal(reimported[0].name, 'Maya Patel');
    assert.equal(reimported[0].phone, '+91 90000 11111');
    assert.equal(reimported[0].email, 'maya@example.com');
    assert.equal(reimported[0].dateOfBirth, '2000-08-21');
    assert.equal(reimported[0].instagram, '@mayapatel');
    assert.ok(reimported[0].avatarBase64?.startsWith('data:image/png;base64,'));
    assert.ok(reimported[0].notes?.includes('Coffee: Cold brew'));
  });

  it('merges imported contacts with existing people matching phone without losing data', () => {
    const existing: PersonProfile[] = [
      {
        id: 'self-you',
        name: 'YOU',
        role: '',
        location: '',
        isFavourite: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
        upcomingDate: null,
        avatarBase64: null,
        customFields: [],
        entries: [],
        isDeleted: false,
        isSelf: true,
      },
      {
        id: 'p-existing',
        name: 'Rohan',
        role: 'Engineer',
        location: '',
        phone: '+91 9876543210',
        isFavourite: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
        upcomingDate: null,
        avatarBase64: null,
        customFields: [],
        entries: [],
        isDeleted: false,
      },
    ];

    const cards = parseVCards(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Rohan Verma',
        'TEL:+919876543210',
        'EMAIL:rohan@test.com',
        'ADR:;;Delhi;;;;',
        'END:VCARD',
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Priya Nair',
        'TEL:+919111222333',
        'END:VCARD',
      ].join('\n')
    );

    const { nextPeople, added, updated } = buildPeopleFromVCards(cards, existing);
    assert.equal(updated, 1);
    assert.equal(added, 1);
    assert.equal(nextPeople.length, 3);
    const rohan = nextPeople.find((p) => p.id === 'p-existing');
    assert.equal(rohan?.email, 'rohan@test.com');
    assert.equal(rohan?.location, 'Delhi');
    assert.equal(rohan?.role, 'Engineer');
    const priya = nextPeople.find((p) => p.name === 'Priya Nair');
    assert.equal(priya?.whatsapp, '+919111222333');
  });
});
