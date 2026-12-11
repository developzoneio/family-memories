import { z } from '@/lib/zod';

import { HttpError, httpGet, httpSend, readJson } from './http-client';

const sessionSchema = z.object({
  name: z.string(),
  role: z.enum(['Member', 'Admin']),
});

/** Who is signed in on this device. */
export type Session = z.infer<typeof sessionSchema>;

/** The code or the password is wrong, which is not the same as having no session any more. */
export class CredentialsRefusedError extends Error {
  constructor() {
    super('The code or the password was refused.');
    this.name = 'CredentialsRefusedError';
  }
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof HttpError && error.status === 401;
}

/** Returns who is signed in, or `null` when the API says that nobody is. Any other failure is an error. */
export async function getSession(signal: AbortSignal): Promise<Session | null> {
  try {
    const response = await httpGet('/api/access/me', signal);

    return await readJson(response, sessionSchema);
  } catch (error) {
    if (isUnauthorized(error)) {
      return null;
    }

    throw error;
  }
}

/** Enters with the code of a personal link. */
export function enter(code: string): Promise<Session> {
  return exchange('/api/access/enter', { code });
}

/** Signs the Admin in. */
export function signIn(username: string, password: string): Promise<Session> {
  return exchange('/api/admin/sign-in', { username, password });
}

async function exchange(
  path: '/api/access/enter' | '/api/admin/sign-in',
  credentials: Record<string, string>,
): Promise<Session> {
  try {
    const response = await httpSend('POST', path, credentials);

    return await readJson(response, sessionSchema);
  } catch (error) {
    throw isUnauthorized(error) ? new CredentialsRefusedError() : error;
  }
}

/** Ends the session of this device. A session that had already ended counts as done. */
export async function signOut(): Promise<void> {
  try {
    await httpSend('POST', '/api/access/sign-out');
  } catch (error) {
    if (isUnauthorized(error) === false) {
      throw error;
    }
  }
}
