import { navigate, withPeek } from '@/lib/navigation';
import { viewTransition } from '@/ui/viewTransition';

const page = (href: string) => withPeek(href, null).split('#', 1)[0];

/** A panel slides only when it opens or closes. Switching rows keeps the list and panel still. */
function linkTransition(from: string, to: string, tab: boolean) {
  if (from === to) return false;
  if (tab) return 'tab';
  if (page(from) !== page(to)) return 'page';
  if (new URL(from).searchParams.has('peek') !== new URL(to).searchParams.has('peek')) return 'panel';
  return false;
}

export function followLink(href: string, transition: boolean, tab = false) {
  const from = location.href;
  return viewTransition(transition && linkTransition(from, href, tab), () => {
    // A history traversal during capture takes precedence over the click.
    if (location.href === from) navigate(href);
  });
}
