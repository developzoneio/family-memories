import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { parseMonth } from './timeline-dates';
import { TimelineBar } from './TimelineBar';
import { TimelineList } from './TimelineList';

/** "Dòng thời gian" at `/timeline`, and `/timeline?month=2025-02` from that month back (plan §7). */
export function TimelinePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const raw = params.get('month');
  const month = parseMonth(raw);
  const isInvalid = raw !== null && month === null;
  const [isEmpty, setIsEmpty] = useState(false);

  // A month that is not one shows the newest photos, and the address says so
  useEffect(() => {
    if (isInvalid) {
      void navigate('/timeline', { replace: true });
    }
  }, [isInvalid, navigate]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('timeline.title')}</h1>
      {isEmpty === false && <TimelineBar month={month} />}
      {/* A list of its own for each month, so that going back finds each as it was */}
      <TimelineList
        key={month ?? 'latest'}
        month={month}
        onEmptyChange={setIsEmpty}
      />
    </div>
  );
}
