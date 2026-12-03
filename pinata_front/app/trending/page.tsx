"use client";

import { useState } from "react";
import { FeedPosts } from "@/components/FeedPosts";
import { useFeed } from "@/components/SocialProvider";
import { PostSort, sortPosts } from "@/utils/sortPosts";

export default function TrendingPage() {
  const { posts, error } = useFeed();
  const [sort, setSort] = useState<PostSort>("score");
  const trendingPosts = posts ? sortPosts(posts, sort) : null;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-8 xl:px-0">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase text-accent">Community</p>
          <h1 className="mt-1 text-2xl font-black text-foreground">
            Trending Posts
          </h1>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as PostSort)}
            className="max-w-52 rounded-lg border border-card-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="score">Vote balance</option>
            <option value="upvotes">Most upvotes</option>
            <option value="downvotes">Most downvotes</option>
            <option value="comments-most">Most comments</option>
            <option value="comments-least">Fewest comments</option>
            <option value="paid-most">Most SOL paid</option>
            <option value="paid-least">Least SOL paid</option>
          </select>
        </label>
      </header>
      <section aria-label="Trending posts" className="space-y-4">
        <FeedPosts posts={trendingPosts} error={error} />
      </section>
    </main>
  );
}
