import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getPhotoStorage } from '@/api/photos';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
const number = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 });

function formatBytes(bytes: number) {
  const power =
    bytes < 1024
      ? 0
      : Math.min(units.length - 1, Math.floor(Math.log2(bytes) / 10));
  return `${number.format(bytes / 1024 ** power)} ${units[power]}`;
}

/** The management route mounts this only for the Admin. */
export function PhotoStorage() {
  const { t } = useTranslation();
  const storage = useQuery({
    queryKey: ['photos', 'storage'],
    queryFn: ({ signal }) => getPhotoStorage(signal),
  });

  return (
    <section
      className="space-y-3 rounded-card border bg-card p-4"
      aria-labelledby="photo-storage-title"
    >
      <h2 id="photo-storage-title" className="text-lg font-bold">
        {t('storage.title')}
      </h2>
      {storage.isPending && <p role="status">{t('storage.loading')}</p>}
      {storage.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorMessage>{t('storage.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void storage.refetch()}
          >
            {t('photos.retry')}
          </Button>
        </div>
      )}
      {storage.data?.level === 'Stopped' && (
        <ErrorMessage>{t('storage.stopped')}</ErrorMessage>
      )}
      {storage.data?.level === 'Low' && (
        <p role="status" className="font-medium">
          {t('storage.low')}
        </p>
      )}
      {storage.data && (
        <dl className="grid gap-3 tablet:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t('storage.used')}</dt>
            <dd className="text-xl font-bold">
              {formatBytes(
                storage.data.originalsBytes + storage.data.renditionsBytes,
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('storage.free')}</dt>
            <dd className="text-xl font-bold">
              {formatBytes(storage.data.freeBytes)}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
