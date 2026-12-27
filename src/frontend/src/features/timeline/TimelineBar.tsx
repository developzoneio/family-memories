import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';

import { MonthDialog } from './MonthDialog';

type TimelineBarProps = {
  /** The month the list starts at, or nothing for the newest photos. */
  month: string | null;
};

/**
 * "Đến tháng…" and "Về mới nhất", which stay at the top while the page scrolls. On a phone and a tablet the header
 * stays as well, and the bar sits below it; the header is 3.5 rem high (`AppShell`).
 */
export function TimelineBar({ month }: TimelineBarProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isPicking, setIsPicking] = useState(false);
  const goToMonth = useRef<HTMLButtonElement>(null);

  function goToLatest() {
    if (month === null) {
      window.scrollTo({ top: 0 });
    } else {
      void navigate('/timeline');
    }
  }

  return (
    <div className="sticky top-14 z-10 -mx-4 flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2 tablet:-mx-6 tablet:px-6 desktop:top-0">
      <Button
        ref={goToMonth}
        type="button"
        variant="outline"
        onClick={() => setIsPicking(true)}
      >
        {t('timeline.goToMonth')}
      </Button>
      <Button type="button" variant="outline" onClick={goToLatest}>
        {t('timeline.latest')}
      </Button>
      {isPicking && (
        <MonthDialog
          onClose={() => setIsPicking(false)}
          onCloseAutoFocus={(event) => {
            // To the button, also after a month was chosen
            event.preventDefault();
            goToMonth.current?.focus();
          }}
          onPick={(picked) => {
            setIsPicking(false);
            void navigate(`/timeline?month=${picked}`);
          }}
        />
      )}
    </div>
  );
}
