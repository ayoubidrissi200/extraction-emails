import * as cheerio from 'cheerio';
import { htmlContacts, extractJobPosting } from '../../core/html.js';

export function parseOffer(searchItem = {}, detailHtml = '', fallbackRefnr = '') {
  const $ = cheerio.load(detailHtml);
  const job = extractJobPosting($);
  const refnr = fallbackRefnr || searchItem.refnr || extractRefnr(searchItem.url) || extractRefnr($('link[rel="canonical"]').attr('href'));
  const rawUrl = searchItem.url || $('link[rel="canonical"]').attr('href');
  const url = rawUrl
    ? new URL(rawUrl, 'https://www.azubi.de').toString()
    : (refnr ? `https://www.azubi.de/ausbildungsplatz/${refnr}` : null);
  const description = decodeHtml(job.description || htmlText($('#internal-job-offer .prose')));
  const contacts = htmlContacts([detailHtml, description]);
  const location = firstJobLocation(job);
  const address = location.address || {};
  const company = job.hiringOrganization || {};

  return {
    refnr: refnr || null,
    url,
    date_debut: parseStartDate($),
    ville: address.addressLocality || parseLocation(findLabelValue($, 'Standort')) || null,
    entreprise: company.name || htmlText($('h1').closest('div.bg-white').find('a.t-link-underline').first()) || null,
    type_contrat: null,
    temps_travail: normalizeEmploymentType(job.employmentType),
    salaire: null,
    diplome_requis: findDiploma($),
    metier: job.title || htmlText($('h1').first()) || null,
    date_publication: job.datePosted || null,
    date_modification: job.dateModified || null,
    description,
    adresse: formatAddress(address),
    contact_nom: contacts.contactName,
    telephone: contacts.phone.length ? contacts.phone.join(' / ') : null,
    email: contacts.email,
  };
}

function firstJobLocation(job) {
  if (Array.isArray(job.jobLocation)) return job.jobLocation[0] || {};
  return job.jobLocation || {};
}

function parseStartDate($) {
  const value = findLabelValue($, 'Beginn');
  if (!value) return null;
  const fullDate = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (fullDate) {
    return `${fullDate[3]}-${fullDate[2].padStart(2, '0')}-${fullDate[1].padStart(2, '0')}`;
  }
  const monthDate = value.match(/^([A-Za-zÄÖÜäöüß]+)\s+(\d{4})$/);
  if (!monthDate) return value;
  const months = {
    jan: '01', feb: '02', mär: '03', mae: '03', mar: '03', apr: '04',
    mai: '05', may: '05', jun: '06', jul: '07', aug: '08', sep: '09',
    okt: '10', oct: '10', nov: '11', dez: '12', dec: '12',
  };
  const month = months[monthDate[1].toLowerCase().slice(0, 3)];
  return month ? `${monthDate[2]}-${month}` : value;
}

function findLabelValue($, label) {
  let value = null;
  $('svg[role="img"] title').each((_, element) => {
    if (value || $(element).text().trim() !== label) return;
    const container = $(element).closest('span');
    value = container.children('span').last().text().trim() || null;
  });
  return value;
}

function parseLocation(value) {
  if (!value) return null;
  return value.replace(/^\d+\s*/, '').trim() || null;
}

function findDiploma($) {
  const values = [];
  $('h1').closest('div.bg-white').find('ul li').each((_, element) => {
    const text = $(element).text().trim();
    if (text && !/^Dauer:/i.test(text)) values.push(text);
  });
  return values[0] || null;
}

function normalizeEmploymentType(value) {
  if (Array.isArray(value)) value = value.join(' / ');
  if (typeof value !== 'string') return null;
  return value.replace(/^\[|\]$/g, '').trim() || null;
}

function formatAddress(address) {
  if (!address || typeof address !== 'object') return null;
  const cityLine = [address.postalCode, address.addressLocality].filter(Boolean).join(' ').trim();
  return [address.streetAddress, cityLine, address.addressCountry].filter(Boolean).join(', ') || null;
}

function extractRefnr(value) {
  return value?.match(/\/ausbildungsplatz\/(\d+)/)?.[1] || null;
}

function decodeHtml(value) {
  if (typeof value !== 'string') return '';
  const decodedOnce = cheerio.load(`<div>${value}</div>`).text();
  return cheerio.load(`<div>${decodedOnce}</div>`).text().replace(/\s+/g, ' ').trim();
}

function htmlText(element) {
  return element?.text?.().replace(/\s+/g, ' ').trim() || '';
}
