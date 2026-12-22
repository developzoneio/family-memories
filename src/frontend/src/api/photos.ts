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

export function renditionUrl(id: string, size: 'small' | 'large') {
  return `/api/photos/${encodeURIComponent(id)}/${size}`;
}

export async function retryPhoto(id: string) {
  await httpSend('POST', `/api/photos/${encodeURIComponent(id)}/retry`);
}

export async function deletePhoto(id: string) {
  await httpSend('DELETE', `/api/photos/${encodeURIComponent(id)}`);
}

export async function getPhotoStorage(signal: AbortSignal) {
  return readJson(await httpGet('/api/admin/storage', signal), storage);
}
