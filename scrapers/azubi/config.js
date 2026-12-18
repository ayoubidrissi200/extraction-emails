import { envInteger } from '../../core/config.js';
import { isConsentPage } from '../../core/html.js';

export const AZUBI_BASE_URL = 'https://www.azubi.de';

export function getConfig() {
  return {
    baseUrl: AZUBI_BASE_URL,
    domain: 'azubi.de', isConsentPage,
    userAgent: 'Mozilla/5.0 (compatible; azubi-scraper/1.0)',
    timeoutMs: envInteger('AZUBI_TIMEOUT_MS', 20000),
    retries: envInteger('AZUBI_RETRIES', 4),
  };
}
