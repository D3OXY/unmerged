import { queryOptions } from '@tanstack/react-query';
import { gql } from '@/github/client';
import { persisted } from '@/lib/persist';

// A stack: pull requests that each build on the one below, through their branches. The PR whose head branch is
// this one's base is below it; PRs whose base branch is this one's head are above it.

/** How many PRs below this one the review part asks for (nested in one request, which still costs 1 point). */
export const STACK_DEPTH = 6;

/** A PR in a stack, and (except at the deepest level asked for) the open PR its base branch comes from. */
export type StackPr = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  baseRefName: string;
  baseRef?: StackBase;
};
/** A base branch, and the open PR it is the head branch of: the PR below in the stack. */
export type StackBase = { associatedPullRequests: { nodes: StackPr[] } } | null;

/** The `baseRef` selection for the review part: the PRs below, `levels` deep. */
export const stackBelow = (levels: number): string =>
  levels === 0 ? '' : `baseRef { associatedPullRequests(states: OPEN, first: 1) { nodes { number title url isDraft baseRefName ${stackBelow(levels - 1)} } } }`;

const ABOVE_QUERY = /* GraphQL */ `
  query PullRequestStackAbove($owner: String!, $repo: String!, $head: String!) {
    repository(owner: $owner, name: $repo) {
      pullRequests(baseRefName: $head, states: OPEN, first: 5, orderBy: { field: CREATED_AT, direction: ASC }) {
        totalCount
        nodes { number title url isDraft }
      }
    }
  }
`;

export type StackAbove = { totalCount: number; nodes: Omit<StackPr, 'baseRefName' | 'baseRef'>[] };

/**
 * The open PRs that build on `head` (their base branch). Not nested in a part: GitHub links a branch only to the
 * PRs it is the head of, so this needs the branch's name, which the first part brings.
 */
export const prStackAboveQuery = (owner: string, repo: string, head: string) =>
  queryOptions({
    queryKey: ['pr-stack-above', owner.toLowerCase(), repo.toLowerCase(), head],
    queryFn: async () => (await gql<{ repository: { pullRequests: StackAbove } | null }>(ABOVE_QUERY, { owner, repo, head })).repository?.pullRequests ?? null,
    staleTime: 5 * 60_000,
    persister: persisted,
  });

/**
 * Whether to ask which PRs build on this one: only for an open PR whose head is a branch of this repository (a
 * fork's branch can't be a base here) and not the default branch (everything builds on that).
 */
export const asksAbove = (pr: { state: string; isCrossRepository: boolean; headRefName: string }, defaultBranch: string | undefined) =>
  pr.state === 'OPEN' && !pr.isCrossRepository && !!defaultBranch && pr.headRefName !== defaultBranch;

/**
 * The stack around a PR, from its base: the PRs below it (bottom first), whether more lie below than were asked
 * for, and the PRs above it. Null when it isn't in a stack. A PR based on the default branch has nothing below.
 */
export function stackOf(pr: { baseRefName: string; baseRef?: StackBase }, defaultBranch: string | undefined, above: StackAbove | null | undefined) {
  const below: StackPr[] = [];
  let base: Pick<StackPr, 'baseRefName' | 'baseRef'> = pr;
  while (base.baseRefName !== defaultBranch) {
    const next = base.baseRef?.associatedPullRequests.nodes[0];
    if (!next) break;
    below.unshift(next);
    base = next;
  }
  // The deepest PR asked for has no `baseRef`: one more may sit under it.
  const more = below.length > 0 && base.baseRef === undefined && base.baseRefName !== defaultBranch;
  const aboveNodes = above?.nodes ?? [];
  if (!below.length && !aboveNodes.length) return null;
  return { below, more, above: aboveNodes, hiddenAbove: (above?.totalCount ?? 0) - aboveNodes.length };
}
