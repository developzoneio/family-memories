import { CalendarIcon, ImagePlusIcon, ImagesIcon } from 'lucide-react';
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker, useLocation, useNavigate } from 'react-router';

import { Avatar } from '@/components/Avatar';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  PHOTO_TYPES,
  UploadActivity,
  UploadLeaveDialog,
} from '@/features/photos';
import { isNewPostRequest } from '@/lib/new-post';

import { CaptionField } from './CaptionField';
import { ChooseMyPhotos } from './ChooseMyPhotos';
import { ChosenPhotoTile } from './ChosenPhotoTile';
import { vietnamToday } from './format-post-time';
import {
  type ChosenPhoto,
  type ComposerResult,
  useComposer,
} from './use-composer';

const ACCEPT = Object.entries(PHOTO_TYPES).flat(2).join(',');

type ComposerProps = {
  /** Who writes the post. */
  userName: string;
  onFinished: (result: ComposerResult) => void;
  onCancel: () => void;
};

/** A new post: photos, caption and date, sent on "Đăng" (FR-701 … FR-703, DEC-703). */
export function Composer({ userName, onFinished, onCancel }: ComposerProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const dateId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const draft = useComposer(onFinished);
  const [isTooMany, setIsTooMany] = useState(false);
  const [oversized, setOversized] = useState<string[]>([]);
  const [isChoosing, setIsChoosing] = useState(false);
  const [isAskingToCancel, setIsAskingToCancel] = useState(false);
  const [isDateShown, setIsDateShown] = useState(false);
  const setUploadActive = useContext(UploadActivity);

  const { photos, caption, phase, problem, canChoose } = draft;
  const isSending = phase === 'sending';
  const hasDraft = photos.length > 0 || caption !== '' || draft.date !== null;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (hasDraft || isSending) &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  // "+" was pressed, here or on another page; what is already in the composer stays
  useEffect(() => {
    if (isNewPostRequest(location.state) === false) {
      return;
    }

    // There is no "Thêm ảnh" while a post is being sent
    const target = addButton.current ?? heading.current;
    // Always shown, or nothing would seem to happen where the composer is already in view
    target?.focus({ preventScroll: true, focusVisible: true });
    // In the middle, where the bars of a small screen do not cover it
    target?.scrollIntoView({ block: 'center' });
    // Done once: not again after a reload, on the way back, or when a photo opens over this page
    void navigate(location.pathname + location.search, {
      replace: true,
      state: null,
      preventScrollReset: true,
    });
  }, [location, navigate]);

  useEffect(() => {
    if (hasDraft === false && isSending === false) {
      return;
    }

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDraft, isSending]);

  useEffect(() => {
    if (isSending === false) {
      return;
    }

    setUploadActive?.(true);
    return () => setUploadActive?.(false);
  }, [isSending, setUploadActive]);

  function chooseFiles(files: File[]) {
    const tooLarge = files.filter((file) => file.size > MAX_PHOTO_BYTES);
    const accepted = files.filter((file) => file.size <= MAX_PHOTO_BYTES);
    const isAdded = draft.addFiles(accepted);
    setIsTooMany(isAdded === false);
    setOversized(isAdded ? tooLarge.map(({ name }) => name) : []);
  }

  return (
    <section
      aria-labelledby={headingId}
      className="@container/person space-y-4 rounded-card border bg-card p-4"
    >
      <div className="flex items-center gap-x-3">
        {/* Hardly higher than the title: "Đăng" stays on the first screen of a phone */}
        <Avatar name={userName} className="-my-1" />
        <h2
          ref={heading}
          id={headingId}
          tabIndex={-1}
          className="min-w-0 text-lg font-semibold outline-none"
        >
          {t('composer.title')}
        </h2>
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ACCEPT}
        tabIndex={-1}
        // Reached through "Thêm ảnh", as in "Ảnh của tôi"
        className="hidden"
        aria-label={t('composer.chooseFiles')}
        onChange={(event) => {
          chooseFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      {canChoose && (
        <div className="flex flex-wrap gap-2">
          <Button
            ref={addButton}
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlusIcon aria-hidden="true" />
            {t('composer.add')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsChoosing(true)}
          >
            <ImagesIcon aria-hidden="true" />
            {t('composer.fromMine')}
          </Button>
        </div>
      )}
      {isTooMany && <ErrorMessage>{t('composer.tooMany')}</ErrorMessage>}
      {oversized.map((name, index) => (
        <ErrorMessage key={index} className="break-all">
          {t('photos.fileRejected', {
            name,
            reason: t('photos.upload.photo_too_large'),
          })}
        </ErrorMessage>
      ))}
      {photos.length > 0 && (
        <ul
          aria-label={t('composer.chosen')}
          className="grid grid-cols-2 gap-3 tablet:grid-cols-3"
        >
          {photos.map((photo, index) => (
            <ChosenItem
              key={photo.key}
              photo={photo}
              label={t('composer.photoLabel', { position: index + 1 })}
              draft={draft}
            />
          ))}
        </ul>
      )}
      <CaptionField value={caption} onChange={draft.setCaption} />
      {isDateShown ? (
        <div className="space-y-2">
          <Label htmlFor={dateId}>{t('composer.dateLabel')}</Label>
          <Input
            id={dateId}
            type="date"
            // The button that had the focus has just gone
            autoFocus
            max={vietnamToday()}
            value={draft.date ?? ''}
            onChange={(event) =>
              draft.setDate(
                event.target.value === '' ? null : event.target.value,
              )
            }
            className="w-auto"
          />
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          onClick={() => setIsDateShown(true)}
        >
          <CalendarIcon aria-hidden="true" />
          {t('composer.changeDate')}
        </Button>
      )}
      {problem !== null && (
        <ErrorMessage>{t(`composer.problems.${problem}`)}</ErrorMessage>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {(hasDraft || isSending) && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAskingToCancel(true)}
          >
            {t('composer.cancel')}
          </Button>
        )}
        <Button
          type="button"
          disabled={photos.length === 0 || isSending}
          onClick={draft.submit}
        >
          {isSending && t('composer.posting')}
          {phase === 'editing' && t('composer.post')}
          {phase === 'failed' && t('composer.retry')}
        </Button>
      </div>
      {isChoosing && (
        <ChooseMyPhotos
          chosenIds={
            new Set(
              photos.flatMap((photo) =>
                photo.kind === 'mine' ? [photo.photo.id] : [],
              ),
            )
          }
          room={MAX_PHOTOS - photos.length}
          onAdd={draft.addMine}
          onClose={() => setIsChoosing(false)}
        />
      )}
      {isAskingToCancel && (
        <ConfirmDialog
          question={t('composer.cancelTitle')}
          warning={t('composer.cancelWarning')}
          confirmLabel={t('composer.cancelConfirm')}
          action={async () => undefined}
          onDone={onCancel}
          onClose={() => setIsAskingToCancel(false)}
          onCloseAutoFocus={() => {}}
        />
      )}
      {blocker.state === 'blocked' && (
        <UploadLeaveDialog
          title={t('composer.leaveTitle')}
          warning={t('composer.leaveWarning')}
          onStay={blocker.reset}
          onLeave={blocker.proceed}
        />
      )}
    </section>
  );
}

type ChosenItemProps = {
  photo: ChosenPhoto;
  label: string;
  draft: ReturnType<typeof useComposer>;
};

/** A chosen photo with its preview, how far it is, and what can be done with it. */
function ChosenItem({ photo, label, draft }: ChosenItemProps) {
  const { t } = useTranslation();
  const job =
    photo.kind === 'new' && photo.jobId !== null
      ? draft.jobs.find(({ id }) => id === photo.jobId)
      : undefined;
  const hasFailed = job?.state === 'failed';
  const canRemove = draft.canChoose || hasFailed;

  return (
    <li aria-label={label} className="min-w-0 space-y-2">
      <ChosenPhotoTile photo={photo} />
      {job?.state === 'waiting' && (
        <p className="text-sm text-muted-foreground">{t('photos.waiting')}</p>
      )}
      {job?.state === 'sending' && (
        <progress
          className="h-3 w-full accent-primary"
          aria-label={t('photos.progressFor', { name: label })}
          value={job.percent}
          max={100}
        />
      )}
      {job?.state === 'failed' && (
        <ErrorMessage className="text-sm">
          {t(`photos.upload.${job.problem}`)}
        </ErrorMessage>
      )}
      <div className="flex flex-wrap gap-2">
        {job?.state === 'failed' && job.canRetry && (
          <Button
            type="button"
            variant="outline"
            aria-label={t('composer.retryPhotoLabel', { photo: label })}
            onClick={() => draft.retryPhoto(job.id)}
          >
            {t('composer.retry')}
          </Button>
        )}
        {canRemove && (
          <Button
            type="button"
            variant="ghost"
            aria-label={t('composer.removePhotoLabel', { photo: label })}
            onClick={() => draft.remove(photo.key)}
          >
            {t('composer.removePhoto')}
          </Button>
        )}
      </div>
    </li>
  );
}
