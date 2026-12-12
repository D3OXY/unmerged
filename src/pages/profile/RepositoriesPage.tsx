import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, Cancel01Icon, GitForkIcon, JusticeScale01Icon, Search01Icon, SquareLock02Icon, StarIcon } from '@hugeicons/core-free-icons';
import { gql } from '@/github/client';
import { usePageHotkey } from '@/app/keyboard';
import { REPO_MUTATIONS } from '@/pages/repo/query';
import { openClassic } from '@/lib/classic';
import { cx } from '@/lib/cx';
import { formatCount, timeAgo } from '@/lib/time';
import { Button } from '@/ui/Button';
import { Menu } from '@/ui/Menu';
import { Empty, Kbd, LanguageDot, Panel, Pill, Skeleton } from '@/ui/primitives';
import { toast } from '@/ui/toast';
import { ProfileFrame } from './ProfileFrame';
import { StarLists } from './StarLists';
import { profileReposQuery, refreshStars, type OwnedRepo as Repo } from './queries';

// The `type` values GitHub uses in its own URLs, so links into this page keep working.
const TYPES = {
  all: { label: 'All', test: () => true },
  source: { label: 'Sources', test: (r) => !r.isFork },
  fork: { label: 'Forks', test: (r) => r.isFork },
  sponsorable: { label: 'Sponsorable', test: (r) => !!r.owner?.hasSponsorsListing },
  public: { label: 'Public', test: (r) => !r.isPrivate },
  private: { label: 'Private', test: (r) => r.isPrivate },
  archived: { label: 'Archived', test: (r) => r.isArchived },
  mirror: { label: 'Mirrors', test: (r) => r.isMirror },
  template: { label: 'Templates', test: (r) => r.isTemplate },
} satisfies Record<string, { label: string; test: (repo: Repo) => boolean }>;

type RepoType = keyof typeof TYPES;

const SORTS = {
  created: { label: 'Recently starred', compare: null },
  updated: { label: 'Updated', compare: (a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '') },
  name: { label: 'Name', compare: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) },
  stargazers: { label: 'Stars', compare: (a, b) => b.stargazerCount - a.stargazerCount },
} satisfies Record<string, { label: string; compare: ((a: Repo, b: Repo) => number) | null }>;

type Sort = keyof typeof SORTS;
const SORT_KEYS = {
  repositories: ['updated', 'name', 'stargazers'],
  stars: ['created', 'updated', 'stargazers'],
} as const satisfies Record<string, readonly Sort[]>;
type RepoTab = keyof typeof SORT_KEYS;

/** Filters as GitHub writes them in the URL (`q`, `type`, `language`, `sort`), plus our own `topic`. Defaults are left out. */
type Filters = { q: string; type: RepoType; language: string; topic: string; sort: Sort };

const NO_FILTERS = { q: '', type: 'all', language: '', topic: '' } satisfies Partial<Filters>;

const isKey = <T extends object>(map: T, key: string | null): key is Extract<keyof T, string> => key !== null && Object.hasOwn(map, key);

// GitHub's organization pages turn `language=` into a `lang:` qualifier in `q` (redirecting to it on load).
const LANG_QUALIFIER = /(?:^|\s)lang:(?:"([^"]+)"|(\S+))/i;

function readFilters(tab: RepoTab): Filters {
  const params = new URL(location.href).searchParams;
  const type = params.get('type');
  const rawSort = params.get('sort');
  const sort = tab === 'stars' && rawSort === 'stars' ? 'stargazers' : rawSort;
  const sorts = SORT_KEYS[tab];
  const q = params.get('q') ?? '';
  const [qualifier, quoted, bare] = q.match(LANG_QUALIFIER) ?? [];
  return {
    q: qualifier ? q.replace(qualifier, '').trim() : q,
    type: isKey(TYPES, type) && (tab === 'stars' || type !== 'sponsorable') ? type : 'all',
    language: (params.get('language') ?? quoted ?? bare ?? '').toLowerCase(),
    topic: params.get('topic') ?? '',
    sort: sorts.find((key) => key === sort) ?? sorts[0],
  };
}

function writeFilters(tab: RepoTab, { q, type, language, topic, sort }: Filters) {
  const url = new URL(location.href);
  const set = (key: string, value: string, fallback: string) => (value === fallback ? url.searchParams.delete(key) : url.searchParams.set(key, value));
  set('q', q.trim(), '');
  set('type', type, 'all');
  set('language', language, '');
  set('topic', topic, '');
  set('sort', tab === 'stars' && sort === 'stargazers' ? 'stars' : sort, SORT_KEYS[tab][0]);
  history.replaceState(history.state, '', url);
}

// Background loading stops here: a few orgs own thousands of repositories (Microsoft ~8,000), more than
// one list should hold. Keep the most recently pushed or starred, matching the default sort.
const MAX_PAGES = 20;

// The rail lists the most used topics only; the search finds the rest.
const MAX_TOPICS = 12;

// Keep filtering over every loaded star, but mount long lists in batches.
const STAR_BATCH = 100;

export function RepositoriesPage({ login, tab }: { login: string; tab: RepoTab }) {
  return (
    <ProfileFrame login={login} tab={tab}>
      <RepositoryList login={login} tab={tab} />
    </ProfileFrame>
  );
}

/**
 * Owned or starred repositories, loaded in full (100 per request, in the background, up to
 * MAX_PAGES) so search, type, language, topic and sort all apply instantly on the client. With room, the
 * filters are a rail of facets with counts beside the list; narrower, they're dropdowns above it.
 */
export function RepositoryList({ login, tab = 'repositories' }: { login: string; tab?: RepoTab }) {
  const stars = tab === 'stars';
  const queryClient = useQueryClient();
  const options = profileReposQuery(login, tab);
  const query = useInfiniteQuery(options);

  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  const capped = hasNextPage && (query.data?.pages.length ?? 0) >= MAX_PAGES;
  useEffect(() => {
    if (hasNextPage && !capped && !isFetching && !isError) fetchNextPage();
  }, [hasNextPage, capped, isFetching, isError, fetchNextPage]);

  const [filters, setFilters] = useState(() => readFilters(tab));
  const [limit, setLimit] = useState(STAR_BATCH);
  const update = (changes: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...changes }));
    setLimit(STAR_BATCH);
  };
  useEffect(() => writeFilters(tab, filters), [tab, filters]);

  const searchRef = useRef<HTMLInputElement>(null);
  usePageHotkey('/', useCallback(() => searchRef.current?.focus(), []), 'Find a repository');

  const repos = useMemo(() => query.data?.pages.flatMap((page) => page?.nodes ?? []) ?? [], [query.data]);
  const first = query.data?.pages[0];
  const total = first?.totalCount ?? 0;

  const languages = useMemo(() => {
    const counts = new Map<string, { name: string; color: string | null; count: number }>();
    for (const { primaryLanguage: lang } of repos) {
      if (!lang) continue;
      const entry = counts.get(lang.name.toLowerCase()) ?? { ...lang, count: 0 };
      entry.count++;
      counts.set(lang.name.toLowerCase(), entry);
    }
    return [...counts].sort(([, a], [, b]) => b.count - a.count);
  }, [repos]);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const repo of repos) for (const { topic } of repo.repositoryTopics.nodes) counts.set(topic.name, (counts.get(topic.name) ?? 0) + 1);
    return [...counts].sort(([, a], [, b]) => b - a).slice(0, MAX_TOPICS);
  }, [repos]);

  const shown = useMemo(() => {
    const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = repos.filter((repo) => {
      if (!TYPES[filters.type].test(repo)) return false;
      if (filters.language && repo.primaryLanguage?.name.toLowerCase() !== filters.language) return false;
      if (filters.topic && !repo.repositoryTopics.nodes.some(({ topic }) => topic.name === filters.topic)) return false;
      if (!words.length) return true;
      const name = stars ? repo.nameWithOwner : repo.name;
      const text = [name, repo.description, ...repo.repositoryTopics.nodes.map((t) => t.topic.name)].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    });
    const compare = SORTS[filters.sort].compare;
    return compare ? matches.sort(compare) : matches;
  }, [repos, filters, stars]);

  // Types with no repositories are left out, except All and the one in use.
  const types = (Object.keys(TYPES) as RepoType[])
    .map((key) => ({ key, label: TYPES[key].label, count: repos.filter(TYPES[key].test).length }))
    .filter(({ key, count }) => key === 'all' || key === filters.type || count > 0);

  // A page fetch already in flight would land after the patch and undo it, so it's cancelled first (the
  // background loading above resumes on its own).
  const patchRepo = async (id: string, changes: Partial<Repo>) => {
    await queryClient.cancelQueries({ queryKey: options.queryKey });
    queryClient.setQueryData(options.queryKey, (data) =>
      data && { ...data, pages: data.pages.map((page) => page && { ...page, nodes: page.nodes.map((r) => (r.id === id ? { ...r, ...changes } : r)) }) },
    );
  };

  const filtered = filters.q.trim() !== '' || filters.type !== 'all' || filters.language !== '' || filters.topic !== '';
  const languageName = languages.find(([key]) => key === filters.language)?.[1].name ?? filters.language;
  const clear = () => update(NO_FILTERS);

  return (
    <div className="mt-6 grid grid-cols-1 items-start gap-x-8 gap-y-5 @3xl:grid-cols-[200px_minmax(0,1fr)]">
      {first?.starLists && <StarLists login={login} {...first.starLists} />}
      <aside className="hidden @3xl:sticky @3xl:top-[108px] @3xl:block @3xl:max-h-[calc(100vh-124px)] @3xl:overflow-y-auto">
        <FacetGroup title="Type">
          {types.map(({ key, label, count }) => (
            <Facet key={key} active={filters.type === key} count={count} onClick={() => update({ type: filters.type === key && key !== 'all' ? 'all' : key })}>
              {label}
            </Facet>
          ))}
        </FacetGroup>
        {languages.length > 0 && (
          <FacetGroup title="Language">
            {languages.map(([key, { name, color, count }]) => (
              <Facet key={key} active={filters.language === key} count={count} share={count / languages[0]![1].count} onClick={() => update({ language: filters.language === key ? '' : key })}>
                <LanguageDot color={color} />
                <span className="truncate">{name}</span>
              </Facet>
            ))}
          </FacetGroup>
        )}
        {topics.length > 0 && (
          <FacetGroup title="Topics">
            <div className="flex flex-wrap gap-1.5 px-1.5">
              {topics.map(([topic, count]) => (
                <button
                  key={topic}
                  type="button"
                  title={`${count} ${count === 1 ? 'repository' : 'repositories'}`}
                  onClick={() => update({ topic: filters.topic === topic ? '' : topic })}
                  className={cx(
                    'h-6 cursor-pointer rounded-full border px-2.5 text-[11.5px] transition-colors',
                    filters.topic === topic ? 'border-accent/45 bg-accent/10 font-medium text-accent' : 'border-line text-muted hover:border-line-strong hover:text-fg',
                  )}
                >
                  {topic}
                </button>
              ))}
            </div>
          </FacetGroup>
        )}
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-8 min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 transition-colors focus-within:border-accent/60">
            <HugeiconsIcon icon={Search01Icon} className="size-3.5 shrink-0 text-subtle" />
            <input
              ref={searchRef}
              value={filters.q}
              onChange={(e) => update({ q: e.target.value })}
              onKeyDown={(e) => e.key === 'Escape' && (filters.q ? update({ q: '' }) : e.currentTarget.blur())}
              aria-label={stars ? 'Search stars' : 'Find a repository'}
              placeholder={stars ? 'Search stars…' : 'Find a repository…'}
              className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-subtle"
            />
            {!filters.q && <Kbd>/</Kbd>}
          </label>
          {/* The rail's filters, when there's no room for the rail. */}
          <div className="flex flex-wrap gap-2 @3xl:hidden">
            <Filter
              label="Type"
              align="left"
              value={filters.type}
              display={TYPES[filters.type].label}
              options={types.map(({ key, label, count }) => ({ value: key, label, hint: `${count} repositories` }))}
              onChange={(type) => update({ type })}
            />
            <Filter
              label="Language"
              value={filters.language || 'all'}
              display={filters.language ? languageName : 'All'}
              options={[
                { value: 'all', label: 'All languages' },
                ...languages.map(([key, { name, count }]) => ({ value: key, label: name, hint: `${count} repositories` })),
              ]}
              onChange={(language) => update({ language: language === 'all' ? '' : language })}
            />
          </div>
          <div className="flex rounded-lg border border-line bg-panel p-0.5">
            {SORT_KEYS[tab].map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filters.sort === key}
                onClick={() => update({ sort: key })}
                className={cx('flex h-6 cursor-pointer items-center rounded-md px-2.5 text-[12px]', filters.sort === key ? 'bg-elevated font-medium text-fg shadow-sm' : 'text-muted hover:text-fg')}
              >
                {SORTS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex min-h-7 flex-wrap items-center gap-2 px-1 text-[12.5px] text-muted">
          {query.isPending ? (
            <Skeleton className="h-4 w-40" />
          ) : (
            <span>
              <span className="font-medium text-fg tabular-nums">{shown.length.toLocaleString()}</span>
              {filtered ? ` of ${total.toLocaleString()}` : ''} {total === 1 ? 'repository' : 'repositories'}
            </span>
          )}
          {filters.type !== 'all' && <Chip onRemove={() => update({ type: 'all' })}>{TYPES[filters.type].label}</Chip>}
          {filters.language && <Chip onRemove={() => update({ language: '' })}>{languageName}</Chip>}
          {filters.topic && <Chip onRemove={() => update({ topic: '' })}>#{filters.topic}</Chip>}
          {filters.q.trim() && <Chip onRemove={() => update({ q: '' })}>“{filters.q.trim()}”</Chip>}
          {filtered && (
            <button type="button" onClick={clear} className="cursor-pointer text-subtle hover:text-fg">
              Clear
            </button>
          )}
          {capped && stars ? (
            <button type="button" onClick={openClassic} className="ml-auto cursor-pointer text-subtle hover:text-fg">
              The {repos.length.toLocaleString()} most recent stars · search all in Classic
            </button>
          ) : capped ? (
            <a
              href={`/search?type=repositories&q=${encodeURIComponent(`user:${login} ${filters.q}`.trim())}`}
              className="ml-auto text-subtle hover:text-fg"
            >
              The {repos.length.toLocaleString()} most recently pushed · search all on GitHub
            </a>
          ) : hasNextPage && !query.error && (
            <span className="ml-auto flex items-center gap-2 text-subtle">
              <span className="size-3 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
              Loading {repos.length.toLocaleString()} of {total.toLocaleString()}
            </span>
          )}
        </div>

        {query.error && !query.data ? (
          <p className="py-10 text-danger">{query.error.message}</p>
        ) : query.isPending ? (
          <div className="mt-2 flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[78px] rounded-xl" />
            ))}
          </div>
        ) : (
          <Panel className="mt-2 animate-enter overflow-hidden">
            {shown.length === 0 && (!hasNextPage || capped) &&
              (filtered ? (
                <Empty>
                  No repositories match.{' '}
                  <button type="button" onClick={clear} className="cursor-pointer text-accent hover:underline">
                    Clear filters
                  </button>
                </Empty>
              ) : (
                <Empty>{stars ? 'No starred repositories yet.' : 'No repositories yet.'}</Empty>
              ))}
            {(stars ? shown.slice(0, limit) : shown).map((repo) => (
              <RepoRow key={repo.id} repo={repo} fullName={stars} onChange={(changes) => patchRepo(repo.id, changes)} />
            ))}
            {stars && limit < shown.length && (
              <div className="flex justify-center p-3">
                <Button variant="ghost" size="sm" onClick={() => setLimit(limit + STAR_BATCH)}>Show more</Button>
              </div>
            )}
            {query.error && (
              <div className="flex items-center justify-center gap-3 p-4 text-danger">
                {query.error.message}
                <Button onClick={() => (query.isFetchNextPageError ? fetchNextPage() : query.refetch())}>Retry</Button>
              </div>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

function FacetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-1.5 px-2 text-[11px] font-semibold tracking-wide text-subtle uppercase">{title}</h3>
      <div className="flex flex-col">{children}</div>
    </section>
  );
}

/** One filter value in the rail with its repository count; `share` (0–1) draws a bar against the largest. */
function Facet({ active, count, share, onClick, children }: { active: boolean; count: number; share?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[12.5px] transition-colors',
        active ? 'bg-elevated font-medium text-fg' : 'text-muted hover:bg-hover hover:text-fg',
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      <span className="text-[12px] text-subtle tabular-nums">{count}</span>
      {share !== undefined && (
        <span className="h-[3px] w-8 shrink-0 overflow-hidden rounded-full bg-line">
          <span className={cx('block h-full', active ? 'bg-accent' : 'bg-muted')} style={{ width: `${Math.max(share, 0.04) * 100}%` }} />
        </span>
      )}
    </button>
  );
}

function Filter<T extends string>({
  label,
  align,
  value,
  display,
  options,
  onChange,
}: {
  label: string;
  align?: 'left' | 'right';
  value: T;
  display: string;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Menu<T>
      align={align}
      value={value}
      options={options}
      onChange={onChange}
      trigger={(open) => (
        <Button onClick={open}>
          <span className="font-normal text-muted">{label}</span>
          {display}
          <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5 text-subtle" />
        </Button>
      )}
    />
  );
}

function Chip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-panel pr-1 pl-2.5 text-[12px] text-fg">
      {children}
      <button type="button" onClick={onRemove} aria-label="Remove filter" className="flex size-4 cursor-pointer items-center justify-center rounded-full text-subtle hover:bg-hover hover:text-fg">
        <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
      </button>
    </span>
  );
}

/**
 * A repository: name, one line of description, stats, and a star button that shows on hover (or once starred).
 * `onChange` patches the cached repo: optimistically on star/unstar, and back if GitHub refuses. `fullName`
 * shows "owner/name" and `topics` the repo's topics, for search results, which have no topic filter beside them.
 */
export function RepoRow({ repo, onChange, fullName, topics }: { repo: Repo; onChange: (changes: Partial<Repo>) => Promise<void>; fullName?: boolean; topics?: boolean }) {
  const queryClient = useQueryClient();
  const star = useMutation({
    mutationFn: (starred: boolean) => gql(starred ? REPO_MUTATIONS.unstar : REPO_MUTATIONS.star, { id: repo.id }),
    onMutate: async (starred) => {
      const before = { viewerHasStarred: repo.viewerHasStarred, stargazerCount: repo.stargazerCount };
      await onChange({ viewerHasStarred: !starred, stargazerCount: repo.stargazerCount + (starred ? -1 : 1) });
      return before;
    },
    onSuccess: (_, starred) => refreshStars(queryClient, repo.id, starred),
    onError: (error, _, before) => {
      toast.error(error);
      if (before) onChange(before);
    },
  });

  return (
    <div data-repo-private={repo.isPrivate || undefined} className="group flex items-start gap-4 border-b border-line px-4 py-3.5 transition-colors last:border-b-0 hover:bg-hover">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={repo.url}
            data-row
            data-private="repos"
            className={cx('truncate rounded text-[14px] font-semibold hover:underline focus:outline-none focus-visible:underline', repo.isArchived && 'text-muted')}
          >
            {fullName ? repo.nameWithOwner : repo.name}
          </a>
          {repo.isPrivate && (
            <span title="Private" className="flex text-subtle">
              <HugeiconsIcon icon={SquareLock02Icon} className="size-3" />
            </span>
          )}
          {repo.isArchived && <Pill className="border-warning/40 text-warning">Archived</Pill>}
          {repo.isTemplate && <Pill>Template</Pill>}
          {repo.isMirror && <Pill>Mirror</Pill>}
        </div>
        {repo.description && <p className="mt-0.5 truncate text-[13px] text-muted">{repo.description}</p>}
        {topics && repo.repositoryTopics.nodes.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {repo.repositoryTopics.nodes.map(({ topic }) => (
              <a
                key={topic.name}
                href={`/topics/${topic.name}`}
                className="rounded-full bg-accent/10 px-2 py-0.5 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent/20"
              >
                {topic.name}
              </a>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-subtle [&_svg]:size-3">
          {repo.primaryLanguage && (
            <span className="flex items-center gap-1.5">
              <LanguageDot color={repo.primaryLanguage.color} />
              {repo.primaryLanguage.name}
            </span>
          )}
          {repo.stargazerCount > 0 && (
            <a href={`${repo.url}/stargazers`} className="flex items-center gap-1 hover:text-fg">
              <HugeiconsIcon icon={StarIcon} />
              {formatCount(repo.stargazerCount)}
            </a>
          )}
          {repo.forkCount > 0 && (
            <a href={`${repo.url}/forks`} className="flex items-center gap-1 hover:text-fg">
              <HugeiconsIcon icon={GitForkIcon} />
              {formatCount(repo.forkCount)}
            </a>
          )}
          {repo.parent && (
            <a href={`/${repo.parent.nameWithOwner}`} className="flex min-w-0 items-center gap-1 hover:text-fg">
              <HugeiconsIcon icon={GitForkIcon} />
              <span className="truncate">Fork of {repo.parent.nameWithOwner}</span>
            </a>
          )}
          {repo.licenseInfo && repo.licenseInfo.spdxId !== 'NOASSERTION' && (
            <span className="flex items-center gap-1" title={repo.licenseInfo.name}>
              <HugeiconsIcon icon={JusticeScale01Icon} />
              {repo.licenseInfo.spdxId ?? repo.licenseInfo.name}
            </span>
          )}
          {repo.pushedAt && <span>Updated {timeAgo(repo.pushedAt)}</span>}
        </div>
      </div>
      <Button
        size="sm"
        variant="secondary"
        className={cx(!repo.viewerHasStarred && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
        icon={<HugeiconsIcon icon={StarIcon} className={cx('size-3.5', repo.viewerHasStarred && 'fill-warning text-warning')} />}
        disabled={star.isPending}
        onClick={() => star.mutate(repo.viewerHasStarred)}
      >
        {repo.viewerHasStarred ? 'Starred' : 'Star'}
      </Button>
    </div>
  );
}
