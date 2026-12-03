"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { iPost } from "@/interface/post";
import { votePost } from "@/utils/socialStore";
import { formatSol } from "@/utils/solana";

interface PostActionsProps {
  post: iPost;
}

export const PostActions = ({ post }: PostActionsProps) => {
  const { user } = useAuth();
  const [isVoting, setIsVoting] = useState(false);
  const [error, setError] = useState("");

  const vote = async (value: 1 | -1) => {
    if (!user) {
      setError("Sign in with your wallet to vote.");
      return;
    }
    setError("");
    setIsVoting(true);
    try {
      await votePost(post.id, value);
    } catch (voteError) {
      setError(voteError instanceof Error ? voteError.message : "Could not save your vote.");
    } finally {
      setIsVoting(false);
    }
  };

  return (
    <div className="border-t border-card-border pt-3 text-xs text-muted">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`Upvote, ${post.likes} votes`}
            aria-pressed={post.myVote === 1}
            onClick={() => vote(1)}
            disabled={isVoting}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors disabled:opacity-60 ${
              post.myVote === 1
                ? "border-primary bg-primary/10 font-bold text-primary"
                : "border-card-border text-foreground hover:border-primary"
            }`}
          >
            ▲ <span>{post.likes}</span>
          </button>
          <button
            type="button"
            aria-label={`Downvote, ${post.dislikes} votes`}
            aria-pressed={post.myVote === -1}
            onClick={() => vote(-1)}
            disabled={isVoting}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors disabled:opacity-60 ${
              post.myVote === -1
                ? "border-red-500 bg-red-500/10 font-bold text-red-500"
                : "border-card-border text-foreground hover:border-red-500"
            }`}
          >
            ▼ <span>{post.dislikes}</span>
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-medium">
            💬 {post.commentCount}{" "}
            {post.commentCount === 1 ? "comment" : "comments"}
          </span>
          <span className="font-semibold text-primary">
            {formatSol(post.commentsLamports, 3)} paid
          </span>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  );
};
