import { CircleCheckIcon, CloudOffIcon, LoaderCircleIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useApiStatus } from './use-api-status';

const ICONS = {
  checking: LoaderCircleIcon,
  available: CircleCheckIcon,
  unavailable: CloudOffIcon,
};

export function ApiStatus() {
  const { t } = useTranslation();
  const status = useApiStatus();
  const Icon = ICONS[status];

  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {t(`apiStatus.${status}`)}
    </p>
  );
}
