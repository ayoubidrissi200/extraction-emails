import { EMAIL_RE } from '../../core/contact.js';
import * as cheerio from 'cheerio';
import { readableText } from '../../core/text.js';

const PHONE_RE = /(?<!\d)(?:\+49\s*(?:\(0\)\s*)?|\(?0)\d[\d\s()./–-]{4,}\d/g;

export function extractContacts(...sources) {
  const emails = new Set();
  const phones = new Map();
  const phoneTexts = [];
  function addPhone(phone) {
    const key = phone.replace(/[^\d+]/g, '').replace(/^(?:\+49|0049)0?/, '0');
    if (key && !phones.has(key)) phones.set(key, phone.trim());
  }
  const strings = [];
  let contactName = null;

  for (const source of sources) {
    if (typeof source !== 'string') continue;
    if (/<[^>]+>/.test(source)) {
      const $ = cheerio.load(source);
      $('script, style, svg').remove();
      $('a[href^="mailto:" i]').each((_, element) => {
        const mailto = $(element).attr('href') || '';
        const email = decodeURIComponent(mailto.slice(7).split('?')[0]);
        if (email.match(EMAIL_RE) && !isAubiPlusEmail(email)) {
          emails.add(email.toLowerCase());
        }
      });
      $('a[href^="tel:" i]').each((_, element) => {
        const visible = $(element).text().trim();
        const href = $(element).attr('href') || '';
        const phone = visible || href.slice(4);
        if (phone) addPhone(phone);
      });
      const phoneLink = $('a.phoneNumber').first();
      const contactContainer = phoneLink.length
        ? phoneLink.closest('.col-9')
        : $('a.mail-protect').first().closest('.col-9');
      contactName ??= cleanName($('.sidebar .col-9 strong, #sidebar .col-9 strong').first().text())
        || cleanName(contactContainer.find('strong').first().text());
      // Le pied de page contient des numéros de photos et des adresses postales.
      phoneTexts.push($('#stellenbeschreibung').text());
      strings.push(readableText($.root()));
    } else {
      strings.push(source);
      phoneTexts.push(source);
    }
  }

  const text = strings.join('\n');
  for (const email of text.match(EMAIL_RE) || []) {
    if (!isAubiPlusEmail(email)) emails.add(email.toLowerCase());
  }
  for (const source of phoneTexts) {
    for (const phone of source.match(PHONE_RE) || []) {
      const digits = phone.replace(/\D/g, '');
      if (digits.length >= 8 && digits.length <= 15 && !looksLikeDate(phone)) {
        addPhone(phone);
      }
    }
  }
  if (!contactName) contactName = findContactName(text);

  return {
    email: [...emails],
    phone: [...phones.values()],
    contactName,
  };
}

function isAubiPlusEmail(value) {
  return /@(?:www\.)?aubi-plus\.[a-z.]+$/i.test(value);
}

function looksLikeDate(value) {
  return /^\(?\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(value.trim());
}

function findContactName(text) {
  const match = /\b(?:Ansprechpartner(?:in)?|Kontakt(?:person)?)\s*:\s*(?:(?:Herr|Frau|Hr\.?|Fr\.?)\s+)?(\p{Lu}[\p{L}'’.-]+(?:[ \t]+\p{Lu}[\p{L}'’.-]+){0,2})/u.exec(text);
  return match ? cleanName(match[1]) : null;
}

function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value
    .trim()
    .replace(/^(?:Herr|Frau|Hr\.?|Fr\.?)\s+/i, '')
    .replace(/\s+(?:Verwaltungsleitung|Geschäftsführung|Sekretariat)\s*$/i, '')
    .split(/\r?\n|[,;|]/, 1)[0]
    .trim();
  return name || null;
}

export function isConsentPage(html) {
  const hasOfferMarkup = /<h1\b|data-apply-track-url|data-angebotsid|data-type="Ausbildungsangebot"/i.test(html);
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return /(?:zustimmung|einwilligung).*(?:cookies|datenschutz)|(?:cookies|datenschutz).*(?:zustimmung|einwilligung)/i.test(text)
    && !hasOfferMarkup
    && !/ausbildungsplatz|ausbildungsangebot|stellenanzeigen|suchergebnisse/i.test(text);
}
