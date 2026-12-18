export const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const API_PHONE_RE = /(?:\+?\d[\d\s()./–-]{5,}\d)/g;

const HTML_PHONE_RE = /(?:\+?\d[\d\s()/–-]{5,}\d)/g;

export function extractContacts(...sources) {
  return collectContacts(sources);
}

// Le site choisit la zone de texte et la manière de lire le nom de contact.
export function collectContacts(sources, { html, descriptionOnly = false } = {}) {
  const phonePattern = html ? HTML_PHONE_RE : API_PHONE_RE;
  const emails = new Set();
  const phones = new Set();
  const websites = new Set();
  const applicationUrls = new Set();
  const strings = [];

  for (const source of sources) {
    const page = html && typeof source === 'string' && /<[^>]+>/.test(source) ? html(source) : null;
    for (const address of page?.addresses ?? []) emails.add(address.toLowerCase());
    const key = !page && descriptionOnly && typeof source === 'string' ? 'description' : '';
    walk(page?.text ?? source, key, strings, emails, phones, websites, applicationUrls, phonePattern);
  }
  const allText = strings.map(({ value }) => value).join('\n');

  for (const email of allText.match(EMAIL_RE) || []) emails.add(email.toLowerCase());
  for (const { key, value } of strings) {
    const normalizedKey = normalizeKey(key);
    const phoneField = /(?:telefon|phone|mobil|festnetz)/.test(normalizedKey);
    const freeText = !key || normalizedKey.includes('beschreibung') || normalizedKey.includes('kontakt');
    if (phoneField || freeText) {
      for (const phone of value.match(phonePattern) || []) {
        const digits = phone.replace(/\D/g, '');
        if (digits.length >= 8 && digits.length <= 15 && !looksLikeDate(phone)) phones.add(phone.trim());
      }
    }
  }
  for (const { key, value } of strings) {
    const normalizedKey = normalizeKey(key);
    if (normalizedKey.includes('bewerbung') || normalizedKey.includes('application') || normalizedKey.includes('extern')) continue;
    for (const rawUrl of value.match(URL_RE) || []) {
      const cleaned = rawUrl.replace(/[),.;!?\]]+$/, '');
      if (!cleaned.includes('@')) websites.add(normalizeUrl(cleaned));
    }
  }

  return {
    email: [...emails],
    phone: [...phones],
    contactName: findContactName(strings, descriptionOnly),
    website: [...websites][0] || null,
    applicationUrl: [...applicationUrls][0] || null,
  };
}

function walk(value, key, strings, emails, phones, websites, applicationUrls, phonePattern) {
  if (typeof value === 'string') {
    strings.push({ key, value });
    const normalizedKey = normalizeKey(key);
    if (normalizedKey.includes('email') || normalizedKey.includes('mail')) {
      for (const email of value.match(EMAIL_RE) || []) emails.add(email.toLowerCase());
    }
    if (normalizedKey.includes('telefon') || normalizedKey.includes('phone') || normalizedKey.includes('mobil')) {
      for (const phone of value.match(phonePattern) || []) phones.add(phone.trim());
    }
    if (normalizedKey.includes('bewerbung') || normalizedKey.includes('application')) {
      if (/^(?:https?:\/\/|www\.)/i.test(value.trim())) applicationUrls.add(normalizeUrl(value.trim()));
    }
    if (normalizedKey.includes('webseite') || normalizedKey.includes('homepage') || normalizedKey.includes('website')) {
      if (value.trim()) websites.add(normalizeUrl(value.trim()));
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) walk(item, key, strings, emails, phones, websites, applicationUrls, phonePattern);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [childKey, childValue] of Object.entries(value)) {
      walk(childValue, childKey, strings, emails, phones, websites, applicationUrls, phonePattern);
    }
  }
}

function normalizeKey(value) {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function normalizeUrl(value) {
  const trimmed = value.replace(/[),.;!?\]]+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function looksLikeDate(value) {
  return /^\s*\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\s*$/.test(value);
}

function findContactName(strings, descriptionOnly) {
  for (const { key, value } of strings) {
    const normalizedKey = normalizeKey(key);
    if (/(?:ansprechpartner|kontaktperson|contactperson|kontaktname|contactname)/.test(normalizedKey)) {
      const structuredName = cleanName(value);
      if (structuredName) return structuredName;
    }
  }

  const description = strings
    .filter(({ key }) => (!descriptionOnly && !key) || /beschreibung|description/.test(normalizeKey(key)))
    .map(({ value }) => value)
    .join('\n');
  const pattern = /(?:ansprechpartner(?:in)?|kontaktperson)\s*:?[ \t]*(?:\r?\n[ \t]*)?(?:(?:herr|frau|hr\.?|fr\.?)\s+)?([\p{Lu}][\p{L}'’.-]+(?:[ \t]+[\p{Lu}][\p{L}'’.-]+){0,2})/giu;
  const availablePattern = /(?:steht Ihnen|steht Ihnen gerne)\s+(?:(?:herr|frau|hr\.?|fr\.?)\s+)?([\p{Lu}][\p{L}'’.-]+(?:[ \t]+[\p{Lu}][\p{L}'’.-]+){0,2})/gu;
  const match = pattern.exec(description) || (descriptionOnly && availablePattern.exec(description));
  return match ? cleanName(match[1]) : null;
}

function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value
    .replace(/^(?:Herr|Frau|Hr\.?|Fr\.?)\s+/i, '')
    .split(/\r?\n|[,;|]/, 1)[0]
    .trim();
  return name || null;
}
