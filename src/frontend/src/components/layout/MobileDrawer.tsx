import { MenuIcon } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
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

type MobileDrawerProps = {
  isAdmin: boolean;
  account: ReactNode;
};

/** The menu button and the drawer it opens, below the Desktop class (LAY-03). */
export function MobileDrawer({ isAdmin, account }: MobileDrawerProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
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
        ref={drawer}
        // Radix skips links, so on its own it would put the focus on "Đăng xuất"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          drawer.current?.focus();
        }}
        closeLabel={t('nav.closeMenu')}
        aria-describedby={undefined}
        className="gap-6 px-4 py-6"
      >
        <SheetTitle className="sr-only">{t('nav.drawer')}</SheetTitle>
        {/* With large text on a phone, the brand goes below the close button and leaves out its picture. */}
        <div className="@container/menu">
          <div className="pr-10 @max-[11rem]/menu:pt-8 @max-[11rem]/menu:pr-0">
            <Brand hasTagline narrowsIn="menu" />
          </div>
        </div>
        <nav aria-label={t('nav.drawer')}>
          <NavList layout="rows" isAdmin={isAdmin} onNavigate={close} />
        </nav>
        <div className="mt-auto">{account}</div>
      </SheetContent>
    </Sheet>
  );
}
