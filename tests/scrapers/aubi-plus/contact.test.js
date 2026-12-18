import test from 'node:test';
import assert from 'node:assert/strict';
import { extractContacts } from '../../../scrapers/aubi-plus/contact.js';

test('extrait mailto, tel et nom de contact', () => {
  const result = extractContacts(
    '<div class="col-9"><strong>Frau Anna Beispiel</strong>'
    + '<a href="tel:+493012345678" class="phoneNumber">+49 30 12345678</a></div>'
    + '<a href="mailto:Jobs@example.de?subject=Test">E-Mail</a>',
  );

  assert.deepEqual(result.email, ['jobs@example.de']);
  assert.deepEqual(result.phone, ['+49 30 12345678']);
  assert.equal(result.contactName, 'Anna Beispiel');
});

test('déduplique les emails du texte et ignore les adresses aubi-plus', () => {
  const result = extractContacts(
    '<a href="mailto:jobs@example.de">Jobs</a>',
    'jobs@example.de, kontakt@example.org, info@aubi-plus.de',
  );

  assert.deepEqual(result.email, ['jobs@example.de', 'kontakt@example.org']);
});

test('ne devine pas une adresse masquée', () => {
  const result = extractContacts(
    '<a href="#" data-mail="i###n###f###o###@###e###x###a###m###p###l###e###.###d###e###">'
    + 'E-Mail anzeigen</a>',
  );

  assert.deepEqual(result.email, []);
});

test('privilégie le nom de la fiche et écarte les dates et numéros hors annonce', () => {
  const result = extractContacts(
    '<div id="stellenbeschreibung">Kontaktfähigkeit (01.11.2026) Tel. 030 12345678</div>'
    + '<div class="sidebar"><div class="col-9"><strong>\n   Frau Eva Beispiel\n</strong>'
    + '<span>Leitung</span><a href="tel:+493012345678">+49 30 12345678</a></div></div>'
    + '<footer>Allee 160 23562 Lübeck, Bildnummer: 205564108</footer>',
  );

  assert.equal(result.contactName, 'Eva Beispiel');
  assert.deepEqual(result.phone, ['+49 30 12345678']);
  assert.equal(extractContacts('Kontaktfähigkeit und Kontakt per WhatsApp').contactName, null);
});
