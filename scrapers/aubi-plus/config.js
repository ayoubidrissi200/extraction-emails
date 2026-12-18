import { envInteger } from '../../core/config.js';
import { isConsentPage } from './contact.js';

export const AUBI_PLUS_BASE_URL = 'https://www.aubi-plus.de';

export function getConfig(options) {
  return {
    baseUrl: AUBI_PLUS_BASE_URL,
    domain: 'aubi-plus.de', isConsentPage,
    userAgent: 'Mozilla/5.0 (compatible; aubi-plus-scraper/1.0)',
    timeoutMs: envInteger('AUBI_PLUS_TIMEOUT_MS', 20000),
    retries: envInteger('AUBI_PLUS_RETRIES', 4),
    pageSize: options.pageSize,
  };
}
