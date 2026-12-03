"use client";

import { useState } from "react";
import Link from "next/link";
import { CommentItem } from "@/components/CommentItem";
import { PostActions } from "@/components/PostActions";
import { PostComposer } from "@/components/PostComposer";
import { PostDetailModal } from "@/components/PostDetailModal";
import { RelativeTime } from "@/components/RelativeTime";
import { useRules, useSocialState } from "@/components/SocialProvider";
import { iPost } from "@/interface/post";
import { getAuthorName } from "@/utils/author";
import { formatSol } from "@/utils/solana";

interface PostCardProps {
  post: iPost;
}

export const PostCard = ({ post: fallbackPost }: PostCardProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  // The store copy, so votes and new comments made elsewhere show up here
  const post = useSocialState().posts[fallbackPost.id] ?? fallbackPost;
  const rules = useRules();
  const authorName = getAuthorName(post.author);
  const hiddenComments = post.commentCount - Math.min(post.comments.length, 2);

  return (
    <article className="w-full space-y-4 rounded-2xl border border-card-border bg-card p-5 shadow-sm md:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={post.author.avatarUrl}
            alt=""
            className="h-10 w-10 shrink-0 rounded-full border border-card-border bg-background"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5">
              <Link
                href={`/profile/${post.author.username}`}
                className="truncate text-sm font-bold text-foreground hover:text-primary"
              >
                {authorName}
              </Link>
              <span className="text-xs text-muted">@{post.author.username}</span>
            </div>
            <RelativeTime value={post.createdAt} fallback="" className="text-xs text-muted" />
          </div>
        </div>
        <span className="shrink-0 rounded-md border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          Open comment{rules ? ` · min. ${formatSol(rules.minCommentLamports)}` : ""}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="block w-full whitespace-pre-wrap wrap-break-word text-left text-sm leading-relaxed text-foreground hover:text-primary md:text-base"
        aria-label={`Open post by ${authorName}`}
      >
        {post.content}
      </button>

      <PostActions post={post} />

      {post.comments.length > 0 && (
        <div className="space-y-2 border-t border-card-border pt-3">
          {post.comments.slice(0, 2).map((comment) => (
            <CommentItem key={comment.id} comment={comment} />
          ))}
          {hiddenComments > 0 && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold text-primary hover:bg-primary/5"
              aria-label={`Read more ${hiddenComments} comments`}
            >
              <span>↓</span>
              <span>View more {hiddenComments} comments</span>
            </button>
          )}
        </div>
      )}

      <PostComposer post={post} />

      {isModalOpen && (
        <PostDetailModal
          postId={post.id}
          fallbackPost={post}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </article>
  );
};
