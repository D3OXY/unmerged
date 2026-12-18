import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { gql } from '@/github/client';
import type { Actor } from '@/github/types';
import { persisted } from '@/lib/persist';
import type { Route } from '@/lib/routes';
import { repoQuery } from '@/pages/repo/query';

const key = (owner: string, repo: string) => [owner.toLowerCase(), repo.toLowerCase()] as const;

const CATEGORIES_QUERY = /* GraphQL */ `
  query DiscussionCategories($owner: String!, $repo: String!) {
    repository(owner: $owner, name: $repo) {
      discussionCategories(first: 25) { nodes { id name slug emojiHTML description isAnswerable } }
    }
  }
`;

export type DiscussionCategory = { id: string; name: string; slug: string; emojiHTML: string; description: string | null; isAnswerable: boolean };

/** The repo's discussion categories, in GitHub's order; null when the repo has no discussions (or none to see). */
export const categoriesQuery = (owner: string, repo: string) =>
  queryOptions({
    queryKey: ['discussion-categories', ...key(owner, repo)],
    queryFn: async () => (await gql<{ repository: { discussionCategories: { nodes: DiscussionCategory[] } } | null }>(CATEGORIES_QUERY, { owner, repo }, true)).repository?.discussionCategories.nodes ?? null,
    staleTime: 10 * 60_000,
    persister: persisted,
  });

const LIST_QUERY = /* GraphQL */ `
  query Discussions($owner: String!, $repo: String!, $category: ID, $after: String) {
    repository(owner: $owner, name: $repo) {
      discussions(first: 25, after: $after, categoryId: $category, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          id number title url createdAt updatedAt upvoteCount isAnswered closed locked
          author { login avatarUrl }
          category { name emojiHTML }
          comments { totalCount }
        }
      }
    }
  }
`;

export type DiscussionRow = {
  id: string;
  number: number;
  title: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  upvoteCount: number;
  /** For a category that takes answers: whether one is chosen. */
  isAnswered: boolean | null;
  closed: boolean;
  locked: boolean;
  author: Actor;
  category: { name: string; emojiHTML: string };
  comments: { totalCount: number };
};
type ListPage = { totalCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: DiscussionRow[] };

/** Discussions, most recently active first, 25 a page; in one category (by id) or all of them (null). */
export const discussionsQuery = (owner: string, repo: string, categoryId: string | null) =>
  infiniteQueryOptions({
    queryKey: ['discussions', ...key(owner, repo), categoryId],
    queryFn: async ({ pageParam }): Promise<ListPage> =>
      (await gql<{ repository: { discussions: ListPage } | null }>(LIST_QUERY, { owner, repo, category: categoryId, after: pageParam })).repository?.discussions ?? {
        totalCount: 0,
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [],
      },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => (page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined),
    staleTime: 30_000,
    persister: persisted<ListPage>,
  });

/** How many comments, and replies to each, a discussion loads; the rest are on GitHub. */
export const COMMENTS = 50;
export const REPLIES = 20;

// The comment fields CommentCard shows, for comments and replies.
const COMMENT = 'id bodyHTML createdAt url isMinimized minimizedReason lastEditedAt authorAssociation author { login avatarUrl }';

const DISCUSSION_QUERY = /* GraphQL */ `
  query Discussion($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      discussion(number: $number) {
        id number title url bodyHTML createdAt lastEditedAt upvoteCount closed locked isAnswered
        author { login avatarUrl }
        category { name slug emojiHTML isAnswerable }
        comments(first: ${COMMENTS}) {
          totalCount
          nodes {
            ${COMMENT} isAnswer upvoteCount
            replies(first: ${REPLIES}) { totalCount nodes { ${COMMENT} } }
          }
        }
      }
    }
  }
`;

type CommentFields = {
  id: string;
  bodyHTML: string;
  createdAt: string;
  url: string;
  isMinimized: boolean;
  minimizedReason: string | null;
  lastEditedAt: string | null;
  author: Actor;
};
export type DiscussionComment = CommentFields & { isAnswer: boolean; upvoteCount: number; replies: { totalCount: number; nodes: CommentFields[] } };
export type Discussion = {
  id: string;
  number: number;
  title: string;
  url: string;
  bodyHTML: string;
  createdAt: string;
  lastEditedAt: string | null;
  upvoteCount: number;
  closed: boolean;
  locked: boolean;
  isAnswered: boolean | null;
  author: Actor;
  category: { name: string; slug: string; emojiHTML: string; isAnswerable: boolean };
  comments: { totalCount: number; nodes: DiscussionComment[] };
};

/** One discussion with its first comments and their first replies; null when there is no such discussion. */
export const discussionQuery = (owner: string, repo: string, number: number) =>
  queryOptions({
    queryKey: ['discussion', ...key(owner, repo), number],
    queryFn: async () => (await gql<{ repository: { discussion: Discussion | null } | null }>(DISCUSSION_QUERY, { owner, repo, number }, true)).repository?.discussion ?? null,
    persister: persisted,
  });

/** A comment on a discussion, or (with `replyToId`) a reply to one of its comments. */
export const ADD_COMMENT = /* GraphQL */ `
  mutation AddDiscussionComment($id: ID!, $body: String!, $replyTo: ID) {
    addDiscussionComment(input: { discussionId: $id, body: $body, replyToId: $replyTo }) { comment { id } }
  }
`;

/** The category a list URL names (/discussions/categories/<slug>), from the repo's categories; null for all. */
export const categoryOf = (categories: DiscussionCategory[] | null | undefined, slug: string | undefined) =>
  slug ? (categories?.find((category) => category.slug.toLowerCase() === slug.toLowerCase()) ?? null) : null;

/** What a discussions URL will show, started early (page load, link hover) by src/app/prefetch.ts. */
export function prefetchDiscussions(client: QueryClient, route: Extract<Route, { kind: 'discussions' | 'discussion' }>) {
  const { owner, repo } = route;
  client.prefetchQuery(repoQuery(owner, repo));
  if (route.kind === 'discussion') return void client.prefetchQuery(discussionQuery(owner, repo, route.number));
  if (!route.category) client.prefetchInfiniteQuery(discussionsQuery(owner, repo, null));
  // A category's list needs the category's id first.
  client
    .fetchQuery(categoriesQuery(owner, repo))
    .then((all) => {
      const category = categoryOf(all, route.category);
      if (category) client.prefetchInfiniteQuery(discussionsQuery(owner, repo, category.id));
    })
    .catch(() => {}); // the page shows the error when it asks
}
