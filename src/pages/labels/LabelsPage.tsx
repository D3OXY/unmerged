import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { Calendar03Icon, MilestoneIcon, Search01Icon } from '@hugeicons/core-free-icons';
import { usePageHotkey } from '@/app/keyboard';
import { openClassic } from '@/lib/classic';
import { cx } from '@/lib/cx';
import { formatDate, fullDate, timeAgo } from '@/lib/time';
import { useDebounced } from '@/lib/useDebounced';
import { useTitle } from '@/lib/useTitle';
import { LoadError } from '@/pages/repo/LoadError';
import { RepoFrame, useRepo } from '@/pages/repo/RepoFrame';
import { Button } from '@/ui/Button';
import { Empty, Panel, Pill, Skeleton } from '@/ui/primitives';
import { issuesWith, labelsQuery, milestonesQuery, type Milestone, type MilestoneState } from './query';

type Tab = 'labels' | 'milestones';

const tabClass = (active: boolean) => cx('flex h-8 items-center rounded-lg px-3 text-[13px] transition-colors', active ? 'bg-hover font-medium text-fg' : 'text-muted hover:text-fg');

/**
 * A repo's labels (/labels) or milestones (/milestones), under its Issues tab, as GitHub's page has them. Each
 * label and milestone opens the repo's issue list for it. Labels are searched with `?q=`; milestones are open or
 * closed (`?state=closed`). Creating and editing them stays on GitHub's page (Classic).
 */
export function LabelsPage({ owner, repo: name, tab, closed }: { owner: string; repo: string; tab: Tab; closed: boolean }) {
  const nwo = useRepo(owner, name).data?.repository?.nameWithOwner ?? `${owner}/${name}`;
  useTitle(`${tab === 'labels' ? 'Labels' : 'Milestones'} · ${nwo}`);
  return (
    <RepoFrame owner={owner} name={name} view="issues" item={tab === 'labels' ? 'Labels' : 'Milestones'}>
      <div className="max-w-[1000px]">
        {tab === 'labels' ? <LabelList owner={owner} name={name} nwo={nwo} /> : <MilestoneList owner={owner} name={name} nwo={nwo} state={closed ? 'closed' : 'open'} />}
      </div>
    </RepoFrame>
  );
}

/** Labels | Milestones, as GitHub's toggle, then the tab's own controls. */
function TabBar({ nwo, tab, children }: { nwo: string; tab: Tab; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <nav aria-label="Labels and milestones" className="flex items-center gap-1">
        <a href={`/${nwo}/labels`} aria-current={tab === 'labels' ? 'page' : undefined} className={tabClass(tab === 'labels')}>
          Labels
        </a>
        <a href={`/${nwo}/milestones`} aria-current={tab === 'milestones' ? 'page' : undefined} className={tabClass(tab === 'milestones')}>
          Milestones
        </a>
      </nav>
      {children}
    </div>
  );
}

function LabelList({ owner, name, nwo }: { owner: string; name: string; nwo: string }) {
  const [query, setQuery] = useState(() => new URL(location.href).searchParams.get('q') ?? '');
  const q = useDebounced(query.trim(), 250);
  useEffect(() => {
    const url = new URL(location.href);
    if (q) url.searchParams.set('q', q);
    else url.searchParams.delete('q');
    history.replaceState(history.state, '', url);
  }, [q]);
  const searchRef = useRef<HTMLInputElement>(null);
  usePageHotkey('/', useCallback(() => searchRef.current?.focus(), []), 'Search labels');

  // The previous results stay while a new search loads.
  const list = useInfiniteQuery({ ...labelsQuery(owner, name, q), placeholderData: keepPreviousData });
  const labels = list.data?.pages.flatMap((page) => page.nodes) ?? [];
  const total = list.data?.pages[0]?.totalCount ?? 0;

  return (
    <>
      <TabBar nwo={nwo} tab="labels">
        <label className="ml-auto flex h-8 w-64 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 text-[12.5px] focus-within:border-line-strong">
          <HugeiconsIcon icon={Search01Icon} className="size-3.5 shrink-0 text-subtle" />
          <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search labels" aria-label="Search labels" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle" />
        </label>
        <Button size="sm" variant="ghost" onClick={openClassic}>
          Edit on GitHub
        </Button>
      </TabBar>
      {list.error ? (
        <LoadError what="the labels" error={list.error} retry={list.refetch} />
      ) : list.isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : !labels.length ? (
        <Empty>{q ? 'No labels match.' : 'This repository has no labels yet.'}</Empty>
      ) : (
        <Panel className={cx('overflow-hidden transition-opacity', list.isPlaceholderData && 'opacity-60')}>
          <div className="flex h-9 items-center border-b border-line px-4 text-[12px] font-medium text-subtle tabular-nums">
            {total.toLocaleString()} label{total === 1 ? '' : 's'}
          </div>
          {labels.map((label) => (
            <a key={label.id} href={issuesWith(nwo, 'label', label.name)} data-row className="flex min-h-11 items-center gap-4 border-b border-line px-4 py-2 last:border-b-0 hover:bg-hover focus:bg-hover focus:outline-none">
              <span className="w-56 shrink-0">
                <Pill color={label.color}>{label.name}</Pill>
              </span>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">{label.description}</span>
            </a>
          ))}
          {list.hasNextPage && (
            <div className="border-t border-line p-2 text-center">
              <Button size="sm" variant="ghost" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
                Show more labels
              </Button>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}

function MilestoneList({ owner, name, nwo, state }: { owner: string; name: string; nwo: string; state: MilestoneState }) {
  const list = useQuery(milestonesQuery(owner, name, state));
  const milestones = list.data?.nodes ?? [];
  const href = (next: MilestoneState) => `/${nwo}/milestones${next === 'closed' ? '?state=closed' : ''}`;

  return (
    <>
      <TabBar nwo={nwo} tab="milestones">
        <span className="ml-auto flex items-center gap-1">
          <a href={href('open')} aria-current={state === 'open' ? 'page' : undefined} className={tabClass(state === 'open')}>
            Open
          </a>
          <a href={href('closed')} aria-current={state === 'closed' ? 'page' : undefined} className={tabClass(state === 'closed')}>
            Closed
          </a>
        </span>
        <Button size="sm" variant="ghost" onClick={openClassic}>
          Edit on GitHub
        </Button>
      </TabBar>
      {list.error ? (
        <LoadError what="the milestones" error={list.error} retry={list.refetch} />
      ) : list.isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : !milestones.length ? (
        <Empty>{state === 'open' ? 'There are no open milestones.' : 'There are no closed milestones.'}</Empty>
      ) : (
        <Panel className="overflow-hidden">
          {milestones.map((milestone) => (
            <MilestoneRow key={milestone.id} milestone={milestone} href={issuesWith(nwo, 'milestone', milestone.title, state)} />
          ))}
          {list.data && list.data.totalCount > milestones.length && (
            <div className="border-t border-line px-4 py-3 text-center text-[12.5px] text-subtle">
              Showing {milestones.length} of {list.data.totalCount.toLocaleString()} milestones.{' '}
              <button type="button" onClick={openClassic} className="cursor-pointer text-accent hover:underline">
                See all on GitHub
              </button>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}

/** A milestone: its title (to its issues), due or closed date, description and how much of it is closed. */
function MilestoneRow({ milestone, href }: { milestone: Milestone; href: string }) {
  const { title, dueOn, closedAt, description, progressPercentage } = milestone;
  const overdue = !closedAt && !!dueOn && Date.parse(dueOn) < Date.now();
  const percent = Math.round(progressPercentage);
  return (
    <a href={href} data-row className="flex flex-col gap-2 border-b border-line px-4 py-3.5 last:border-b-0 hover:bg-hover focus:bg-hover focus:outline-none sm:flex-row sm:items-center sm:gap-6">
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <HugeiconsIcon icon={MilestoneIcon} className="size-4 shrink-0 text-subtle" />
          <span className="truncate">{title}</span>
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
          <HugeiconsIcon icon={Calendar03Icon} className="size-3.5 shrink-0" />
          {closedAt ? (
            <span title={fullDate(closedAt)}>Closed {timeAgo(closedAt)}</span>
          ) : dueOn ? (
            <span title={fullDate(dueOn)} className={cx(overdue && 'font-medium text-danger')}>
              {overdue ? 'Past due by ' : 'Due '}
              {overdue ? timeAgo(dueOn).replace(/ ago$/, '') : formatDate(dueOn)}
            </span>
          ) : (
            <span>No due date</span>
          )}
        </span>
        {description && <span className="mt-1 line-clamp-2 block text-[12.5px] text-muted">{description}</span>}
      </span>
      <span className="flex w-56 shrink-0 items-center gap-3">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${title}: ${percent}% complete`}>
          <span className="block h-full rounded-full bg-success" style={{ width: `${percent}%` }} />
        </span>
        <span className="w-20 text-right text-[12px] text-muted tabular-nums">{percent}% complete</span>
      </span>
    </a>
  );
}
