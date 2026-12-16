import { flushSync } from 'react-dom';
import { navigate, withPeek } from '@/lib/navigation';

let active: ViewTransition | undefined;

const page = (href: string) => withPeek(href, null).split('#', 1)[0];

/** Only pointer clicks between owned pages opt in. Keep side panels and jumps within a page instant. */
export function followLink(href: string, transition: boolean) {
  active?.skipTransition();
  active = undefined;
  if (!transition || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return navigate(href);
  }

  const from = location.href;
  if (page(href) === page(from)) return navigate(href);

  const next = document.startViewTransition(() => {
    // Skipping a transition still runs its callback. A later click or Back may have won by then.
    if (active !== next || location.href !== from) return;
    // Capture the new page after React commits, without waiting for its requests.
    flushSync(() => navigate(href));
  });
  active = next;
  return next.finished.finally(() => {
    if (active === next) active = undefined;
  });
}
