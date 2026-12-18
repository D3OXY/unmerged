import { describe, expect, it } from 'vitest';
import { mergeQueries } from './batch';

const PR = 'query PullRequest($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { pullRequest(number: $number) { title } } }';
const ISSUE = `
  fragment Ref on Issue { number }
  query Issue($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { issue(number: $number) { ...Ref } } }
`;

describe('mergeQueries', () => {
  it('aliases each query’s field, renames its variables and keeps each fragment once', () => {
    const { query, variables } = mergeQueries([
      { query: PR, variables: { owner: 'o', repo: 'r', number: 1 } },
      { query: ISSUE, variables: { owner: 'o', repo: 'r', number: 2 } },
      { query: ISSUE, variables: { owner: 'p', repo: 's', number: 3 } },
    ]);
    expect(query).toContain('query Batch($owner_0: String!, $repo_0: String!, $number_0: Int!, $owner_1: String!');
    expect(query).toContain('q0: repository(owner: $owner_0, name: $repo_0) { pullRequest(number: $number_0) { title } }');
    expect(query).toContain('q2: repository(owner: $owner_2, name: $repo_2) { issue(number: $number_2) { ...Ref } }');
    expect(query.match(/fragment Ref/g)).toHaveLength(1);
    expect(variables).toEqual({ owner_0: 'o', repo_0: 'r', number_0: 1, owner_1: 'o', repo_1: 'r', number_1: 2, owner_2: 'p', repo_2: 's', number_2: 3 });
  });

  it('gives back each answer as its own query returns it', () => {
    const { split } = mergeQueries([
      { query: PR, variables: {} },
      { query: PR, variables: {} },
    ]);
    expect(split({ q0: { pullRequest: { title: 'A' } }, q1: null })).toEqual([{ repository: { pullRequest: { title: 'A' } } }, { repository: null }]);
  });

  it('refuses a fragment that uses a variable', () => {
    expect(() => mergeQueries([{ query: `fragment F on Issue { body(x: $number) } ${PR}`, variables: {} }])).toThrow();
  });
});
