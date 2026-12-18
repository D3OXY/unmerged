import { useEffect } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { navigate, withPeek } from '@/lib/navigation';
import { peekAt } from '@/lib/routes';
import { homeQueries } from '@/pages/home/queries';
import { toast } from '@/ui/toast';
import { prefetchPr } from './query';

// PRs approved, sent back or merged since this page loaded. The cached review queue can still list them.
const done = new Set<string>();

// The rows of the list on screen (their URLs, in list order), while it shows: see `useListRows`.
let listRows: readonly string[] = [];

/**
 * Publishes a list's rows while it shows, so that finishing a review in its side panel offers the next row of that
 * list, in the panel. The side panel sits beside the list, not inside it, so it can't get them another way.
 */
export function useListRows(urls: readonly string[]) {
  useEffect(() => {
    listRows = urls;
    return () => {
      if (listRows === urls) listRows = [];
    };
  }, [urls]);
}

/** The row after `url` in `rows` that isn't in `skip`; undefined when `url` isn't a row or no row follows. */
export function nextRow(rows: readonly string[], url: string, skip: ReadonlySet<string>) {
  const at = rows.indexOf(url);
  return at === -1 ? undefined : rows.slice(at + 1).find((row) => !skip.has(row));
}

/**
 * Toasts `message` after the viewer is done with the PR at `url` (approved, requested changes, merged), with an
 * action to the next one, already prefetched. In a list's side panel that is the list's next row, opened in the
 * panel; elsewhere, the next PR waiting on their review in Home's "review requested" search (from cache when there
 * is one), opened as a page.
 */
export async function toastNextReview(client: QueryClient, message: string, url: string) {
  done.add(url);
  const queue = homeQueries.reviewRequested();
  if (new URL(location.href).searchParams.has('peek') && listRows.includes(url)) {
    const next = nextRow(listRows, url, done);
    const peek = next ? peekAt(new URL(next)) : undefined;
    client.invalidateQueries({ queryKey: queue.queryKey });
    if (!next || !peek) return toast.success(message);
    if (peek.kind === 'pr') prefetchPr(client, peek.owner, peek.repo, peek.number, 'conversation');
    return toast.success(message, { label: `Next: #${peek.number}`, run: () => navigate(withPeek(location.href, new URL(next).pathname)) });
  }
  const next = (await client.ensureQueryData(queue).catch(() => null))?.nodes.find((pr) => !done.has(pr.url));
  client.invalidateQueries({ queryKey: queue.queryKey });
  if (!next) return toast.success(message);
  const [owner = '', repo = ''] = next.repository.nameWithOwner.split('/');
  prefetchPr(client, owner, repo, next.number, 'conversation');
  toast.success(message, { label: `Next review: #${next.number}`, run: () => navigate(next.url) });
}
