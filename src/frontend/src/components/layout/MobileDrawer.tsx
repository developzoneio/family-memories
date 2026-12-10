import { MenuIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

import { Brand } from './Brand';
import { NavList } from './NavList';

/** The menu button and the drawer it opens, below the Desktop class (LAY-03). */
export function MobileDrawer() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  // The drawer locks the page, so it must not stay open when the window grows and the sidebar takes over.
  useEffect(() => {
    if (isOpen === false) {
      return;
    }

    window.addEventListener('resize', close);

    return () => window.removeEventListener('resize', close);
  }, [isOpen]);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('nav.openMenu')}>
          <MenuIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        closeLabel={t('nav.closeMenu')}
        aria-describedby={undefined}
        className="gap-6 px-4 py-6"
      >
        <SheetTitle className="sr-only">{t('nav.drawer')}</SheetTitle>
        <div className="pr-10">
          <Brand hasTagline />
        </div>
        <nav aria-label={t('nav.drawer')}>
          <NavList layout="rows" onNavigate={close} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
