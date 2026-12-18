import { extractContacts } from '../../core/contact.js';

export function parseOffer(searchItem = {}, detail = {}, fallbackRefnr = '') {
  const refnr = detail.referenznummer || searchItem.referenznummer || searchItem.refnr || fallbackRefnr;
  const description = detail.stellenangebotsBeschreibung || searchItem.stellenangebotsBeschreibung || '';
  const location = detail.stellenlokationen?.[0] || searchItem.stellenlokationen?.[0] || {};
  const address = location.adresse || {};
  const contacts = extractContacts(detail, searchItem, description);

  return {
    refnr: refnr || '',
    url: refnr ? `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(refnr)}` : '',
    date_debut: detail.eintrittszeitraum?.von || searchItem.eintrittszeitraum?.von || detail.eintrittsdatum || '',
    ville: address.ort || '',
    entreprise: detail.firma || searchItem.firma || '',
    type_contrat: detail.vertragsdauer || searchItem.vertragsdauer || '',
    temps_travail: parseWorkTime(detail, searchItem, description),
    salaire: detail.verguetungsangabe || searchItem.verguetungsangabe || '',
    diplome_requis: detail.geforderterBildungsabschluss || searchItem.geforderterBildungsabschluss || '',
    metier: detail.stellenangebotsTitel || searchItem.stellenangebotsTitel || '',
    date_publication: detail.datumErsteVeroeffentlichung || detail.veroeffentlichungszeitraum?.von || searchItem.datumErsteVeroeffentlichung || searchItem.veroeffentlichungszeitraum?.von || '',
    date_modification: detail.aenderungsdatum || searchItem.aenderungsdatum || '',
    description,
    adresse: formatAddress(address),
    contact_nom: contacts.contactName,
    telephone: contacts.phone.join(' / '),
    email: contacts.email,
  };
}

function parseWorkTime(detail, searchItem, description) {
  const sources = [detail, searchItem];
  const fullTime = sources.some((source) => isTrue(source.arbeitszeitVollzeit));
  const partTime = sources.some((source) => Object.entries(source)
    .some(([key, value]) => key.startsWith('arbeitszeitTeilzeit') && isTrue(value)));

  if (fullTime && partTime) return 'Vollzeit / Teilzeit';
  if (fullTime) return 'Vollzeit';
  if (partTime) return 'Teilzeit';

  for (const source of sources) {
    if (typeof source.arbeitszeit === 'string' && source.arbeitszeit.trim()) return source.arbeitszeit.trim();
  }
  const match = description.match(/(?:arbeitszeit|arbeitszeitmodell)\s*[:\-]\s*([^\n.]+)/i);
  return match?.[1]?.trim() || '';
}

function formatAddress(address) {
  const street = [address.strasse, address.hausnummer].filter(Boolean).join(' ').trim();
  const cityLine = [address.plz, address.ort].filter(Boolean).join(' ').trim();
  return [street, cityLine, address.land].filter(Boolean).join(', ');
}

function isTrue(value) {
  return value === true || String(value).toLowerCase() === 'true';
}
