import type { ReactNode } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUp02Icon, CheckmarkCircle02Icon, Comment01Icon, PlusSignIcon, Search01Icon } from '@hugeicons/core-free-icons';
import { cx } from '@/lib/cx';
import { fullDate, timeAgo } from '@/lib/time';
import { useTitle } from '@/lib/useTitle';
import { LoadError } from '@/pages/repo/LoadError';
import { RepoFrame, useRepo } from '@/pages/repo/RepoFrame';
import { Button } from '@/ui/Button';
import { Avatar, Empty, Panel, Skeleton } from '@/ui/primitives';
import { categoriesQuery, categoryOf, discussionsQuery, type DiscussionRow } from './query';

/**
 * A repo's discussions (/discussions), or one category's (/discussions/categories/<slug>), most recently active
 * first, under its Discussions tab. Search and new discussions are GitHub's pages: the search box sends its
 * `?discussions_q=` there.
 */
export function DiscussionsPage({ owner, repo: name, category }: { owner: string; repo: string; category?: string }) {
  const nwo = useRepo(owner, name).data?.repository?.nameWithOwner ?? `${owner}/${name}`;
  const categories = useQuery(categoriesQuery(owner, name));
  const selected = categoryOf(categories.data, category);
  useTitle(`${selected ? `${selected.name} · ` : ''}Discussions · ${nwo}`);
  // A category's list waits for the category's id.
  const list = useInfiniteQuery({ ...discussionsQuery(owner, name, selected?.id ?? null), enabled: !category || !!selected });
  const discussions = list.data?.pages.flatMap((page) => page.nodes) ?? [];
  const base = `/${nwo}/discussions`;

  const body = categories.error ? (
    <LoadError what="the discussions" error={categories.error} retry={categories.refetch} />
  ) : categories.data === null ? (
    <Empty>This repository has no discussions.</Empty>
  ) : category && categories.data && !selected ? (
    <Empty>There is no category named “{category}”.</Empty>
  ) : list.error ? (
    <LoadError what="the discussions" error={list.error} retry={list.refetch} />
  ) : !list.data ? (
    <Skeleton className="h-80 rounded-xl" />
  ) : !discussions.length ? (
    <Empty>There are no discussions here yet.</Empty>
  ) : (
    <Panel className="overflow-hidden">
      {discussions.map((discussion) => (
        <Row key={discussion.id} discussion={discussion} />
      ))}
      {list.hasNextPage && (
        <div className="border-t border-line p-2 text-center">
          <Button size="sm" variant="ghost" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more discussions
          </Button>
        </div>
      )}
    </Panel>
  );

  return (
    <RepoFrame owner={owner} name={name} view="discussions">
      <div className="flex max-w-[1100px] flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* GitHub's search page: its query language and results are its own. */}
          <form action={base} method="get" className="flex h-8 min-w-[240px] flex-1 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 text-[12.5px] focus-within:border-line-strong">
            <HugeiconsIcon icon={Search01Icon} className="size-3.5 shrink-0 text-subtle" />
            <input name="discussions_q" placeholder="Search all discussions on GitHub" aria-label="Search discussions on GitHub" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle" />
          </form>
          <a href={`${base}/new/choose`} className="flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg hover:brightness-110">
            <HugeiconsIcon icon={PlusSignIcon} className="size-3.5" />
            New discussion
          </a>
        </div>
        {!!categories.data?.length && (
          <nav aria-label="Categories" className="flex flex-wrap items-center gap-1">
            <CategoryLink href={base} active={!category}>
              All
            </CategoryLink>
            {categories.data.map((c) => (
              <CategoryLink key={c.id} href={`${base}/categories/${c.slug}`} active={c.id === selected?.id} title={c.description ?? undefined}>
                <span className="text-[13px]" dangerouslySetInnerHTML={{ __html: c.emojiHTML }} />
                {c.name}
              </CategoryLink>
            ))}
          </nav>
        )}
        {body}
      </div>
    </RepoFrame>
  );
}

function CategoryLink({ href, active, title, children }: { href: string; active: boolean; title?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      title={title}
      aria-current={active ? 'page' : undefined}
      className={cx('flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors [&_g-emoji]:not-italic', active ? 'bg-hover font-medium text-fg' : 'text-muted hover:text-fg')}
    >
      {children}
    </a>
  );
}

/** A discussion: its category's emoji, title, who started it and when it last moved, whether it's answered, comments and upvotes. */
function Row({ discussion: d }: { discussion: DiscussionRow }) {
  return (
    <a href={d.url} data-row className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-hover focus:bg-hover focus:outline-none">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-[15px]" title={d.category.name} dangerouslySetInnerHTML={{ __html: d.category.emojiHTML }} />
      <span className="min-w-0 flex-1">
        <span data-private="titles" className={cx('block truncate text-[13.5px] font-medium', d.closed && 'text-muted')}>
          {d.title}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-subtle">
          <Avatar src={d.author?.avatarUrl} size={14} />
          <span className="truncate">
            {d.author?.login ?? 'ghost'} · {d.category.name} · <span title={fullDate(d.updatedAt)}>active {timeAgo(d.updatedAt)}</span>
            {d.closed && ' · closed'}
          </span>
        </span>
      </span>
      {d.isAnswered && (
        <span className="hidden shrink-0 items-center gap-1 text-[12px] font-medium text-success sm:flex">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5" />
          Answered
        </span>
      )}
      <span className="flex w-10 shrink-0 items-center justify-end gap-1 text-[12px] text-subtle tabular-nums" title="Upvotes">
        <HugeiconsIcon icon={ArrowUp02Icon} className="size-3" />
        {d.upvoteCount}
      </span>
      <span className="flex w-10 shrink-0 items-center justify-end gap-1 text-[12px] text-subtle tabular-nums" title="Comments">
        <HugeiconsIcon icon={Comment01Icon} className="size-3" />
        {d.comments.totalCount}
      </span>
    </a>
  );
}
