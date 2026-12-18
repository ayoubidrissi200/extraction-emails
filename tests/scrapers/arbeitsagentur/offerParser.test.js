import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOffer } from '../../../scrapers/arbeitsagentur/offerParser.js';

test('produit exactement la structure demandée à partir des champs API', () => {
  const offer = parseOffer({}, {
    referenznummer: '10001-1003933502-S',
    stellenangebotsTitel: 'Ausbildung zur Pflegefachfrau (m/w/d)',
    firma: 'Pflegeheim Beispiel GmbH',
    vertragsdauer: 'KEINE_ANGABE',
    verguetungsangabe: 'KEINE_ANGABEN',
    geforderterBildungsabschluss: 'HAUPTSCHULABSCHLUSS',
    arbeitszeitVollzeit: true,
    arbeitszeitTeilzeitFlexibel: false,
    eintrittszeitraum: { von: '2027-10-01' },
    datumErsteVeroeffentlichung: '2026-10-29',
    aenderungsdatum: '2026-10-29T13:02:19.965',
    stellenangebotsBeschreibung: 'Wir bieten eine Ausbildung.\n\nDein Ansprechpartner\nHerr Pierre Kober\nTel: 0511/27046-4554\nMail: bewerbungen@example.de',
    stellenlokationen: [{ adresse: {
      strasse: 'Wolfstraße',
      hausnummer: '36',
      plz: '30519',
      ort: 'Hannover',
      land: 'DEUTSCHLAND',
    } }],
  });

  assert.deepEqual(Object.keys(offer), [
    'refnr', 'url', 'date_debut', 'ville', 'entreprise', 'type_contrat', 'temps_travail',
    'salaire', 'diplome_requis', 'metier', 'date_publication', 'date_modification',
    'description', 'adresse', 'contact_nom', 'telephone', 'email',
  ]);
  assert.equal(offer.refnr, '10001-1003933502-S');
  assert.equal(offer.url, 'https://www.arbeitsagentur.de/jobsuche/jobdetail/10001-1003933502-S');
  assert.equal(offer.date_debut, '2027-10-01');
  assert.equal(offer.ville, 'Hannover');
  assert.equal(offer.entreprise, 'Pflegeheim Beispiel GmbH');
  assert.equal(offer.type_contrat, 'KEINE_ANGABE');
  assert.equal(offer.temps_travail, 'Vollzeit');
  assert.equal(offer.salaire, 'KEINE_ANGABEN');
  assert.equal(offer.diplome_requis, 'HAUPTSCHULABSCHLUSS');
  assert.equal(offer.metier, 'Ausbildung zur Pflegefachfrau (m/w/d)');
  assert.equal(offer.date_publication, '2026-10-29');
  assert.equal(offer.date_modification, '2026-10-29T13:02:19.965');
  assert.equal(offer.adresse, 'Wolfstraße 36, 30519 Hannover, DEUTSCHLAND');
  assert.equal(offer.contact_nom, 'Pierre Kober');
  assert.equal(offer.telephone, '0511/27046-4554');
  assert.deepEqual(offer.email, ['bewerbungen@example.de']);
});
