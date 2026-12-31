import { useTranslation } from 'react-i18next';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

import { splitMonth } from './timeline-dates';
import { useTimelineMonths } from './use-timeline-months';

type MonthDialogProps = {
  /** Called with a month `yyyy-MM`. */
  onPick: (month: string) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** "Đến tháng…": each year with the months that have photos, as large buttons. */
export function MonthDialog({
  onPick,
  onClose,
  onCloseAutoFocus,
}: MonthDialogProps) {
  const { t } = useTranslation();
  const months = useTimelineMonths();
  const years = groupByYear(months.data ?? []);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        closeLabel={t('timeline.close')}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('timeline.monthsTitle')}</DialogTitle>
        <DialogDescription>{t('timeline.monthsHint')}</DialogDescription>
        {months.isPending && <p role="status">{t('timeline.monthsLoading')}</p>}
        {months.isError && (
          <div className="flex flex-wrap items-center gap-3">
            <ErrorMessage>{t('timeline.monthsFailed')}</ErrorMessage>
            <Button
              type="button"
              variant="outline"
              onClick={() => void months.refetch()}
            >
              {t('timeline.retry')}
            </Button>
          </div>
        )}
        {months.data?.length === 0 && (
          <p className="text-muted-foreground">{t('timeline.monthsEmpty')}</p>
        )}
        {years.map(({ year, months: inYear }) => (
          <section key={year} className="space-y-2">
            <h3 className="text-lg font-semibold">{year}</h3>
            {/* Three columns, or fewer where a month would not fit on one line. */}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(5.25rem,(100%-1rem)/3)),1fr))] gap-2">
              {inYear.map(({ month, number }) => (
                <li key={month}>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-12 w-full px-1"
                    aria-label={t('timeline.monthOptionLabel', {
                      month: number,
                      year,
                    })}
                    onClick={() => onPick(month)}
                  >
                    {t('timeline.monthOption', { month: number })}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}

/** The months as the API lists them, newest first, under their years. */
function groupByYear(months: string[]) {
  const years: { year: number; months: { month: string; number: number }[] }[] =
    [];
  for (const month of months) {
    const { year, month: number } = splitMonth(month);
    let group = years.at(-1);
    if (group?.year !== year) {
      group = { year, months: [] };
      years.push(group);
    }

    group.months.push({ month, number });
  }

  return years;
}
