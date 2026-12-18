import { envInteger } from '../../core/config.js';

export const API_BASE_URL = 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service';

export function getConfig() {
  return {
    searchUrl: `${API_BASE_URL}/pc/v6/jobs`,
    detailUrl: `${API_BASE_URL}/pc/v4/jobdetails`,
    apiKey: process.env.AA_API_KEY || 'jobboerse-jobsuche',
    userAgent: 'Jobsuche/2.9.2 (de.arbeitsagentur.jobboerse; build:1077; iOS 15.1.0) Alamofire/5.4.4',
    timeoutMs: envInteger('AA_API_TIMEOUT_MS', 20000),
    retries: envInteger('AA_API_RETRIES', 4),
    pageSize: 50,
  };
}
