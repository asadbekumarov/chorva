import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';

import { useRouter } from './router-context';

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  replace?: boolean;
  children: ReactNode;
}

const EXTERNAL_HREF = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/** Anchor that performs client-side navigation for app routes and stays native for external URLs. */
export function Link({ to, replace = false, onClick, children, ...rest }: LinkProps) {
  const router = useRouter();
  const isExternal = EXTERNAL_HREF.test(to);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || isExternal) {
      return;
    }
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      rest.target === '_blank'
    ) {
      return;
    }
    event.preventDefault();
    router.navigate(to, { replace });
  };

  return (
    <a href={to} {...rest} onClick={handleClick}>
      {children}
    </a>
  );
}
