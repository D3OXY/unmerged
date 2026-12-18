import { hashKey, QueryClient, type QueryKey } from '@tanstack/react-query';
import { gqlBatch, type GqlRequest } from '@/github/batch';
import { achievementsQuery } from '@/github/achievements';
import { prefetchActions, prefetchRun } from '@/pages/actions/query';
import { prefetchBranches } from '@/pages/branches/query';
import { matchRoute, type Route } from '@/lib/routes';
import { prefetchCommit } from '@/pages/commit/query';
import { prefetchCompare } from '@/pages/compare/query';
import { contributorsQuery } from '@/pages/contributors/query';
import { prefetchHome } from '@/pages/home/queries';
import { newIssueQuery } from '@/pages/issue/newIssue';
import { ISSUE_QUERY, issueQuery, issueTimelineQuery } from '@/pages/issue/query';
import { notificationsQuery, viewOf } from '@/pages/notifications/queries';
import { orgPeopleQuery, orgQuery, orgReadmeQuery, orgWorkQuery, viewerOrgsQuery } from '@/pages/org/queries';
import { PR_HEAD_QUERY, prefetchPr, prQuery } from '@/pages/pr/query';
import { prefetchDiscussions } from '@/pages/discussions/query';
import { prefetchLabels } from '@/pages/labels/query';
import { prefetchReleases } from '@/pages/releases/query';
import {
  followsQuery,
  profileActivityQuery,
  profileHeadQuery,
  profileReadmeQuery,
  profileReposQuery,
  profileUserQuery,
  profileWorkQuery,
} from '@/pages/profile/queries';
import { prefetchRepo, repoQuery } from '@/pages/repo/query';
import { prefetchSearch } from '@/pages/search/queries';
import { defaultQuery, prefetchWorkList, repoListQuery, workQueryOf, workTabCountQueries } from '@/pages/work/queries';

/**
 * How much of a page to prefetch. `all` when it opens or is about to (page load, a press on a link to it). `first`
 * on a hover or keyboard focus, which often leads to no click: only what the page paints first. A press brings the
 * rest about 100 ms before the click. Pages whose first paint is all they ask for prefetch the same for both.
 */
export type PrefetchDepth = 'first' | 'all';

/**
 * Starts the requests a page makes when it opens, so they're under way (or done) by the time it renders:
 * at page load, before React and our styles are ready, and when a link to the page is hovered or pressed.
 * These are the pages' own query options, so nothing is fetched twice and fresh data isn't refetched.
 */
export function prefetchRoute(client: QueryClient, route: Route, url: URL, depth: PrefetchDepth = 'all') {
  // A list's side panel loads with it.
  if ((route.kind === 'work' || route.kind === 'repo') && route.peek) prefetchRoute(client, route.peek, url, depth);
  switch (route.kind) {
    case 'home':
      prefetchHome(client);
      return;
    case 'profile': {
      const { login, tab } = route;
      client.prefetchQuery(achievementsQuery(login));
      if (tab === 'overview') {
        // A login is only known to be an organization once `user` comes back null; its page's requests start then.
        const user = profileUserQuery(login);
        client.prefetchQuery(user).then(() => {
          if (client.getQueryData(user.queryKey) !== null) return;
          client.prefetchQuery(orgQuery(login));
          client.prefetchQuery(orgWorkQuery(login));
          client.prefetchQuery(orgReadmeQuery(login));
        });
        client.prefetchQuery(profileWorkQuery(login));
        client.prefetchQuery(profileActivityQuery(login));
        client.prefetchQuery(profileReadmeQuery(login));
        return;
      }
      client.prefetchQuery(profileHeadQuery(login));
      if (tab === 'repositories' || tab === 'stars') client.prefetchInfiniteQuery(profileReposQuery(login, tab));
      if (tab === 'followers' || tab === 'following') client.prefetchInfiniteQuery(followsQuery(login, tab));
      return;
    }
    case 'org':
      client.prefetchQuery(orgQuery(route.login));
      if (route.tab === 'repositories') client.prefetchInfiniteQuery(profileReposQuery(route.login));
      else client.prefetchInfiniteQuery(orgPeopleQuery(route.login));
      return;
    case 'organizations':
      client.prefetchQuery(viewerOrgsQuery());
      return;
    case 'repo':
      if (route.view === 'issues' || route.view === 'pulls') {
        client.prefetchQuery(repoQuery(route.owner, route.repo));
        prefetchWorkList(client, route.view === 'pulls' ? 'pr' : 'issue', workQueryOf(url, repoListQuery(route.view)), `${route.owner}/${route.repo}`, depth);
      } else prefetchRepo(client, route.owner, route.repo, route.view, route.rest, depth);
      return;
    case 'issue':
      client.prefetchQuery(repoQuery(route.owner, route.repo));
      client.prefetchQuery(issueQuery(route.owner, route.repo, route.number));
      if (depth === 'all') client.prefetchQuery(issueTimelineQuery(route.owner, route.repo, route.number));
      return;
    case 'newIssue':
      client.prefetchQuery(repoQuery(route.owner, route.repo));
      client.prefetchQuery(newIssueQuery(route.owner, route.repo));
      return;
    case 'pr':
      prefetchPr(client, route.owner, route.repo, route.number, route.tab, route.range, depth);
      return;
    case 'commit':
      prefetchCommit(client, route.owner, route.repo, route.sha, route.pr);
      return;
    case 'actions':
      client.prefetchQuery(repoQuery(route.owner, route.repo));
      prefetchActions(client, route.owner, route.repo, route.workflow, url);
      return;
    case 'run':
      prefetchRun(client, route.owner, route.repo, route.runId, route.attempt, route.job);
      return;
    case 'branches':
      prefetchBranches(client, route.owner, route.repo);
      return;
    case 'contributors':
      client.prefetchQuery(repoQuery(route.owner, route.repo));
      client.prefetchQuery(contributorsQuery(route.owner, route.repo));
      return;
    case 'discussions':
    case 'discussion':
      prefetchDiscussions(client, route);
      return;
    case 'labels':
      prefetchLabels(client, route, url);
      return;
    case 'releases':
    case 'release':
      prefetchReleases(client, route);
      return;
    case 'compare':
      prefetchCompare(client, route);
      return;
    case 'work':
      prefetchWorkList(client, route.type, workQueryOf(url, defaultQuery(route.type, route.filter)), undefined, depth);
      if (depth === 'all') for (const count of workTabCountQueries(route.type)) client.prefetchQuery(count);
      return;
    case 'notifications':
      client.prefetchInfiniteQuery(notificationsQuery(viewOf(url)));
      return;
    case 'search':
      prefetchSearch(client, route);
      return;
  }
}

/**
 * The background's client for one page's early requests (see github/early.ts). Nothing stays cached once they
 * end, and none retries, also a query that sets its own retries (`STATS_RETRY`): a page whose request failed
 * makes its own.
 */
export function earlyClient() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const defaulted = client.defaultQueryOptions.bind(client);
  client.defaultQueryOptions = (options) => ({ ...defaulted(options), retry: false });
  return client;
}

/** At most this many rows are prefetched per screen of a list. */
const ROWS_PER_SCREEN = 10;
/** How long a list's rows on screen stay the same (no scrolling) before their prefetch starts. */
const SETTLE_MS = 400;
/** A first paint fetched this recently isn't fetched again. An older one still paints at once; the page refetches it. */
const FRESH_MS = 5 * 60_000;
/** Connections too slow for requests the user may never need (Network Information's `effectiveType`). */
const SLOW = new Set(['slow-2g', '2g', '3g']);

/** First paints that a batch is fetching (their keys' hashes): a batch sets no query's fetch status. */
const batching = new Set<string>();

/**
 * Prefetches the first paint of the pull requests and issues in a list's rows (`a[data-row]` in `list`) while
 * they stay on screen, so opening one is a repeat visit even without a hover. Once the rows on screen have stayed
 * the same for SETTLE_MS and the main thread is idle, one request fetches them all; scrolling before that cancels
 * it. Call it again when the rows change; it returns the cleanup.
 */
export function prefetchVisibleRows(client: QueryClient, list: HTMLElement) {
  const rows = [...list.querySelectorAll<HTMLAnchorElement>('a[data-row]')];
  const onScreen = new Set<Element>();
  let settle: ReturnType<typeof setTimeout> | undefined;
  let idle: number | undefined;

  const start = () => {
    if (document.hidden || !canPrefetch()) return;
    prefetchFirstPaints(client, rowsToPrefetch(client, rows.filter((row) => onScreen.has(row))).map(({ query }) => query));
  };
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) onScreen.add(target);
      else onScreen.delete(target);
    }
    clearTimeout(settle);
    if (idle !== undefined) cancelIdleCallback(idle);
    settle = setTimeout(() => (idle = requestIdleCallback(start, { timeout: 1000 })), SETTLE_MS);
  });
  for (const row of rows) observer.observe(row);
  return () => {
    observer.disconnect();
    clearTimeout(settle);
    if (idle !== undefined) cancelIdleCallback(idle);
  };
}

/**
 * Of a list's rows on screen (top to bottom), the ones whose first paint to prefetch, with its query: links to a
 * pull request or issue that isn't fresh, each once, at most ROWS_PER_SCREEN.
 */
export function rowsToPrefetch<Row extends { href: string }>(client: QueryClient, rows: Row[]) {
  const picked = new Map<string, { row: Row; query: FirstPaint }>();
  for (const row of rows) {
    if (picked.size === ROWS_PER_SCREEN) break;
    const url = new URL(row.href);
    const route = url.origin === 'https://github.com' ? matchRoute(url) : null;
    const query = route && firstPaintQuery(route);
    if (!query) continue;
    const hash = hashKey(query.queryKey);
    if (!picked.has(hash) && !batching.has(hash) && !isFresh(client, query.queryKey)) picked.set(hash, { row, query });
  }
  return [...picked.values()];
}

/** The query a pull request's or issue's page paints first, and the request its own `queryFn` sends. */
type FirstPaint = { queryKey: QueryKey; request: GqlRequest };

/** The first paint of a pull request's or issue's page (see `prefetchRoute`); none for other pages. */
function firstPaintQuery(route: Route): FirstPaint | undefined {
  if (route.kind !== 'pr' && route.kind !== 'issue') return;
  const { owner, repo, number } = route;
  const variables = { owner, repo, number };
  return route.kind === 'pr'
    ? { queryKey: prQuery(owner, repo, number).queryKey, request: { query: PR_HEAD_QUERY, variables } }
    : { queryKey: issueQuery(owner, repo, number).queryKey, request: { query: ISSUE_QUERY, variables } };
}

/**
 * Fetches first paints in one request (GitHub charges one point for it, and it is done sooner than one request
 * each), and keeps each answer under its own query's key. A query that fetched for itself meanwhile keeps its own.
 */
async function prefetchFirstPaints(client: QueryClient, paints: FirstPaint[]) {
  if (!paints.length) return;
  const hashes = paints.map(({ queryKey }) => hashKey(queryKey));
  for (const hash of hashes) batching.add(hash);
  const asked = Date.now();
  try {
    const answers = await gqlBatch(paints.map(({ request }) => request));
    paints.forEach(({ queryKey }, i) => {
      const state = client.getQueryState(queryKey);
      if (state?.fetchStatus === 'fetching' || (state?.dataUpdatedAt ?? 0) > asked) return;
      client.setQueryData(queryKey, answers[i]);
    });
  } catch {
    // A row's page asks again when it opens.
  } finally {
    for (const hash of hashes) batching.delete(hash);
  }
}

/** Whether a query has run within FRESH_MS, or still runs. */
function isFresh(client: QueryClient, queryKey: QueryKey) {
  const state = client.getQueryState(queryKey);
  return !!state && (state.fetchStatus !== 'idle' || Date.now() - Math.max(state.dataUpdatedAt, state.errorUpdatedAt) < FRESH_MS);
}

/** No prefetch on a touch-only device, or on a metered or slow connection: the requests may never pay off. */
function canPrefetch() {
  const connection = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return matchMedia('(any-hover: hover)').matches && !connection?.saveData && !SLOW.has(connection?.effectiveType ?? '');
}
