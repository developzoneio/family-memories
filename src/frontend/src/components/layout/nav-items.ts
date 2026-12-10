import {
  ClockIcon,
  FolderIcon,
  HouseIcon,
  type LucideIcon,
  UsersIcon,
} from 'lucide-react';

type NavItemBase = {
  labelKey: 'nav.home' | 'nav.albums' | 'nav.timeline' | 'nav.members';
  icon: LucideIcon;
};

/** A section without a route is a placeholder: disabled and labeled as coming soon (SHL-03). */
export type NavItem = NavItemBase &
  ({ isPlaceholder: false; route: string } | { isPlaceholder: true });

// The one list behind the sidebar, the bottom tab bar and the drawer (STR-03, NAV-06).
export const navItems: readonly NavItem[] = [
  { labelKey: 'nav.home', icon: HouseIcon, isPlaceholder: false, route: '/' },
  { labelKey: 'nav.albums', icon: FolderIcon, isPlaceholder: true },
  { labelKey: 'nav.timeline', icon: ClockIcon, isPlaceholder: true },
  { labelKey: 'nav.members', icon: UsersIcon, isPlaceholder: true },
];
