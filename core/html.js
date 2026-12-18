import * as cheerio from 'cheerio';
import { EMAIL_RE, collectContacts } from './contact.js';
import { readableText } from './text.js';

export function htmlContacts(sources, descriptionOnly = false) {
  return collectContacts(sources, {
    descriptionOnly,
    html(source) {
      const $ = cheerio.load(source);
      $('script, style, svg').remove();
      const addresses = [];
      $('a[href^="mailto:" i]').each((_, element) => {
        const email = $(element).attr('href').slice(7).split('?')[0];
        if (email.match(EMAIL_RE)) addresses.push(email);
      });
      const textOf = descriptionOnly ? readableText : (node) => node.text();
      return { addresses, text: textOf($('#internal-job-offer')) || textOf($.root()) };
    },
  });
}

export function isConsentPage(html) {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return /(?:zustimmung|einwilligung).*(?:cookies|datenschutz)|(?:cookies|datenschutz).*(?:zustimmung|einwilligung)/i.test(text)
    && !/ausbildungsplatz|stellenanzeigen|suchergebnisse/i.test(text);
}

export function extractJobPosting($) {
  let posting = {};
  $('script[type="application/ld+json"]').each((_, element) => {
    try {
      const parsed = JSON.parse($(element).text());
      const candidates = parsed['@graph'] || [parsed];
      const match = candidates.find((item) => item?.['@type'] === 'JobPosting');
      if (match) posting = match;
    } catch {
      // Ignorer les blocs JSON-LD non exploitables.
    }
  });
  return posting;
}
