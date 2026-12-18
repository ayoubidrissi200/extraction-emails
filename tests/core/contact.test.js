import test from 'node:test';
import assert from 'node:assert/strict';
import { extractContacts } from '../../core/contact.js';

test('extrait email, téléphone et URL de candidature du texte et des champs', () => {
  const result = extractContacts(
    { angebotskontakt: { email: 'Jobs@example.de', telefon: '+49 30 12345678', bewerbungUrl: 'https://example.de/apply' } },
    'Kontakt: recruiting@example.org ou 030 76543210. Plus sur https://example.org/jobs.\nDein Ansprechpartner\nHerr Pierre Kober',
  );
  assert.deepEqual(result.email.sort(), ['jobs@example.de', 'recruiting@example.org']);
  assert.ok(result.phone.some((phone) => phone.includes('12345678')));
  assert.equal(result.applicationUrl, 'https://example.de/apply');
  assert.ok(result.website.includes('https://example.org/jobs'));
  assert.equal(result.contactName, 'Pierre Kober');
});

test('ne prend pas les dates ni la référence de l’offre pour un téléphone', () => {
  const result = extractContacts(
    { referenznummer: '16818-100910857-S', eintrittsdatum: '2027-08-01' },
    'Début : 01.08.2027.',
  );
  assert.deepEqual(result.phone, []);
});
