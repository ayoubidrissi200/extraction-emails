import * as cheerio from 'cheerio';
import { htmlContacts, extractJobPosting } from '../../core/html.js';
import { readableText, repairMojibake } from '../../core/text.js';

export function parseOffer(searchItem = {}, detailHtml = '', fallbackRefnr = '') {
  const $ = cheerio.load(detailHtml);
  const job = extractJobPosting($);
  const refnr = fallbackRefnr
    || searchItem.refnr
    || extractRefnr(searchItem.url)
    || extractRefnr(job.url)
    || extractRefnr($('link[rel="canonical"]').attr('href'))
    || job.identifier?.value
    || null;
  const rawUrl = searchItem.url || job.url || $('link[rel="canonical"]').attr('href');
  const url = rawUrl
    ? new URL(rawUrl, 'https://www.ausbildung.de').toString()
    : (refnr ? `https://www.ausbildung.de/stellen/${refnr}/` : null);
  const description = decodeHtml(job.description || $('.U_QOEW_answer').first().html());
  const contacts = htmlContacts([detailHtml, description], true);
  const address = job.jobLocation?.address || {};

  return {
    refnr,
    url,
    date_debut: findFactValue($, 'Frühester Beginn'),
    ville: repairMojibake(address.addressLocality) || findFactValue($, 'Ort') || null,
    entreprise: repairMojibake(job.hiringOrganization?.name)
      || htmlText($('h1').first().next('p').first())
      || null,
    type_contrat: findFactValue($, 'Art'),
    temps_travail: null,
    salaire: extractSalary(description),
    diplome_requis: findFactValue($, 'Schulabschluss'),
    metier: findFactValue($, 'Ausbildungsberuf')
      || repairMojibake(job.occupationalCategory || job.title)
      || htmlText($('h1').first())
      || null,
    date_publication: null,
    date_modification: null,
    description,
    adresse: formatAddress(address),
    contact_nom: contacts.contactName,
    telephone: contacts.phone.length ? contacts.phone.join(' / ') : null,
    email: contacts.email,
  };
}

function findFactValue($, label) {
  let value = null;
  $('._33L2Jq_container').each((_, element) => {
    if (value) return;
    const container = $(element);
    if (container.find('._33L2Jq_title').text().trim() !== label) return;
    value = container.find('._33L2Jq_textContainer > span').last().text().trim() || null;
  });
  return value;
}

function extractSalary(description) {
  if (!description) return null;
  const matches = [...description.matchAll(
    /(\d\.\s*Ausbildungsjahr[^.;]*?\d[\d.,]*\s*(?:Euro|€)[^.;]*)/gi,
  )];
  return matches.length
    ? matches.map((match) => match[1].replace(/\s+/g, ' ').trim()).join(' / ')
    : null;
}

function formatAddress(address) {
  if (!address || typeof address !== 'object') return null;
  const cityLine = [address.postalCode, repairMojibake(address.addressLocality)]
    .filter(Boolean)
    .join(' ')
    .trim();
  return [
    repairMojibake(address.streetAddress),
    cityLine,
    address.addressCountry,
  ].filter(Boolean).join(', ') || null;
}

function extractRefnr(value) {
  return value?.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)?.[1] || null;
}

function decodeHtml(value) {
  if (typeof value !== 'string') return '';
  const decodedOnce = readableText(cheerio.load(value).root());
  return repairMojibake(readableText(cheerio.load(decodedOnce).root()));
}

function htmlText(element) {
  return element?.text?.().replace(/\s+/g, ' ').trim() || '';
}
