import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { gql } from '@/github/client';
import { persisted } from '@/lib/persist';
import type { Route } from '@/lib/routes';
import { repoQuery } from '@/pages/repo/query';

// A repo's labels and milestones. Neither asks GitHub for counts of their issues: GitHub works those out one by
// one, and on a large repo 20 labels' counts or 8 milestones' took over 10 s (and timed out). Each row links to
// the repo's issue list for it, which has the counts.

const LABELS_QUERY = /* GraphQL */ `
  query RepoLabels($owner: String!, $repo: String!, $q: String, $after: String) {
    repository(owner: $owner, name: $repo) {
      labels(first: 100, after: $after, query: $q, orderBy: { field: NAME, direction: ASC }) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { id name color description }
      }
    }
  }
`;

export type RepoLabel = { id: string; name: string; color: string; description: string | null };
type LabelsPage = { totalCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: RepoLabel[] };

/** The repo's labels by name, 100 a page; `q` searches names and descriptions (GitHub's `?q=`). */
export const labelsQuery = (owner: string, repo: string, q: string) =>
  infiniteQueryOptions({
    queryKey: ['repo-labels-page', owner.toLowerCase(), repo.toLowerCase(), q],
    queryFn: async ({ pageParam }): Promise<LabelsPage> => {
      const data = await gql<{ repository: { labels: LabelsPage } | null }>(LABELS_QUERY, { owner, repo, q: q || null, after: pageParam });
      return data.repository?.labels ?? { totalCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined),
    staleTime: 60_000,
    persister: persisted<LabelsPage>,
  });

const MILESTONES_QUERY = /* GraphQL */ `
  query RepoMilestones($owner: String!, $repo: String!, $states: [MilestoneState!], $order: MilestoneOrder) {
    repository(owner: $owner, name: $repo) {
      milestones(first: 100, states: $states, orderBy: $order) {
        totalCount
        nodes { id number title description dueOn closedAt progressPercentage }
      }
    }
  }
`;

export type Milestone = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  dueOn: string | null;
  closedAt: string | null;
  /** Closed issues and pull requests, of all of them, as GitHub works it out. */
  progressPercentage: number;
};
export type MilestoneState = 'open' | 'closed';

/**
 * The repo's open or closed milestones, the first 100: open ones by due date, the nearest first and those
 * without one last (as GitHub's page); closed ones newest first.
 */
export const milestonesQuery = (owner: string, repo: string, state: MilestoneState) =>
  queryOptions({
    queryKey: ['repo-milestones', owner.toLowerCase(), repo.toLowerCase(), state],
    queryFn: async () => {
      const open = state === 'open';
      const order = open ? { field: 'DUE_DATE', direction: 'ASC' } : { field: 'NUMBER', direction: 'DESC' };
      const data = await gql<{ repository: { milestones: { totalCount: number; nodes: Milestone[] } } | null }>(MILESTONES_QUERY, {
        owner,
        repo,
        states: [open ? 'OPEN' : 'CLOSED'],
        order,
      });
      const milestones = data.repository?.milestones ?? { totalCount: 0, nodes: [] };
      return open ? { ...milestones, nodes: byDueDate(milestones.nodes) } : milestones;
    },
    staleTime: 60_000,
    persister: persisted,
  });

/** Nearest due date first; milestones without one after them, by title. GitHub's API puts those first. */
export const byDueDate = (milestones: Milestone[]) =>
  milestones.toSorted((a, b) => (a.dueOn && b.dueOn ? a.dueOn.localeCompare(b.dueOn) : a.dueOn ? -1 : b.dueOn ? 1 : a.title.localeCompare(b.title)));

/** The repo's issue list for a label or milestone: open issues and pull requests that have it. */
export const issuesWith = (nameWithOwner: string, qualifier: 'label' | 'milestone', name: string, state: MilestoneState = 'open') =>
  `/${nameWithOwner}/issues?q=${encodeURIComponent(`is:${state} ${qualifier}:"${name}"`)}`;

/** What a labels or milestones URL will show, started early (page load, link hover) by src/app/prefetch.ts. */
export function prefetchLabels(client: QueryClient, route: Extract<Route, { kind: 'labels' }>, url: URL) {
  client.prefetchQuery(repoQuery(route.owner, route.repo));
  if (route.tab === 'labels') client.prefetchInfiniteQuery(labelsQuery(route.owner, route.repo, url.searchParams.get('q')?.trim() ?? ''));
  else client.prefetchQuery(milestonesQuery(route.owner, route.repo, route.closed ? 'closed' : 'open'));
}
