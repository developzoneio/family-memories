import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { MyPhoto } from '@/api/photos';
import {
  createPost,
  getPostProblem,
  isDefiniteRefusal,
  type Post,
  type PostProblem,
} from '@/api/posts';
import { handleRefusal } from '@/api/session-cache';
import { MAX_PHOTOS, MY_PHOTOS_KEY, usePhotoUploads } from '@/features/photos';

import { MAX_CAPTION_LENGTH } from './CaptionField';

/** A photo in the composer: a new file, sent on "Đăng", or one from "Ảnh của tôi", already stored. */
export type ChosenPhoto = { key: string } & (
  | {
      kind: 'new';
      file: File;
      /** For the preview; `null` where the browser cannot make one. */
      previewUrl: string | null;
      jobId: number | null;
      photoId: string | null;
    }
  | { kind: 'mine'; photo: MyPhoto }
);

/** `sending`: the new photos are being sent, and the post is made once all of them are stored. */
export type ComposerPhase = 'editing' | 'sending' | 'failed';

export type ComposerResult =
  { kind: 'posted'; post: Post } | { kind: 'alreadyPosted' };

/** The draft of a post, and sending it on "Đăng" (DEC-703, DEC-705). */
export function useComposer(onFinished: (result: ComposerResult) => void) {
  const queryClient = useQueryClient();
  const [photos, setPhotos] = useState<ChosenPhoto[]>([]);
  const [caption, setCaption] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [phase, setPhase] = useState<ComposerPhase>('editing');
  const [problem, setProblem] = useState<PostProblem | null>(null);
  const requestId = useRef<string | null>(null);
  const isPosting = useRef(false);
  const nextKey = useRef(0);
  const previewUrls = useRef(new Set<string>());
  const uploads = usePhotoUploads((photoId, jobId) =>
    setPhotos((before) =>
      before.map((photo) =>
        photo.kind === 'new' && photo.jobId === jobId
          ? { ...photo, photoId }
          : photo,
      ),
    ),
  );

  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const photoIds = photos.map((photo) =>
    photo.kind === 'mine' ? photo.photo.id : photo.photoId,
  );
  const isStored =
    photos.length > 0 && photoIds.every((photoId) => photoId !== null);
  const canChoose = phase === 'editing' || phase === 'failed';

  /** Adds photos in the order chosen, unless the post would have more than 20; then nothing is added. */
  function addFiles(files: File[]): boolean {
    if (photos.length + files.length > MAX_PHOTOS) {
      return false;
    }

    const added = files.map((file): ChosenPhoto => {
      const previewUrl =
        typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : null;
      if (previewUrl !== null) {
        previewUrls.current.add(previewUrl);
      }
      return {
        key: `photo-${nextKey.current++}`,
        kind: 'new',
        file,
        previewUrl,
        jobId: null,
        photoId: null,
      };
    });
    setPhotos((before) => [...before, ...added]);
    return true;
  }

  function addMine(chosen: MyPhoto[]) {
    setPhotos((before) => [
      ...before,
      ...chosen.map((photo): ChosenPhoto => ({
        key: `photo-${nextKey.current++}`,
        kind: 'mine',
        photo,
      })),
    ]);
  }

  /** "Bỏ ảnh này": before sending, or a new photo that could not be sent. */
  function remove(key: string) {
    const photo = photos.find((each) => each.key === key);
    if (photo === undefined) {
      return;
    }

    if (photo.kind === 'new') {
      if (photo.jobId !== null) {
        uploads.remove(photo.jobId);
      }
      if (photo.previewUrl !== null) {
        URL.revokeObjectURL(photo.previewUrl);
        previewUrls.current.delete(photo.previewUrl);
      }
    }
    setPhotos((before) => before.filter((each) => each.key !== key));
  }

  /** "Đăng" and "Thử lại": sends the new photos that were not sent yet; the post follows when all are stored. */
  function submit() {
    if (caption.length > MAX_CAPTION_LENGTH) {
      setProblem('caption_too_long');
      return;
    }

    setProblem(null);
    const unsent = photos.flatMap((photo) =>
      photo.kind === 'new' && photo.jobId === null ? [photo] : [],
    );
    if (unsent.length > 0) {
      const jobIds = uploads.enqueue(unsent.map(({ file }) => file));
      const jobOf = new Map(
        unsent.map((photo, index) => [photo.key, jobIds[index] ?? null]),
      );
      setPhotos((before) =>
        before.map((photo) =>
          photo.kind === 'new' && jobOf.has(photo.key)
            ? { ...photo, jobId: jobOf.get(photo.key) ?? null }
            : photo,
        ),
      );
    }
    setPhase('sending');
  }

  // The request itself; what follows from its answer happens in the callbacks below
  const startPost = useEffectEvent(() => {
    // Kept after a lost answer, so that repeating the request makes no second post (DEC-705)
    requestId.current ??= crypto.randomUUID();
    return createPost({
      requestId: requestId.current,
      photoIds: photoIds.filter((photoId) => photoId !== null),
      caption: caption === '' ? null : caption,
      date,
    });
  });

  const finishPost = useEffectEvent((made: Post) => {
    void queryClient.invalidateQueries({ queryKey: MY_PHOTOS_KEY });
    onFinished({ kind: 'posted', post: made });
  });

  const failPost = useEffectEvent(async (error: unknown) => {
    const found = getPostProblem(error);
    if (found === 'request_reused') {
      onFinished({ kind: 'alreadyPosted' });
      return;
    }

    // Nothing was saved, so the next attempt is a new request
    if (isDefiniteRefusal(error)) {
      requestId.current = null;
    }
    setProblem(found);
    setPhase('failed');
    await handleRefusal(queryClient, error);
  });

  // The post is made once every photo is stored (plan §7)
  useEffect(() => {
    if (phase !== 'sending' || isStored === false || isPosting.current) {
      return;
    }

    isPosting.current = true;
    void startPost()
      .then(finishPost, failPost)
      .finally(() => {
        isPosting.current = false;
      });
  }, [phase, isStored]);

  return {
    photos,
    caption,
    date,
    phase,
    problem,
    canChoose,
    jobs: uploads.jobs,
    setCaption,
    setDate,
    addFiles,
    addMine,
    remove,
    retryPhoto: uploads.retry,
    submit,
  };
}
