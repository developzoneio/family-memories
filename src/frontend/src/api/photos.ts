import { z } from '@/lib/zod';

import {
  HttpError,
  httpGet,
  httpSend,
  httpUpload,
  readJson,
} from './http-client';

const photoState = z.enum(['Processing', 'Ready', 'Failed']);
const storedPhoto = z.object({ id: z.string(), state: photoState });
export const photoSchema = storedPhoto.extend({
  width: z.number().nullable(),
  height: z.number().nullable(),
});
const storage = z.object({
  originalsBytes: z.number().nonnegative(),
  renditionsBytes: z.number().nonnegative(),
  freeBytes: z.number().nonnegative(),
  level: z.enum(['Enough', 'Low', 'Stopped']),
});

// "Ảnh của tôi" also says which post a photo is in (SPEC-007 plan §5)
const myPhoto = photoSchema.extend({
  postId: z.string().nullable(),
  postPhotoCount: z.number().int().nonnegative(),
});

export type Photo = z.infer<typeof photoSchema>;
export type MyPhoto = z.infer<typeof myPhoto>;

const refusalCodes = z.enum([
  'photo_missing',
  'photo_too_large',
  'photo_format_unsupported',
  'photo_unreadable',
  'photo_storage_full',
]);

export type UploadProblem = z.infer<typeof refusalCodes> | 'connection';

export function getUploadProblem(error: unknown): UploadProblem {
  if (error instanceof HttpError) {
    const result = refusalCodes.safeParse(error.code);
    if (result.success) return result.data;
    switch (error.status) {
      case 400:
        return 'photo_missing';
      case 413:
        return 'photo_too_large';
      case 415:
        return 'photo_format_unsupported';
      case 422:
        return 'photo_unreadable';
      case 507:
        return 'photo_storage_full';
    }
  }

  return 'connection';
}

export function uploadPhoto(
  file: File,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) {
  const form = new FormData();
  form.append('photo', file);
  return httpUpload('/api/photos', form, storedPhoto, onProgress, signal);
}

export async function listPhotos(signal: AbortSignal): Promise<MyPhoto[]> {
  return readJson(await httpGet('/api/photos/mine', signal), z.array(myPhoto));
}

export function renditionUrl(id: string, size: 'small' | 'medium' | 'large') {
  return `/api/photos/${encodeURIComponent(id)}/${size}`;
}

export async function retryPhoto(id: string) {
  await httpSend('POST', `/api/photos/${encodeURIComponent(id)}/retry`);
}

/** What the warning before a deletion said: not in a post, in a post, or the last photo of one (plan §5). */
export type PhotoWarning = 'unposted' | 'posted' | 'last';

/** Deletes a photo for good. One that is already gone counts as deleted (plan §5). */
export async function deletePhoto(id: string, expected: PhotoWarning) {
  try {
    await httpSend(
      'DELETE',
      `/api/photos/${encodeURIComponent(id)}?expected=${expected}`,
    );
  } catch (error) {
    if (error instanceof HttpError === false || error.status !== 404) {
      throw error;
    }
  }
}

/** The warning was out of date, and nothing was deleted. */
export function isPhotoChanged(error: unknown): boolean {
  return error instanceof HttpError && error.code === 'photo_changed';
}

export async function getPhotoStorage(signal: AbortSignal) {
  return readJson(await httpGet('/api/admin/storage', signal), storage);
}
