import { QueryClient, type QueryKey } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { gqlBatch } from '@/github/batch';
import { matchRoute } from '@/lib/routes';
import { issueSplitItem, nestIssuesItem, repoOverviewItem } from '@/lib/settings';
import { runJobsQuery, runsQuery, workflowJobsQuery } from '@/pages/actions/query';
import { branchIndexQuery } from '@/pages/branches/query';
import { issueQuery, issueTimelineQuery } from '@/pages/issue/query';
import { prFilesQuery, prMergeQuery, prQuery, prReviewQuery, prTimelineQuery, prViewedQuery } from '@/pages/pr/query';
import { categoriesQuery, discussionQuery, discussionsQuery } from '@/pages/discussions/query';
import { labelsQuery, milestonesQuery } from '@/pages/labels/query';
import { profileReposQuery } from '@/pages/profile/queries';
import { releasesQuery, tagsQuery } from '@/pages/releases/query';
import { codeSearchQuery, repoSearchQuery, workSearchQuery } from '@/pages/search/queries';
import { defaultQuery, issueFamilyQuery, prefetchWorkList, repoListQuery, workDetailsQuery, workListQuery, workQueryOf, type ListPage } from '@/pages/work/queries';
import { StatsPending, STATS_RETRY } from '@/pages/repo/pulse';
import { DEFAULT_REVISION, repoAboutQuery, repoBlameQuery, repoContentQuery, repoHeadCommitQuery, repoQuery, repoReadmeQuery, repoResolveQuery } from '@/pages/repo/query';
import { earlyClient, prefetchRoute, prefetchVisibleRows, rowsToPrefetch, type PrefetchDepth } from './prefetch';

// List rows fetch their first paints in one request.
vi.mock('@/github/batch', () => ({ gqlBatch: vi.fn() }));

/** The list keys `prefetchRoute` starts for `href`, without fetching anything. */
function prefetchedListKeys(href: string) {
  const client = new QueryClient();
  const keys: QueryKey[] = [];
  vi.spyOn(client, 'prefetchQuery').mockResolvedValue();
  vi.spyOn(client, 'prefetchInfiniteQuery').mockImplementation(async (options) => void keys.push(options.queryKey));
  // Pull request and issue lists fetch theirs, to start the details after; an empty list has none.
  vi.spyOn(client, 'fetchInfiniteQuery').mockImplementation(async (options) => (keys.push(options.queryKey), { pages: [], pageParams: [] }));
  const url = new URL(href);
  const route = matchRoute(url);
  if (!route) throw new Error(`no route for ${href}`);
  prefetchRoute(client, route, url);
  return keys;
}

/** The pull request or issue list `prefetchRoute` starts for `href`, once it starts: an issue list reads its settings first. */
function prefetchedWorkList(href: string) {
  const client = new QueryClient();
  vi.spyOn(client, 'prefetchQuery').mockResolvedValue();
  const started = new Promise<QueryKey>((resolve) => {
    vi.spyOn(client, 'fetchInfiniteQuery').mockImplementation(async (options) => (resolve(options.queryKey), { pages: [], pageParams: [] }));
  });
  const url = new URL(href);
  const route = matchRoute(url);
  if (!route) throw new Error(`no route for ${href}`);
  prefetchRoute(client, route, url);
  return started;
}

// The page retries what failed; the background's copy of a request would only double its retries.
describe('earlyClient', () => {
  it('does not retry, also a query that sets its own retries', async () => {
    const queryFn = vi.fn(async () => {
      throw new StatsPending('GitHub is still counting');
    });
    await earlyClient().prefetchQuery({ queryKey: ['stats'], queryFn, ...STATS_RETRY });
    expect(queryFn).toHaveBeenCalledOnce();
  });
});

// Each list page passes its bare-URL fallback (and repo) to `WorkList`; prefetch must land on the same key.
describe('prefetchRoute for lists', () => {
  beforeEach(() => fakeBrowser.reset());

  it.each<[string, string, string?]>([
    ['https://github.com/pulls/assigned', defaultQuery('pr', 'assigned')],
    ['https://github.com/issues?q=is:issue+label:bug', defaultQuery('issue', 'created')],
    ['https://github.com/Owner/Repo/pulls', repoListQuery('pulls'), 'Owner/Repo'],
    ['https://github.com/Owner/Repo/issues?q=is:issue+is:closed', repoListQuery('issues'), 'Owner/Repo'],
  ])('starts the page’s list for %s', async (href, fallback, repo) => {
    expect(await prefetchedWorkList(href)).toEqual(workListQuery(workQueryOf(new URL(href), fallback), repo).queryKey);
  });

  it('prefetches starred repositories separately from owned repositories', () => {
    const stars = profileReposQuery('D3OXY', 'stars').queryKey;
    expect(prefetchedListKeys('https://github.com/d3oxy?tab=stars&language=go')).toEqual([stars]);
    expect(stars).not.toEqual(profileReposQuery('D3OXY').queryKey);
  });

  it('starts the nested list when Nest sub-issues is on', async () => {
    await nestIssuesItem.setValue(true);
    expect(await prefetchedWorkList('https://github.com/o/r/issues')).toEqual(workListQuery(repoListQuery('issues'), 'o/r', true).queryKey);
  });
});

// The table's details start once its results are in, as the requests the page makes for them.
describe('prefetchRoute for list tables', () => {
  const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `ID_${i}` }));

  /** A client whose list fetch returns `nodes`, the details keys it prefetches, and a promise for when both chunks start. */
  function listClient() {
    const client = new QueryClient();
    const page = { results: { issueCount: 12, pageInfo: { hasNextPage: false, endCursor: null }, nodes } } as unknown as ListPage;
    vi.spyOn(client, 'fetchInfiniteQuery').mockResolvedValue({ pages: [page], pageParams: [null] });
    const details: QueryKey[] = [];
    const started = new Promise<void>((resolve) =>
      vi.spyOn(client, 'prefetchQuery').mockImplementation(async ({ queryKey }) => {
        if (queryKey[0] === 'work-details' && details.push(queryKey) === 2) resolve();
      }),
    );
    return { client, details, started };
  }

  beforeEach(() => fakeBrowser.reset());

  it.each(['https://github.com/o/r/pulls', 'https://github.com/o/r/issues'])('starts the details of the results for %s', async (href) => {
    const { client, details, started } = listClient();
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url);
    await started;
    expect(details).toEqual([
      workDetailsQuery(nodes.slice(0, 10).map((n) => n.id)).queryKey,
      workDetailsQuery(nodes.slice(10).map((n) => n.id)).queryKey,
    ]);
  });

  it('starts the families and no details for a nested issue list', async () => {
    await nestIssuesItem.setValue(true);
    const client = new QueryClient();
    const nodes = [
      { __typename: 'Issue', id: 'A', parent: { id: 'P' }, subIssues: { totalCount: 0 } },
      { __typename: 'Issue', id: 'B', parent: null, subIssues: { totalCount: 2 } },
      { __typename: 'Issue', id: 'C', parent: null, subIssues: { totalCount: 0 } },
    ];
    const page = { results: { issueCount: 3, pageInfo: { hasNextPage: false, endCursor: null }, nodes } } as unknown as ListPage;
    vi.spyOn(client, 'fetchInfiniteQuery').mockResolvedValue({ pages: [page], pageParams: [null] });
    const keys: QueryKey[] = [];
    vi.spyOn(client, 'prefetchQuery').mockImplementation(async ({ queryKey }) => void keys.push(queryKey));
    await prefetchWorkList(client, 'issue', repoListQuery('issues'), 'o/r');
    expect(keys.filter((key) => key[0] !== 'work-count')).toEqual([issueFamilyQuery('P').queryKey, issueFamilyQuery('B').queryKey]);
  });

  it('starts no details for a split issue list', async () => {
    await issueSplitItem.setValue(true);
    const { client, details } = listClient();
    await prefetchWorkList(client, 'issue', repoListQuery('issues'), 'o/r');
    expect(details).toEqual([]);
  });
});

// The search page builds its results query from the route; prefetch must land on the same key.
describe('prefetchRoute for search', () => {
  it.each<[string, QueryKey]>([
    ['https://github.com/search?q=hooks&type=repositories&s=stars&o=desc', repoSearchQuery('hooks', 'stars-desc').queryKey],
    ['https://github.com/o/r/search?q=useState', codeSearchQuery('repo:o/r useState').queryKey],
    ['https://github.com/search?q=leak&type=issues&s=bogus', workSearchQuery('leak', 'issues', '').queryKey],
  ])('starts the page’s results for %s', (href, key) => {
    expect(prefetchedListKeys(href)).toEqual([key]);
  });
});

// An Overview shows only the latest commit and the root's README, so it starts neither the root's entries nor their commits.
describe('prefetchRoute for a repo root', () => {
  beforeEach(() => fakeBrowser.reset());
  const readme = repoReadmeQuery('o/r', DEFAULT_REVISION, '').queryKey;
  const content = repoContentQuery('o', 'r', DEFAULT_REVISION, '').queryKey;

  /** The keys started for a repo root, once `last` starts. */
  function prefetchedRootUntil(last: QueryKey, depth?: PrefetchDepth) {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    return new Promise<QueryKey[]>((resolve) => {
      const record = (key: QueryKey) => {
        keys.push(key);
        if (JSON.stringify(key) === JSON.stringify(last)) resolve(keys);
      };
      vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => record(options.queryKey));
      vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => (record(options.queryKey), { repository: null }));
      const url = new URL('https://github.com/o/r');
      prefetchRoute(client, matchRoute(url)!, url, depth);
    });
  }

  it('starts the latest commit and the README, and not the entries, with the Overview on', async () => {
    const keys = await prefetchedRootUntil(readme);
    expect(keys).toContainEqual(repoHeadCommitQuery('o', 'r').queryKey);
    expect(keys).not.toContainEqual(content);
  });

  it('starts the entries with the Overview off', async () => {
    await repoOverviewItem.setValue(false);
    expect(await prefetchedRootUntil(content)).toContainEqual(readme);
  });

  it('starts only the repo, the latest commit and the README on a hover', async () => {
    expect(await prefetchedRootUntil(readme, 'first')).toEqual([repoQuery('o', 'r').queryKey, repoHeadCommitQuery('o', 'r').queryKey, readme]);
    expect(await prefetchedRootUntil(readme)).toContainEqual(repoAboutQuery('o', 'r').queryKey);
  });
});

// A hover or keyboard focus often leads to no click: it starts only what the page paints first.
describe('prefetchRoute on a hover', () => {
  it.each([
    ['https://github.com/O/R/pull/7', [prQuery('O', 'R', 7).queryKey]],
    ['https://github.com/O/R/issues/7', [repoQuery('O', 'R').queryKey, issueQuery('O', 'R', 7).queryKey]],
  ])('starts only the first paint of %s', (href, expected) => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    const record = async (options: { queryKey: QueryKey }) => void keys.push(options.queryKey);
    vi.spyOn(client, 'prefetchQuery').mockImplementation(record);
    vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => (record(options), { repository: null }));
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url, 'first');
    expect(keys).toEqual(expected);
  });
});

// The blame page reads the file's text and its blame at the resolved ref; prefetch must start both, on the same keys.
describe('prefetchRoute for a blame', () => {
  it('starts the file and its blame once the ref and path are resolved', async () => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    const blame = new Promise<void>((resolve) =>
      vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => {
        keys.push(options.queryKey);
        if (options.queryKey[0] === 'repo-blame') resolve();
      }),
    );
    vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => (keys.push(options.queryKey), { ref: 'main', path: 'src/a.ts', isTree: false }));
    const url = new URL('https://github.com/o/r/blame/main/src/a.ts');
    prefetchRoute(client, matchRoute(url)!, url);
    await blame;
    expect(keys).toEqual([
      repoQuery('o', 'r').queryKey,
      repoResolveQuery('o', 'r', ['main', 'src', 'a.ts']).queryKey,
      repoContentQuery('o', 'r', 'main', 'src/a.ts').queryKey,
      repoBlameQuery('o', 'r', 'main', 'src/a.ts').queryKey,
    ]);
  });
});

// Discussion pages read their list (by category id) and their thread; prefetch must land on the same keys.
describe('prefetchRoute for discussions', () => {
  function prefetched(href: string, categories: unknown) {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    const record = async (options: { queryKey: QueryKey }) => void keys.push(options.queryKey);
    vi.spyOn(client, 'prefetchQuery').mockImplementation(record);
    vi.spyOn(client, 'prefetchInfiniteQuery').mockImplementation(record);
    const fetched = new Promise<void>((resolve) =>
      vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => (record(options), setTimeout(resolve), categories)),
    );
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url);
    return { keys, fetched };
  }

  it('starts all discussions at once, and a category’s once its id is known', async () => {
    const all = prefetched('https://github.com/o/r/discussions', []);
    await all.fetched;
    expect(all.keys).toEqual([repoQuery('o', 'r').queryKey, discussionsQuery('o', 'r', null).queryKey, categoriesQuery('o', 'r').queryKey]);
    const one = prefetched('https://github.com/o/r/discussions/categories/q-a', [{ id: 'C1', slug: 'q-a' }]);
    await one.fetched;
    expect(one.keys).toEqual([repoQuery('o', 'r').queryKey, categoriesQuery('o', 'r').queryKey, discussionsQuery('o', 'r', 'C1').queryKey]);
  });

  it('starts a thread', () => {
    expect(prefetched('https://github.com/o/r/discussions/7', null).keys).toEqual([repoQuery('o', 'r').queryKey, discussionQuery('o', 'r', 7).queryKey]);
  });
});

// The labels page reads its search from ?q=, and milestones their state from the route; prefetch must land on the same keys.
describe('prefetchRoute for labels and milestones', () => {
  it.each([
    ['https://github.com/o/r/labels?q=bug', labelsQuery('o', 'r', 'bug').queryKey],
    ['https://github.com/o/r/milestones?state=closed', milestonesQuery('o', 'r', 'closed').queryKey],
    ['https://github.com/o/r/milestones', milestonesQuery('o', 'r', 'open').queryKey],
  ])('starts the page’s list for %s', (href, key) => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => void keys.push(options.queryKey));
    vi.spyOn(client, 'prefetchInfiniteQuery').mockImplementation(async (options) => void keys.push(options.queryKey));
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url);
    expect(keys).toEqual([repoQuery('o', 'r').queryKey, key]);
  });
});

// Every branches tab sorts and filters one index of the repo's branches, so each starts the same query.
describe('prefetchRoute for branches', () => {
  it.each(['https://github.com/O/R/branches', 'https://github.com/o/r/branches/stale?query=fix'])('starts the branch index for %s', (href) => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => void keys.push(options.queryKey));
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url);
    expect(keys).toContainEqual(branchIndexQuery('o', 'r').queryKey);
  });
});

// The Actions page builds its runs query from the route and `?query=`; prefetch must land on the same key, and
// skip runs it can't ask for yet (a dynamic workflow's id) or at all (words the API can't filter by).
describe('prefetchRoute for Actions', () => {
  it.each<[string, QueryKey[]]>([
    ['https://github.com/O/R/actions', [runsQuery('o', 'r', undefined, {}).queryKey]],
    ['https://github.com/o/r/actions/workflows/ci.yml?query=is:failure+branch:main', [runsQuery('o', 'r', 'ci.yml', { status: 'failure', branch: 'main' }).queryKey]],
    ['https://github.com/o/r/actions/workflows/pages/pages-build-deployment', []],
    ['https://github.com/o/r/actions?query=flaky', []],
  ])('starts the page’s runs for %s', (href, keys) => {
    expect(prefetchedListKeys(href)).toEqual(keys);
  });
});

// Releases and tags share a page, each tab with its own list.
describe('prefetchRoute for releases', () => {
  it.each<[string, QueryKey]>([
    ['https://github.com/O/R/releases', releasesQuery('o', 'r').queryKey],
    ['https://github.com/o/r/tags', tagsQuery('o', 'r').queryKey],
  ])('starts the page’s list for %s', (href, key) => {
    expect(prefetchedListKeys(href)).toEqual([key]);
  });
});

// A pull request starts all its parts; Files changed also starts the viewed marks, and the patches at the head
// commit that the first part brings.
describe('prefetchRoute for Files changed', () => {
  it('starts the page’s parts, viewed marks and patches', async () => {
    const client = new QueryClient();
    const head = { number: 7, headRefOid: 'abc', changedFiles: 3 };
    const fetched: QueryKey[] = [];
    vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => {
      fetched.push(options.queryKey);
      return { repository: { pullRequest: head } };
    });
    const keys: QueryKey[] = [];
    const files = new Promise<QueryKey>((resolve) =>
      vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => {
        keys.push(options.queryKey);
        if (options.queryKey[0] === 'pr-files') resolve(options.queryKey);
      }),
    );
    const url = new URL('https://github.com/O/R/pull/7/files');
    prefetchRoute(client, matchRoute(url)!, url);
    expect(await files).toEqual(prFilesQuery('O', 'R', head).queryKey);
    expect(fetched).toEqual([prQuery('O', 'R', 7).queryKey]);
    expect(keys).toEqual([
      prMergeQuery('O', 'R', 7).queryKey,
      prReviewQuery('O', 'R', 7).queryKey,
      prTimelineQuery('O', 'R', 7).queryKey,
      prViewedQuery('O', 'R', 7).queryKey,
      prFilesQuery('O', 'R', head).queryKey,
    ]);
  });
});

// A run page draws its graph from the workflow file that the run names, at the run's commit.
describe('prefetchRoute for a workflow run', () => {
  it('starts the run, its jobs and its workflow file', async () => {
    const client = new QueryClient();
    vi.spyOn(client, 'fetchQuery').mockResolvedValue({ path: '.github/workflows/ci.yml', head_sha: 'abc' });
    const keys: QueryKey[] = [];
    const workflow = new Promise<QueryKey>((resolve) =>
      vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => {
        keys.push(options.queryKey);
        if (options.queryKey[0] === 'workflow-jobs') resolve(options.queryKey);
      }),
    );
    const url = new URL('https://github.com/O/R/actions/runs/9');
    prefetchRoute(client, matchRoute(url)!, url);
    expect(await workflow).toEqual(workflowJobsQuery('O', 'R', '.github/workflows/ci.yml', 'abc').queryKey);
    expect(keys).toEqual([runJobsQuery('O', 'R', 9).queryKey, workflowJobsQuery('O', 'R', '.github/workflows/ci.yml', 'abc').queryKey]);
  });
});

// The issue page reads the issue and its timeline from two queries; prefetch must start both, on the same keys.
describe('prefetchRoute for an issue', () => {
  it('starts the page’s issue and timeline', () => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    vi.spyOn(client, 'prefetchQuery').mockImplementation(async (options) => void keys.push(options.queryKey));
    const url = new URL('https://github.com/O/R/issues/7');
    prefetchRoute(client, matchRoute(url)!, url);
    expect(keys).toEqual(expect.arrayContaining([issueQuery('O', 'R', 7).queryKey, issueTimelineQuery('O', 'R', 7).queryKey]));
  });
});

const rowsOf = (...hrefs: string[]) => hrefs.map((href) => ({ href }));
const prRows = (from: number, to: number) => rowsOf(...Array.from({ length: to - from + 1 }, (_, i) => `https://github.com/o/r/pull/${from + i}`));
const picked = (client: QueryClient, rows: { href: string }[]) => rowsToPrefetch(client, rows).map(({ query }) => query.queryKey);

// A row's prefetch is the first query its page asks for, so opening it finds that query in the cache.
describe('rowsToPrefetch', () => {
  it.each(['https://github.com/O/R/pull/7', 'https://github.com/o/r/issues/7'])('picks a query that prefetchRoute starts for %s', (href) => {
    const client = new QueryClient();
    const keys: QueryKey[] = [];
    const record = async (options: { queryKey: QueryKey }) => void keys.push(options.queryKey);
    vi.spyOn(client, 'prefetchQuery').mockImplementation(record);
    vi.spyOn(client, 'fetchQuery').mockImplementation(async (options) => (record(options), { repository: null }));
    const url = new URL(href);
    prefetchRoute(client, matchRoute(url)!, url);
    const [key] = picked(client, rowsOf(href));
    expect(keys).toContainEqual(key);
  });

  it('picks pull requests and issues once each, at most 10', () => {
    const rows = rowsOf(
      'https://github.com/o/r',
      'https://example.com/o/r/pull/1',
      'https://github.com/o/r/pull/1',
      'https://github.com/o/r/pull/1/files',
      'https://github.com/o/r/issues/2',
    );
    expect(picked(new QueryClient(), [...rows, ...prRows(3, 20)])).toEqual([
      prQuery('o', 'r', 1).queryKey,
      issueQuery('o', 'r', 2).queryKey,
      ...[3, 4, 5, 6, 7, 8, 9, 10].map((n) => prQuery('o', 'r', n).queryKey),
    ]);
  });

  it('skips what was fetched in the last minutes or is under way, not older results', () => {
    const client = new QueryClient();
    client.setQueryData(prQuery('o', 'r', 1).queryKey, { repository: null });
    client.setQueryData(prQuery('o', 'r', 2).queryKey, { repository: null }, { updatedAt: Date.now() - 10 * 60_000 });
    client.prefetchQuery({ queryKey: prQuery('o', 'r', 3).queryKey, queryFn: () => new Promise<never>(() => {}) });
    expect(picked(client, prRows(1, 4))).toEqual([prQuery('o', 'r', 2).queryKey, prQuery('o', 'r', 4).queryKey]);
  });
});

describe('prefetchVisibleRows', () => {
  let report: (entries: { target: Element; isIntersecting: boolean }[]) => void;
  /** The batches still open, oldest first. */
  const pending: { resolve: (answers: Record<string, unknown>[]) => void; reject: (error: Error) => void }[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => setTimeout(callback));
    vi.stubGlobal('cancelIdleCallback', (id: number) => clearTimeout(id));
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(any-hover: hover)' }));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(async () => {
    // A batch left open would keep its rows from the next test's batches.
    for (const { reject } of pending.splice(0)) reject(new Error('test over'));
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'connection');
  });

  /** A list of pull request rows; `show` reports which are on screen, as a scroll would. Each batch stays open until `answer`. */
  function list(count: number) {
    const element = document.createElement('div');
    element.innerHTML = prRows(1, count).map(({ href }) => `<a data-row href="${href}"></a>`).join('');
    const rows = [...element.children];
    const client = new QueryClient();
    /** The pull request numbers of each batch, in order. */
    const batches: number[][] = [];
    vi.mocked(gqlBatch).mockReset().mockImplementation((requests) => {
      batches.push(requests.map(({ variables }) => variables.number as number));
      return new Promise((resolve, reject) => pending.push({ resolve, reject }));
    });
    const stop = prefetchVisibleRows(client, element);
    return {
      client,
      batches,
      stop,
      show: (from: number, to: number) => report(rows.map((target, i) => ({ target, isIntersecting: i + 1 >= from && i + 1 <= to }))),
      /** Answers the oldest batch open with one result per row, numbered as its pull request. */
      answer: async () => {
        const numbers = batches[batches.length - pending.length]!;
        pending.shift()!.resolve(numbers.map((number) => ({ repository: { pullRequest: { number } } })));
        await vi.advanceTimersByTimeAsync(0);
      },
    };
  }

  it('fetches up to 10 rows in one request once the rows on screen settle', async () => {
    const { batches, show } = list(30);
    show(1, 20);
    await vi.advanceTimersByTimeAsync(399);
    expect(batches).toEqual([]);
    // The settle, then the idle callback.
    await vi.advanceTimersByTimeAsync(10);
    expect(batches).toEqual([[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]]);
  });

  it('waits while the rows move, and takes the rows on screen once they settle', async () => {
    const { batches, show } = list(30);
    show(1, 20);
    await vi.advanceTimersByTimeAsync(300);
    show(11, 30);
    await vi.advanceTimersByTimeAsync(300);
    expect(batches).toEqual([]);
    await vi.advanceTimersByTimeAsync(110);
    expect(batches).toEqual([[11, 12, 13, 14, 15, 16, 17, 18, 19, 20]]);
  });

  it('keeps each answer under its row’s own query, unless the row’s page fetched for itself meanwhile', async () => {
    const { client, show, answer } = list(2);
    show(1, 2);
    await vi.advanceTimersByTimeAsync(410);
    client.setQueryData(prQuery('o', 'r', 2).queryKey, { repository: null });
    await answer();
    expect(client.getQueryData(prQuery('o', 'r', 1).queryKey)).toEqual({ repository: { pullRequest: { number: 1 } } });
    expect(client.getQueryData(prQuery('o', 'r', 2).queryKey)).toEqual({ repository: null });
  });

  it('does not ask again for rows a request is fetching', async () => {
    const { batches, show, answer } = list(4);
    show(1, 2);
    await vi.advanceTimersByTimeAsync(410);
    show(1, 4);
    await vi.advanceTimersByTimeAsync(410);
    expect(batches).toEqual([[1, 2], [3, 4]]);
    await answer();
  });

  it('stops when the list goes away', async () => {
    const { batches, show, stop } = list(5);
    show(1, 5);
    stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(batches).toEqual([]);
  });

  it.each([
    ['a touch-only device', () => vi.stubGlobal('matchMedia', () => ({ matches: false }))],
    ['Save-Data', () => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })],
    ['a slow connection', () => Object.defineProperty(navigator, 'connection', { value: { effectiveType: '3g' }, configurable: true })],
  ])('does nothing on %s', async (_, set) => {
    set();
    const { batches, show } = list(5);
    show(1, 5);
    await vi.advanceTimersByTimeAsync(1000);
    expect(batches).toEqual([]);
  });
});
