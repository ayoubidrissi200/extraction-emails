import { envInteger } from '../../core/config.js';
import { isConsentPage } from '../../core/html.js';

export const AUSBILDUNG_BASE_URL = 'https://www.ausbildung.de';
export const AUSBILDUNG_NEXT_ACTION_ID = '70e772277bbf9fe43dcdb60aa7123542e0373af669';

export function getConfig(options) {
  return {
    baseUrl: AUSBILDUNG_BASE_URL,
    domain: 'ausbildung.de', isConsentPage,
    userAgent: 'Mozilla/5.0 (compatible; ausbildung-scraper/1.0)',
    timeoutMs: envInteger('AUSBILDUNG_TIMEOUT_MS', 20000),
    retries: envInteger('AUSBILDUNG_RETRIES', 4),
    nextActionId: options.nextActionId
      || envString('AUSBILDUNG_NEXT_ACTION_ID', AUSBILDUNG_NEXT_ACTION_ID),
  };
}

function envString(name, fallback) {
  return process.env[name]?.trim() || fallback;
}
