import { ImagePlusIcon } from 'lucide-react';
import { useContext, useEffect, useState } from 'react';
import { ErrorCode, useDropzone } from 'react-dropzone';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_TYPES } from './photo-files';
import { UploadActivity } from './upload-activity';
import { UploadLeaveDialog } from './UploadLeaveDialog';
import { usePhotoUploads } from './use-photo-uploads';

export function UploadPhotos({
  onSent,
}: {
  onSent: (photoId: string) => void;
}) {
  const { t } = useTranslation();
  const { jobs, activeCount, enqueue, retry, getActiveCount } =
    usePhotoUploads(onSent);
  const [selectionError, setSelectionError] = useState(false);
  const [oversized, setOversized] = useState<string[]>([]);
  const hasPending = activeCount > 0;
  const setUploadActive = useContext(UploadActivity);
  // Only leaving the page interrupts the upload. The viewer adds an entry on the same address, which is allowed.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasPending && currentLocation.pathname !== nextLocation.pathname,
  );
  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    accept: PHOTO_TYPES,
    maxSize: MAX_PHOTO_BYTES,
    multiple: true,
    noClick: true,
    noKeyboard: true,
    onDrop(files, refusals) {
      const exceedsLimit =
        getActiveCount() + files.length + refusals.length > MAX_PHOTOS;
      setSelectionError(exceedsLimit);
      if (exceedsLimit) {
        setOversized([]);
        return;
      }

      const tooLarge: string[] = [];
      const candidates: File[] = [...files];
      for (const { file, errors } of refusals) {
        if (errors.some(({ code }) => code === ErrorCode.FileTooLarge)) {
          tooLarge.push(file.name);
        } else {
          // A drag can contain a valid photo whose extension or browser MIME is wrong.
          // The queue checks its signature before sending it.
          candidates.push(file);
        }
      }
      setOversized(tooLarge);
      if (candidates.length > 0) enqueue(candidates);
    },
  });

  useEffect(() => {
    if (!hasPending) return;
    setUploadActive?.(true);
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      setUploadActive?.(false);
      window.removeEventListener('beforeunload', warn);
    };
  }, [hasPending, setUploadActive]);

  const dropClass = cn(
    'flex flex-wrap items-center gap-3 rounded-card border border-dashed border-input bg-card p-4 tablet:p-6',
    isDragActive && 'border-primary bg-accent',
  );

  return (
    <section className="space-y-3" aria-label={t('photos.add')}>
      <div {...getRootProps({ className: dropClass })}>
        <input {...getInputProps({ 'aria-label': t('photos.chooseFiles') })} />
        <Button type="button" onClick={open}>
          <ImagePlusIcon aria-hidden="true" />
          {t('photos.add')}
        </Button>
        <p className="text-muted-foreground">
          <span className="hidden tablet:inline">{t('photos.dropHint')} </span>
          {t('photos.limits')}
        </p>
      </div>
      {selectionError && <ErrorMessage>{t('photos.tooMany')}</ErrorMessage>}
      {oversized.length > 0 && (
        <ul className="space-y-2">
          {oversized.map((name, index) => (
            <li key={index} className="break-all">
              <ErrorMessage>
                {t('photos.fileRejected', {
                  name,
                  reason: t('photos.upload.photo_too_large'),
                })}
              </ErrorMessage>
            </li>
          ))}
        </ul>
      )}
      {jobs.length > 0 && (
        <ul
          aria-label={t('photos.uploads')}
          className="divide-y rounded-card border bg-card px-4"
        >
          {jobs.map((job) => (
            <li key={job.id} className="space-y-2 py-3">
              <p className="font-medium [overflow-wrap:anywhere]">{job.name}</p>
              {job.state === 'waiting' && (
                <p className="text-muted-foreground">{t('photos.waiting')}</p>
              )}
              {job.state === 'sending' && (
                <div className="flex items-center gap-3">
                  <progress
                    className="h-3 min-w-0 flex-1 accent-primary"
                    aria-label={t('photos.progressFor', { name: job.name })}
                    value={job.percent}
                    max={100}
                  />
                  <span aria-hidden="true">
                    {t('photos.percent', { value: job.percent })}
                  </span>
                </div>
              )}
              {job.state === 'sent' && <p role="status">{t('photos.sent')}</p>}
              {job.state === 'failed' && (
                <>
                  <ErrorMessage>
                    {t(`photos.upload.${job.problem}`)}
                  </ErrorMessage>
                  {job.canRetry && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={activeCount >= MAX_PHOTOS}
                      onClick={() => retry(job.id)}
                    >
                      {t('photos.retry')}
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {blocker.state === 'blocked' && (
        <UploadLeaveDialog onStay={blocker.reset} onLeave={blocker.proceed} />
      )}
    </section>
  );
}
