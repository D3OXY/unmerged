import { gql } from './client';

/** One GraphQL query and its variables, as a query's own `queryFn` sends them. */
export type GqlRequest = { query: string; variables: Record<string, unknown> };

/**
 * Many queries as one request: each one's top-level field under its own alias (`q0: repository(…)`), its variables
 * renamed to match (`$owner_0`), and each fragment once. GitHub charges a request, not a field, so ten pull
 * requests cost one point instead of ten. `split` gives back each query's answer as its own request returns it.
 * Each query must be one named operation with one top-level field, and its fragments must not use variables.
 */
export function mergeQueries(requests: GqlRequest[]) {
  const fragments = new Set<string>();
  const definitions: string[] = [];
  const fields: string[] = [];
  const variables: Record<string, unknown> = {};
  const names = requests.map(({ query, variables: own }, i) => {
    const operation = /\bquery\s+\w+\s*\(([^)]*)\)\s*\{/.exec(query);
    if (!operation) throw new Error('Not a named query with variables');
    const open = operation.index + operation[0].length;
    const close = closingBrace(query, open);
    const rest = (query.slice(0, operation.index) + query.slice(close + 1)).trim();
    if (rest.includes('$')) throw new Error('A fragment uses a variable');
    if (rest) fragments.add(rest);
    const rename = (text: string) => text.replace(/\$(\w+)/g, `$$$1_${i}`);
    definitions.push(rename(operation[1]!));
    const body = query.slice(open, close).trim();
    const name = /^\w+/.exec(body)?.[0];
    if (!name) throw new Error('No top-level field');
    fields.push(`q${i}: ${rename(body)}`);
    for (const [key, value] of Object.entries(own)) variables[`${key}_${i}`] = value;
    return name;
  });
  return {
    query: `query Batch(${definitions.join(', ')}) {\n${fields.join('\n')}\n}\n${[...fragments].join('\n')}`,
    variables,
    split: (data: Record<string, unknown>): Record<string, unknown>[] => names.map((name, i) => ({ [name]: data[`q${i}`] ?? null })),
  };
}

/** Sends `requests` as one (see `mergeQueries`), with partial answers allowed: one missing pull request fails none of the others. */
export async function gqlBatch(requests: GqlRequest[]) {
  const { query, variables, split } = mergeQueries(requests);
  return split(await gql<Record<string, unknown>>(query, variables, true));
}

/** The index of the `}` that closes the block whose body starts at `from`. */
function closingBrace(text: string, from: number) {
  let depth = 1;
  for (let i = from; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  throw new Error('Unbalanced braces');
}
