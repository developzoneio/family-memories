import {
  ClockIcon,
  FolderIcon,
  HouseIcon,
  ImagesIcon,
  type LucideIcon,
  UsersIcon,
} from 'lucide-react';

type NavItemBase = {
  labelKey:
    'nav.home' | 'nav.myPhotos' | 'nav.albums' | 'nav.timeline' | 'nav.members';
  icon: LucideIcon;
  isForAdminOnly: boolean;
};

/** A section without a route is a placeholder: disabled and labeled as coming soon (SHL-03). */
export type NavItem = NavItemBase &
  ({ isPlaceholder: false; route: string } | { isPlaceholder: true });

// The one list behind the sidebar, the bottom tab bar and the drawer (STR-03, NAV-06).
const navItems: readonly NavItem[] = [
  {
    labelKey: 'nav.home',
    icon: HouseIcon,
    isForAdminOnly: false,
    isPlaceholder: false,
    route: '/',
  },
  {
    labelKey: 'nav.myPhotos',
    icon: ImagesIcon,
    isForAdminOnly: false,
    isPlaceholder: false,
    route: '/my-photos',
  },
  {
    labelKey: 'nav.albums',
    icon: FolderIcon,
    isForAdminOnly: false,
    isPlaceholder: true,
  },
  {
    labelKey: 'nav.timeline',
    icon: ClockIcon,
    isForAdminOnly: false,
    isPlaceholder: false,
    route: '/timeline',
  },
  // Members do not see it (SPEC-004 FR-414).
  {
    labelKey: 'nav.members',
    icon: UsersIcon,
    isForAdminOnly: true,
    isPlaceholder: false,
    route: '/admin',
  },
];

/** The entries of the sidebar and the drawer. */
export function getNavItems(isAdmin: boolean): NavItem[] {
  return navItems.filter(
    (item) => item.isForAdminOnly === false || isAdmin === true,
  );
}

/** The four tabs around "+": there is no room for a fifth, so the Admin has "Ảnh của tôi" in the drawer (NAV-04). */
export function getTabItems(isAdmin: boolean): NavItem[] {
  const last = isAdmin === true ? 'nav.members' : 'nav.myPhotos';

  return (['nav.home', 'nav.albums', 'nav.timeline', last] as const).flatMap(
    (key) => navItems.filter(({ labelKey }) => labelKey === key),
  );
}
