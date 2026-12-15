import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConnectionError, HttpError } from './http-client';
import { getUploadProblem, uploadPhoto } from './photos';

class Request extends EventTarget {
  upload = new EventTarget();
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn();
  response: unknown;
  status = 0;

  abort() {
    this.dispatchEvent(new Event('abort'));
    this.dispatchEvent(new Event('loadend'));
  }

  answer(status: number, response: unknown) {
    this.status = status;
    this.response = response;
    this.dispatchEvent(new Event('load'));
    this.dispatchEvent(new Event('loadend'));
  }
}

describe('a photo upload', () => {
  let request: Request;
  const photo = new File(['invented'], 'sample.heic', { type: 'image/heic' });

  beforeEach(() => {
    request = new Request();
    vi.stubGlobal(
      'XMLHttpRequest',
      vi.fn(function () {
        return request;
      }),
    );
  });

  it('sends one original, includes the change header and reports progress until the API confirms', async () => {
    const progress = vi.fn();
    const upload = uploadPhoto(photo, progress, new AbortController().signal);
    expect(request.open).toHaveBeenCalledWith('POST', '/api/photos');
    expect(request.setRequestHeader.mock.calls).toEqual([
      ['X-Family-Memories', '1'],
    ]);
    const form = request.send.mock.calls[0]?.[0] as FormData;
    expect(form.getAll('photo')).toEqual([photo]);

    request.upload.dispatchEvent(
      new ProgressEvent('progress', {
        loaded: 25,
        total: 100,
        lengthComputable: true,
      }),
    );
    request.upload.dispatchEvent(
      new ProgressEvent('progress', {
        loaded: 100,
        total: 100,
        lengthComputable: true,
      }),
    );
    expect(progress.mock.calls).toEqual([[25], [100]]);
    request.answer(201, { id: 'photo-1', state: 'Processing' });
    await expect(upload).resolves.toEqual({
      id: 'photo-1',
      state: 'Processing',
    });
  });

  it.each([
    [400, 'photo_missing'],
    [413, 'photo_too_large'],
    [415, 'photo_format_unsupported'],
    [422, 'photo_unreadable'],
  ])('translates the %i refusal using its code', async (status, code) => {
    const result = uploadPhoto(
      photo,
      vi.fn(),
      new AbortController().signal,
    ).catch((error: unknown) => error);
    request.answer(status, { code, detail: 'Private API details' });
    const error = await result;
    expect(error).toBeInstanceOf(HttpError);
    expect(getUploadProblem(error)).toBe(code);
    expect(getUploadProblem(new HttpError(status))).toBe(code);
    expect(String(error)).not.toContain('Private API details');
  });

  it('reports a dropped connection', async () => {
    const result = uploadPhoto(photo, vi.fn(), new AbortController().signal);
    request.dispatchEvent(new Event('error'));
    await expect(result).rejects.toBeInstanceOf(ConnectionError);
  });

  it('aborts the upload when the caller leaves', async () => {
    const controller = new AbortController();
    const abort = vi.spyOn(request, 'abort');
    const result = uploadPhoto(photo, vi.fn(), controller.signal);
    controller.abort();
    await expect(result).rejects.toBeInstanceOf(ConnectionError);
    expect(abort).toHaveBeenCalledOnce();
  });
});
