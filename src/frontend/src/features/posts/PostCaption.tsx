import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

/** A caption as it was typed (NFR-702), cut after six lines with "Xem thêm" (plan §7). */
export function PostCaption({ text }: { text: string }) {
  const { t } = useTranslation();
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isCut, setIsCut] = useState(false);

  // Only the browser knows how many lines the text takes at this width
  useLayoutEffect(() => {
    const element = paragraph.current;
    if (element === null || isOpen) {
      return;
    }

    const measure = () =>
      setIsCut(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, isOpen]);

  return (
    <>
      <p
        ref={paragraph}
        className={cn(
          'whitespace-pre-wrap [overflow-wrap:anywhere]',
          isOpen === false && 'line-clamp-6',
        )}
      >
        {text}
      </p>
      {(isCut || isOpen) && (
        <button
          type="button"
          aria-expanded={isOpen}
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
          onClick={() => setIsOpen((before) => before === false)}
        >
          {isOpen ? t('posts.showLess') : t('posts.showMore')}
        </button>
      )}
    </>
  );
}
