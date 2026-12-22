import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import {
  getUploadProblem,
  type UploadProblem,
  uploadPhoto,
} from '@/api/photos';
import { handleRefusal } from '@/api/session-cache';

import { hasPhotoHeader } from './photo-files';

type Job = { id: number; name: string } & (
  | { state: 'waiting' }
  | { state: 'sent'; photoId: string }
  | { state: 'sending'; percent: number }
  | { state: 'failed'; problem: UploadProblem; canRetry: boolean }
);
type Pending = { id: number; file: File };

const UPLOAD_SLOTS = 2;

/** Absorb each file's outcome separately. Only pending and retryable files are kept in memory. */
/** `onSent` receives the ID of the stored photo, and the ID of its job from `enqueue`. */
export function usePhotoUploads(
  onSent: (photoId: string, jobId: number) => void,
) {
  const queryClient = useQueryClient();
  const [jobs, setJobs] = useState<Job[]>([]);
  const nextId = useRef(0);
  const queue = useRef({
    pending: [] as Pending[],
    active: new Map<number, AbortController>(),
    failed: new Map<number, File>(),
  });

  useEffect(() => {
    const current = queue.current;
    return () => {
      current.pending.length = 0;
      current.failed.clear();
      current.active.forEach((controller) => controller.abort());
    };
  }, []);

  function show(job: Job) {
    setJobs((before) =>
      before.map((item) => (item.id === job.id ? job : item)),
    );
  }

  async function send({ id, file }: Pending, signal: AbortSignal) {
    const label = { id, name: file.name };
    try {
      if ((await hasPhotoHeader(file)) === false) {
        if (!signal.aborted) {
          show({
            ...label,
            state: 'failed',
            problem: 'photo_format_unsupported',
            canRetry: false,
          });
        }
        return;
      }

      const stored = await uploadPhoto(
        file,
        (percent) => show({ ...label, state: 'sending', percent }),
        signal,
      );
      if (!signal.aborted) {
        show({ ...label, state: 'sent', photoId: stored.id });
        onSent(stored.id, id);
      }
    } catch (error) {
      if (!signal.aborted) {
        const problem = getUploadProblem(error);
        queue.current.failed.set(id, file);
        show({ ...label, state: 'failed', problem, canRetry: true });
        if (problem === 'photo_storage_full') holdPending(problem);
        await handleRefusal(queryClient, error);
      }
    } finally {
      queue.current.active.delete(id);
      if (!signal.aborted) start();
    }
  }

  /** The server takes no photo now, so the waiting ones are kept for "Thử lại" instead of being sent. */
  function holdPending(problem: UploadProblem) {
    const current = queue.current;
    for (const { id, file } of current.pending.splice(0)) {
      current.failed.set(id, file);
      show({ id, name: file.name, state: 'failed', problem, canRetry: true });
    }
  }

  function start() {
    const current = queue.current;
    while (current.active.size < UPLOAD_SLOTS) {
      const next = current.pending.shift();
      if (!next) break;
      const controller = new AbortController();
      current.active.set(next.id, controller);
      show({ id: next.id, name: next.file.name, state: 'sending', percent: 0 });
      void send(next, controller.signal);
    }
  }

  function enqueue(files: File[]): number[] {
    const batch = files.map((file) => ({ id: nextId.current++, file }));
    queue.current.pending.push(...batch);
    setJobs((before) => [
      ...before.filter(
        (job) =>
          job.state !== 'sent' && (job.state !== 'failed' || job.canRetry),
      ),
      ...batch.map(({ id, file }): Job => ({
        id,
        name: file.name,
        state: 'waiting',
      })),
    ]);
    start();
    return batch.map(({ id }) => id);
  }

  function retry(id: number) {
    const file = queue.current.failed.get(id);
    if (!file) return;
    queue.current.failed.delete(id);
    queue.current.pending.push({ id, file });
    show({ id, name: file.name, state: 'waiting' });
    start();
  }

  /** Leaves out a photo that failed or still waits ("Bỏ ảnh này"). A photo being sent or already sent stays. */
  function remove(id: number) {
    const current = queue.current;
    const waiting = current.pending.findIndex((item) => item.id === id);
    if (current.failed.delete(id) === false && waiting < 0) return;
    if (waiting >= 0) current.pending.splice(waiting, 1);
    setJobs((before) => before.filter((job) => job.id !== id));
  }

  const activeCount = jobs.filter(
    ({ state }) => state === 'waiting' || state === 'sending',
  ).length;
  function getActiveCount() {
    return queue.current.pending.length + queue.current.active.size;
  }

  return { jobs, activeCount, enqueue, retry, remove, getActiveCount };
}
