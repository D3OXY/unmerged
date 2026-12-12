import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import * as github from '@/github/client';
import { viewerKey } from '@/lib/persist';
import { profileReposQuery, refreshStars } from './queries';

afterEach(() => vi.restoreAllMocks());

it('loads lists once, follows the star cursor and removes an unstarred row only from the viewer’s profile', async () => {
  const client = new QueryClient();
  client.setQueryData(viewerKey, { login: 'Octocat' });
  const stars = profileReposQuery('octocat', 'stars');
  const other = profileReposQuery('hubot', 'stars');
  const lists = [{ name: 'Tools', slug: 'tools' }];
  const gql = vi.spyOn(github, 'gql').mockImplementation(async (_, { after, firstPage, login } = {}) => ({
    user: {
      isViewer: login === 'octocat',
      lists: firstPage ? { nodes: lists } : undefined,
      starredRepositories: {
        totalCount: 2,
        nodes: [{ id: after ? 'older' : 'newer' }],
        pageInfo: { hasNextPage: !after, endCursor: after ? null : 'next' },
      },
    },
  }));

  const data = await client.fetchInfiniteQuery({ ...stars, persister: undefined, pages: 2 });
  expect(gql.mock.calls.map((call) => call[1])).toEqual([
    { login: 'octocat', after: null, firstPage: true },
    { login: 'octocat', after: 'next', firstPage: false },
  ]);
  expect(data.pages[0]?.starLists?.lists).toEqual(lists);
  await client.fetchInfiniteQuery({ ...other, persister: undefined, pages: 2 });

  refreshStars(client, 'older', true);
  expect(client.getQueryData(stars.queryKey)).toMatchObject({
    pages: [{ totalCount: 1, nodes: [{ id: 'newer' }] }, { totalCount: 1, nodes: [] }],
    pageParams: [null, 'next'],
  });
  expect(client.getQueryData(other.queryKey)?.pages[1]).toMatchObject({ totalCount: 2, nodes: [{ id: 'older' }] });
});
