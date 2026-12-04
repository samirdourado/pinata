"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { CreatorPinataManager } from "@/components/CreatorPinataManager";
import { RelativeTime } from "@/components/RelativeTime";
import {
  useAuthorPosts,
  usePinataPage,
  useUserComments,
} from "@/components/SocialProvider";
import { getAuthorName } from "@/utils/author";
import { formatSol } from "@/utils/solana";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isReady } = useAuth();

  useEffect(() => {
    if (isReady && !user) router.replace("/login");
  }, [isReady, router, user]);

  if (!isReady || !user) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <p role="status" className="text-sm text-muted">
          Loading your dashboard...
        </p>
      </main>
    );
  }

  return <Dashboard username={user.username} displayName={user.displayName} wallet={user.wallet} />;
}

function Dashboard({
  username,
  displayName,
  wallet,
}: {
  username: string;
  displayName: string;
  wallet: string;
}) {
  const { posts } = useAuthorPosts(username);
  const { comments, error: commentsError } = useUserComments(username);
  const { page: pinataPage } = usePinataPage(username);
  const paidLamports = comments?.reduce((total, comment) => total + comment.amountLamports, 0);
  const recentWinners = pinataPage?.winners ?? [];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-8 xl:px-0">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-primary">
            Community overview
          </p>
          <h1 className="mt-1 text-3xl font-black text-foreground">
            Dashboard
          </h1>
          <p className="mt-2 text-sm text-muted">
            Welcome back, {displayName}. Here is your Pinata activity.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/trending"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-card-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary"
          >
            Browse trending
          </Link>
          <Link
            href={`/profile/${username}`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
          >
            View profile
          </Link>
        </div>
      </section>

      <section
        aria-label="Your activity summary"
        className="grid gap-4 sm:grid-cols-3"
      >
        <article className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
          <p className="text-sm text-muted">Posts published</p>
          <p className="mt-2 text-3xl font-black text-foreground">
            {posts ? posts.length : "..."}
          </p>
        </article>
        <article className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
          <p className="text-sm text-muted">Paid comments</p>
          <p className="mt-2 text-3xl font-black text-foreground">
            {comments ? comments.length : "..."}
          </p>
        </article>
        <article className="rounded-2xl border border-card-border bg-card p-5 shadow-sm">
          <p className="text-sm text-muted">Comment value</p>
          <p className="mt-2 text-3xl font-black text-foreground">
            {paidLamports === undefined ? "..." : formatSol(paidLamports, 3)}
          </p>
        </article>
      </section>

      <section className="grid items-start gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-card-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Your paid comments
                </h2>
                <p className="mt-1 text-xs text-muted">
                  The latest comments your wallet paid for
                </p>
              </div>
              <Link
                href={`/profile/${username}`}
                className="text-sm font-semibold text-primary hover:underline"
              >
                All your posts
              </Link>
            </div>
            {commentsError ? (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {commentsError}
              </p>
            ) : !comments ? (
              <p role="status" className="mt-4 text-sm text-muted">
                Loading...
              </p>
            ) : comments.length ? (
              <ul className="mt-4 divide-y divide-card-border">
                {comments.slice(0, 5).map((comment) => (
                  <li key={comment.id} className="py-4 first:pt-3 last:pb-1">
                    <p className="text-[11px] font-semibold text-primary">
                      You paid {formatSol(comment.amountLamports)} ·{" "}
                      <RelativeTime value={comment.createdAt} fallback="" />
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-foreground">
                      {comment.content}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-card-border px-4 py-8 text-center">
                <p className="text-sm font-semibold text-foreground">
                  No paid comments yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Browse the feed to join a conversation.
                </p>
                <Link
                  href="/"
                  className="mt-3 inline-flex text-sm font-bold text-primary hover:underline"
                >
                  Open home feed
                </Link>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-card-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3">
              <Image src="/pinataA.png" alt="" width={34} height={34} />
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Recent rewards
                </h2>
                <p className="text-xs text-muted">Your Piñata draws</p>
              </div>
            </div>
            {recentWinners.length ? (
              <ul className="mt-3 divide-y divide-card-border">
                {recentWinners.map((winner) => (
                  <li
                    key={`${winner.wonAt}-${winner.winner.wallet}`}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {getAuthorName(winner.winner)} won
                      </p>
                      <p className="text-xs text-muted">
                        {new Date(winner.wonAt).toLocaleDateString("en-US")}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-success">
                      {formatSol(winner.prizeLamports, 3)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">
                Your Piñata has no draws yet.
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-card-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3">
              <Image src="/pinataB.png" alt="" width={38} height={38} />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold text-foreground">
                  Your Piñata
                </h2>
                <p className="text-xs text-muted">Creator rewards on Solana</p>
              </div>
            </div>
            <div className="mt-4">
              <CreatorPinataManager username={username} wallet={wallet} />
            </div>
          </section>

          <section className="rounded-2xl border border-card-border bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-foreground">Quick links</h2>
            <nav aria-label="Dashboard shortcuts" className="mt-3 grid gap-2">
              <Link
                href="/"
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background"
              >
                Home feed
              </Link>
              <Link
                href="/trending"
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background"
              >
                Trending posts
              </Link>
              <Link
                href={`/profile/${username}`}
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background"
              >
                Edit your profile
              </Link>
            </nav>
          </section>
        </aside>
      </section>
    </main>
  );
}
