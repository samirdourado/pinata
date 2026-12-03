"use client";

import Link from "next/link";
import { RelativeTime } from "@/components/RelativeTime";
import { iComment } from "@/interface/comment";
import { getAuthorName } from "@/utils/author";
import { formatSol, getExplorerTxUrl } from "@/utils/solana";

export const CommentItem = ({ comment }: { comment: iComment }) => {
  const { author } = comment;
  const name = getAuthorName(author);

  return (
    <article className="rounded-xl border border-card-border bg-background p-3.5">
      <div className="flex items-start gap-2.5">
        <img
          src={author.avatarUrl}
          alt=""
          className="h-7 w-7 shrink-0 rounded-full border border-card-border"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {author.username ? (
              <Link
                href={`/profile/${author.username}`}
                className="text-xs font-bold text-foreground hover:text-primary"
              >
                {name}
              </Link>
            ) : (
              <span className="text-xs font-bold text-foreground">{name}</span>
            )}
            <RelativeTime
              value={comment.createdAt}
              fallback=""
              className="text-[10px] text-muted"
            />
          </div>
          <p className="mt-1.5 whitespace-pre-wrap wrap-break-word text-xs leading-relaxed text-foreground">
            {comment.content}
          </p>
          {comment.txSignature ? (
            <a
              href={getExplorerTxUrl(comment.txSignature)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-[10px] font-mono font-semibold text-success hover:underline"
            >
              ✓ Paid: {formatSol(comment.amountLamports)} · view transaction
            </a>
          ) : (
            <span className="mt-2 inline-block text-[10px] font-mono font-semibold text-success">
              ✓ Paid: {formatSol(comment.amountLamports)} (demo)
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
