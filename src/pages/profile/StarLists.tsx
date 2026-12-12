import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, SquareLock02Icon } from '@hugeicons/core-free-icons';
import { openClassic } from '@/lib/classic';
import { Button } from '@/ui/Button';
import { Menu } from '@/ui/Menu';
import type { StarList } from './queries';

const LIST_SORTS = [
  { value: 'name-asc', label: 'Name (A–Z)', compare: (a, b) => a.name.localeCompare(b.name) },
  { value: 'name-desc', label: 'Name (Z–A)', compare: (a, b) => b.name.localeCompare(a.name) },
  { value: 'created_at-desc', label: 'Newest', compare: (a, b) => b.createdAt.localeCompare(a.createdAt) },
  { value: 'created_at-asc', label: 'Oldest', compare: (a, b) => a.createdAt.localeCompare(b.createdAt) },
  { value: 'updated_at-desc', label: 'Last updated', compare: (a, b) => b.updatedAt.localeCompare(a.updatedAt) },
] satisfies { value: string; label: string; compare: (a: StarList, b: StarList) => number }[];

export function StarLists({ login, lists, isViewer }: { login: string; lists: StarList[]; isViewer: boolean }) {
  const [sort, setSort] = useState(() => {
    const params = new URLSearchParams(location.search);
    const value = `${params.get('user_lists_sort')}-${params.get('user_lists_direction')}`;
    return LIST_SORTS.find((option) => option.value === value) ?? LIST_SORTS[0]!;
  });
  if (!lists.length && !isViewer) return null;
  const changeSort = (value: string) => {
    const [field, direction] = value.split('-');
    const next = LIST_SORTS.find((option) => option.value === value);
    if (!next || !field || !direction) return;
    const url = new URL(location.href);
    url.searchParams.set('user_lists_sort', field);
    url.searchParams.set('user_lists_direction', direction);
    history.replaceState(history.state, '', url);
    setSort(next);
  };

  return (
    <section className="flex min-w-0 flex-wrap items-center gap-3 @3xl:col-span-2">
      <h2 className="text-[13px] font-medium">Lists</h2>
      {lists.length > 1 && (
        <Menu
          align="left"
          value={sort.value}
          options={LIST_SORTS}
          onChange={changeSort}
          trigger={(open) => (
            <Button size="sm" variant="ghost" onClick={open} aria-label={`Sort lists by ${sort.label}`}>
              {sort.label}
              <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5 text-subtle" />
            </Button>
          )}
        />
      )}
      <div className="order-last flex w-full min-w-0 items-center gap-2 overflow-x-auto @2xl:order-none @2xl:w-auto @2xl:flex-1">
        {lists.toSorted(sort.compare).map((list) => (
          <a
            key={list.slug}
            href={`/stars/${login}/lists/${encodeURIComponent(list.slug)}`}
            className="flex h-8 shrink-0 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-[13px] hover:bg-hover"
          >
            {list.isPrivate && <HugeiconsIcon icon={SquareLock02Icon} className="size-3 text-subtle" aria-label="Private" />}
            {list.name}
            <span className="text-[12px] text-subtle">{list.items.totalCount.toLocaleString()}</span>
          </a>
        ))}
      </div>
      {isViewer && (
        <button type="button" onClick={openClassic} className="ml-auto shrink-0 cursor-pointer text-[12px] text-muted hover:text-fg">
          Manage lists in Classic
        </button>
      )}
    </section>
  );
}
