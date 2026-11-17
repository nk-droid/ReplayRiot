import { isRecord } from './guards';

export type PostResult<T> =
  | { ok: true; data: T }
  /** `offline`: the server couldn't be reached; false when it answered with an error. */
  | { ok: false; message: string; offline: boolean };

/**
 * POSTs JSON to the app's server. Only a request that never got an answer
 * counts as offline; a refusal (4xx/5xx) carries the server's message.
 */
export const postJson = async <T>(
  url: string,
  body: unknown
): Promise<PostResult<T>> => {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`Request to ${url} failed:`, err);
    return { ok: false, message: 'Could not reach the server', offline: true };
  }
  if (response.ok) {
    try {
      const data: T = await response.json();
      return { ok: true, data };
    } catch (err) {
      console.error(`Bad response from ${url}:`, err);
      return { ok: false, message: 'Request failed', offline: false };
    }
  }
  const err: unknown = await response.json().catch(() => null);
  const message =
    isRecord(err) && typeof err.message === 'string'
      ? err.message
      : 'Request failed';
  return { ok: false, message, offline: false };
};
