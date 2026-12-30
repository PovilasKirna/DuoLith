import { readFileSync } from 'node:fs';

/** Only there when Playwright has started the API itself. */
export const API_LOG = 'e2e-api.log';

/** The digits in the last email to this address. */
export function lastCodeFor(address: string): string | undefined {
  const [, email = ''] = readFileSync(API_LOG, 'utf8').split(`An email to ${address}:`).slice(-2);
  return /\b\d{6}\b/.exec(email)?.[0];
}
