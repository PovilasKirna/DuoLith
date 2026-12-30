import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

/** Shapes the API sends, such as `Schema<'LessonContent'>`. */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name];

/** Calls the API at the site's own address. `npm run api-client` makes its types again after the API changes. */
export const api = createClient<paths>({
  baseUrl: location.origin,
  // Looked up at each call, so that tests can replace it.
  fetch: (request) => fetch(request),
});

export const timeout = () => AbortSignal.timeout(30_000);

/** Why the API won't change the account. Null when it's something else. */
export const refusal = ({ status }: Response) =>
  status === 403 ? 'too-long-ago' : status === 401 || status === 409 ? 'signed-out' : null;

/** For passkeys and the two steps. Whoever has a role in the admin panel can't remove the last of them. */
export const refusalToRemove = (response: Response) =>
  response.status === 422 ? 'last-key' : refusal(response);
