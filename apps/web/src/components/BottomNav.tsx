import type { ComponentType } from 'react';

import { Link } from '../app/Link';
import { useAuth } from '../app/auth-context';
import { useRouter } from '../app/router-context';
import { cn } from '../lib/cn';
import { hapticSelection } from '../lib/telegram';
import { HomeIcon, ListIcon, PlusIcon, ShieldIcon, type IconProps } from './icons';

interface NavTab {
  to: string;
  label: string;
  icon: ComponentType<IconProps>;
}

const BASE_TABS: readonly NavTab[] = [
  { to: '/', label: "E'lonlar", icon: HomeIcon },
  { to: '/create', label: "Qo'shish", icon: PlusIcon },
  { to: '/mine', label: "Mening e'lonlarim", icon: ListIcon },
];

const MODERATION_TAB: NavTab = { to: '/moderation', label: 'Moderatsiya', icon: ShieldIcon };

function isTabActive(pathname: string, to: string): boolean {
  if (to === '/') {
    return pathname === '/' || pathname.startsWith('/listings/');
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

/** Fixed bottom tab bar; the moderation tab is rendered for staff only. */
export function BottomNav() {
  const { pathname } = useRouter();
  const { isStaff } = useAuth();
  const tabs: readonly NavTab[] = isStaff ? [...BASE_TABS, MODERATION_TAB] : BASE_TABS;

  return (
    <nav
      aria-label="Asosiy navigatsiya"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-app-border bg-app-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_32px_-20px_rgba(0,0,0,0.45)] backdrop-blur-xl"
    >
      <div
        className={cn(
          'mx-auto grid w-full max-w-lg items-stretch px-2 py-1.5',
          isStaff ? 'grid-cols-4' : 'grid-cols-3',
        )}
      >
        {tabs.map((tab) => {
          const active = isTabActive(pathname, tab.to);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (!active) {
                  hapticSelection();
                }
              }}
              className={cn(
                'group flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-center transition active:scale-95',
                active ? 'text-app-link' : 'text-app-hint hover:text-app-text',
              )}
            >
              <span
                className={cn(
                  'flex h-7 min-w-12 items-center justify-center rounded-full px-3 transition',
                  active ? 'bg-app-success-bg text-app-success-fg' : 'group-hover:bg-app-surface-2',
                )}
              >
                <Icon className="size-[22px]" />
              </span>
              <span
                className={cn(
                  'max-w-full text-[10.5px] leading-[1.15] tracking-tight',
                  active ? 'font-bold' : 'font-medium',
                )}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
