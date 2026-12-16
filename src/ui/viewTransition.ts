import { flushSync } from 'react-dom';

type Transition = 'page' | 'tab' | 'panel' | 'image' | 'settings' | 'theme';

let active: ViewTransition | undefined;

export function motionAllowed() {
  return !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The document captures our shadow root. Only expose the parts involved in this interaction. */
export function viewTransition(kind: Transition | false, update: () => void | Promise<void>) {
  const html = document.documentElement;
  if (active) {
    active.skipTransition();
    active = undefined;
    delete html.dataset.uTransition;
  }
  if (!kind || !document.startViewTransition || !motionAllowed()) return update();

  html.dataset.uTransition = kind;
  const next = document.startViewTransition(() => {
    // Skipping a transition still runs its callback. A later click may have won by then.
    if (active === next) return flushSync(update);
  });
  active = next;
  return next.finished.finally(() => {
    if (active !== next) return;
    active = undefined;
    delete html.dataset.uTransition;
  });
}
