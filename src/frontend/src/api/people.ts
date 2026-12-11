import { z } from '@/lib/zod';

import { httpGet, httpSend, readJson } from './http-client';

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  state: z.enum(['NeverEntered', 'Active', 'Revoked']),
  lastUsedAt: z.iso.datetime({ offset: true }).nullable(),
});

const newLinkSchema = z.object({ code: z.string() });

/** Someone the Admin lets in (SPEC-004 FR-404). */
export type Person = z.infer<typeof personSchema>;

export async function listPeople(signal: AbortSignal): Promise<Person[]> {
  const response = await httpGet('/api/admin/people', signal);

  return readJson(response, z.array(personSchema));
}

/** Adds a person and returns the code of their link, which cannot be read again later. */
export async function addPerson(name: string): Promise<string> {
  return readCode(await httpSend('POST', '/api/admin/people', { name }));
}

export async function renamePerson(id: string, name: string): Promise<void> {
  await httpSend('PATCH', `/api/admin/people/${encodeURIComponent(id)}`, {
    name,
  });
}

/** Creates a new link, which also gives access back, and returns its code, which cannot be read again later. */
export async function replaceLink(id: string): Promise<string> {
  return readCode(
    await httpSend('POST', `/api/admin/people/${encodeURIComponent(id)}/link`),
  );
}

export async function revokeAccess(id: string): Promise<void> {
  await httpSend('POST', `/api/admin/people/${encodeURIComponent(id)}/revoke`);
}

async function readCode(response: Response): Promise<string> {
  const { code } = await readJson(response, newLinkSchema);

  return code;
}
