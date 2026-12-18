import { useState } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUp02Icon, CheckmarkCircle02Icon, Comment01Icon, SquareLock01Icon } from '@hugeicons/core-free-icons';
import { openClassic } from '@/lib/classic';
import { useDraft } from '@/lib/drafts';
import { fullDate, timeAgo } from '@/lib/time';
import { useTitle } from '@/lib/useTitle';
import { CommentCard, MoreOnGitHub } from '@/pages/pr/Timeline';
import { usePrMutation } from '@/pages/pr/usePrMutation';
import { RepoFrame, useRepo } from '@/pages/repo/RepoFrame';
import { Button } from '@/ui/Button';
import { CommentBox } from '@/ui/CommentBox';
import { Avatar, Kbd, Skeleton } from '@/ui/primitives';
import { ADD_COMMENT, discussionQuery, type Discussion, type DiscussionComment } from './query';

/**
 * One discussion (/discussions/<n>) under the repo's Discussions tab: the post, its comments with their replies
 * (the chosen answer marked), and a box to comment or reply. Upvotes, answers and edits are made on GitHub's page.
 */
export function DiscussionPage({ owner, repo: name, number }: { owner: string; repo: string; number: number }) {
  const nwo = useRepo(owner, name).data?.repository?.nameWithOwner ?? `${owner}/${name}`;
  const query = discussionQuery(owner, name, number);
  const { data, error } = useQuery(query);
  useTitle(data ? `${data.title} · Discussion #${number} · ${nwo}` : undefined);
  return (
    <RepoFrame owner={owner} name={name} view="discussions" item={`#${number}`}>
      <div className="max-w-[860px]">
        {data ? (
          <Thread discussion={data} queryKey={query.queryKey} repo={nwo} />
        ) : error || data === null ? (
          <div className="py-4 text-[13px]">
            <p className="text-danger">{error?.message ?? 'Discussion not found.'}</p>
            <Button className="mt-4" onClick={openClassic}>
              Open in classic GitHub
            </Button>
          </div>
        ) : (
          <Skeleton className="h-80 rounded-xl" />
        )}
      </div>
    </RepoFrame>
  );
}

function Thread({ discussion: d, queryKey, repo }: { discussion: Discussion; queryKey: QueryKey; repo: string }) {
  const hidden = d.comments.totalCount - d.comments.nodes.length;
  return (
    <>
      <h1 className="text-[24px] leading-tight font-semibold tracking-tight">
        <span data-private="titles">{d.title}</span> <span className="font-normal text-subtle">#{d.number}</span>
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-muted">
        <a href={`/${repo}/discussions/categories/${d.category.slug}`} className="flex h-6 items-center gap-1.5 rounded-full border border-line px-2.5 text-[12px] hover:text-fg">
          <span dangerouslySetInnerHTML={{ __html: d.category.emojiHTML }} />
          {d.category.name}
        </a>
        {d.isAnswered && (
          <span className="flex items-center gap-1 text-[12.5px] font-medium text-success">
            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5" />
            Answered
          </span>
        )}
        {d.closed && <span className="text-[12.5px] font-medium">Closed</span>}
        {d.author && (
          <a href={`/${d.author.login}`} className="flex items-center gap-1.5 font-medium text-fg hover:underline">
            <Avatar src={d.author.avatarUrl} size={18} />
            {d.author.login}
          </a>
        )}
        <span title={fullDate(d.createdAt)}>started this {timeAgo(d.createdAt)}</span>
        <span className="flex items-center gap-1 text-subtle" title="Upvotes">
          · <HugeiconsIcon icon={ArrowUp02Icon} className="size-3" />
          {d.upvoteCount}
        </span>
        <span className="flex items-center gap-1 text-subtle">
          · <HugeiconsIcon icon={Comment01Icon} className="size-3" />
          {d.comments.totalCount}
        </span>
      </div>

      <div className="mt-6 flex flex-col">
        <CommentCard author={d.author} createdAt={d.createdAt} html={d.bodyHTML} meta={{ url: d.url, lastEditedAt: d.lastEditedAt }} />
        {d.comments.nodes.map((comment) => (
          <CommentThread key={comment.id} comment={comment} discussion={d} queryKey={queryKey} repo={repo} />
        ))}
        {hidden > 0 && <MoreOnGitHub count={hidden} noun="comments" className="px-1 py-2" />}
      </div>

      {d.locked ? (
        <p className="mt-4 flex items-center gap-2 text-[13px] text-muted">
          <HugeiconsIcon icon={SquareLock01Icon} className="size-4" />
          This discussion is locked. Only people with access to the repository can comment.
        </p>
      ) : (
        <div className="mt-4">
          <Reply discussionId={d.id} queryKey={queryKey} repo={repo} placeholder="Write a comment… Markdown supported" label="Comment" />
        </div>
      )}
    </>
  );
}

/** A comment (marked when it's the chosen answer), its replies, and a reply box on request. */
function CommentThread({ comment, discussion, queryKey, repo }: { comment: DiscussionComment; discussion: Discussion; queryKey: QueryKey; repo: string }) {
  const [replying, setReplying] = useState(false);
  const hiddenReplies = comment.replies.totalCount - comment.replies.nodes.length;
  return (
    <div className="flex flex-col">
      {comment.isAnswer && (
        <span className="mt-3 -mb-1 ml-11 flex items-center gap-1 text-[12px] font-medium text-success">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5" />
          Marked as the answer
        </span>
      )}
      <CommentCard author={comment.author} createdAt={comment.createdAt} html={comment.bodyHTML} meta={comment} />
      {comment.replies.nodes.map((reply) => (
        <CommentCard key={reply.id} nested author={reply.author} createdAt={reply.createdAt} html={reply.bodyHTML} meta={reply} />
      ))}
      {hiddenReplies > 0 && <MoreOnGitHub count={hiddenReplies} noun="replies" className="py-1 pl-11" />}
      {!discussion.locked &&
        (replying ? (
          <div className="py-2 pl-11">
            <Reply discussionId={discussion.id} replyTo={comment.id} queryKey={queryKey} repo={repo} placeholder="Write a reply…" label="Reply" onDone={() => setReplying(false)} />
          </div>
        ) : (
          <button type="button" onClick={() => setReplying(true)} className="ml-11 w-fit cursor-pointer py-1 text-[12.5px] text-muted hover:text-fg">
            Reply
          </button>
        ))}
    </div>
  );
}

/**
 * The comment box for the discussion (or, with `replyTo`, for a reply to that comment). Its text is a Draft, so it
 * stays after navigation and reload. ⌘↵ sends.
 */
function Reply({ discussionId, replyTo, queryKey, repo, placeholder, label, onDone }: {
  discussionId: string;
  replyTo?: string;
  queryKey: QueryKey;
  repo: string;
  placeholder: string;
  label: string;
  onDone?: () => void;
}) {
  const [body, setBody, clearBody] = useDraft(replyTo ? `${discussionId}:${replyTo}` : discussionId);
  const send = usePrMutation(queryKey);
  const text = body.trim();
  const submit = () => {
    if (!text || send.isPending) return;
    send.mutate(
      { query: ADD_COMMENT, variables: { id: discussionId, body: text, replyTo: replyTo ?? null } },
      {
        onSuccess: () => {
          clearBody();
          onDone?.();
        },
      },
    );
  };
  return (
    <CommentBox value={body} onChange={setBody} onSubmit={submit} onClose={onDone} autoFocus={!!replyTo} rows={replyTo ? 3 : 4} repo={repo} placeholder={placeholder}>
      <Button className="ml-auto" size="sm" variant="primary" disabled={!text} loading={send.isPending} onClick={submit}>
        {label}
        <span className="flex gap-0.5 opacity-70">
          <Kbd className="h-4 min-w-4 border-white/25 bg-white/10 text-[10px] text-white">⌘</Kbd>
          <Kbd className="h-4 min-w-4 border-white/25 bg-white/10 text-[10px] text-white">↵</Kbd>
        </span>
      </Button>
    </CommentBox>
  );
}
