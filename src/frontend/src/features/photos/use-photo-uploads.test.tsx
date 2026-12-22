import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { FakeApi, MEMBER } from '@/test/fake-api';
import { serve } from '@/test/server';

import { usePhotoUploads } from './use-photo-uploads';

const UPLOAD = 'POST /api/photos';

function jpeg(name: string) {
  return new File([new Uint8Array([0xff, 0xd8, 0xff])], name, {
    type: 'image/jpeg',
  });
}

function renderUploads(api = new FakeApi()) {
  api.session = MEMBER;
  serve(api);
  const onSent = vi.fn<(photoId: string, jobId: number) => void>();
  const queryClient = createQueryClient({ retryDelay: 0 });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Providers queryClient={queryClient}>{children}</Providers>
  );
  const view = renderHook(() => usePhotoUploads(onSent), { wrapper });
  return { api, onSent, ...view };
}

describe('the upload queue', () => {
  it('reports the ID of each stored photo', async () => {
    const { result, onSent } = renderUploads();
    act(() => result.current.enqueue([jpeg('a.jpg'), jpeg('b.jpg')]));
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(2));
    expect(onSent.mock.calls.map(([id]) => id).sort()).toEqual([
      'uploaded-1',
      'uploaded-2',
    ]);
    expect(
      result.current.jobs.map((job) =>
        job.state === 'sent' ? job.photoId : job.state,
      ),
    ).toEqual(expect.arrayContaining(['uploaded-1', 'uploaded-2']));
  });

  it('names the jobs it adds, in order', async () => {
    const { result, onSent } = renderUploads();
    let ids: number[] = [];
    act(() => {
      ids = result.current.enqueue([jpeg('a.jpg'), jpeg('b.jpg')]);
    });
    expect(ids).toEqual(result.current.jobs.map(({ id }) => id));
    expect(ids).toHaveLength(2);
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(2));
  });

  it('leaves a failed photo out, so that trying again sends nothing', async () => {
    const api = new FakeApi();
    api.fail(UPLOAD, 500);
    const { result } = renderUploads(api);
    act(() => result.current.enqueue([jpeg('a.jpg')]));
    await waitFor(() => expect(result.current.jobs[0]?.state).toBe('failed'));
    const id = result.current.jobs[0]!.id;
    api.repair();
    act(() => result.current.remove(id));
    expect(result.current.jobs).toEqual([]);
    act(() => result.current.retry(id));
    expect(result.current.jobs).toEqual([]);
    expect(api.countOf(UPLOAD)).toBe(1);
  });

  it('keeps a photo that is being sent', async () => {
    const api = new FakeApi();
    const release = api.hold(UPLOAD);
    const { result, onSent } = renderUploads(api);
    act(() => result.current.enqueue([jpeg('a.jpg')]));
    await waitFor(() => expect(api.countOf(UPLOAD)).toBe(1));
    const id = result.current.jobs[0]!.id;
    act(() => result.current.remove(id));
    expect(result.current.jobs).toHaveLength(1);
    release();
    await waitFor(() =>
      expect(onSent).toHaveBeenCalledWith('uploaded-1', expect.any(Number)),
    );
    act(() => result.current.remove(id));
    expect(result.current.jobs[0]).toMatchObject({ state: 'sent' });
  });
});
