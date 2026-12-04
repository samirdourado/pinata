"use client";

import { PinataPoolCard } from "@/components/PinataPoolCard";
import { FeedPosts } from "@/components/FeedPosts";
import { useFeed, useRecentWinners, useRules } from "@/components/SocialProvider";
import { WalletStatusCard } from "@/components/WalletStatusCard";
import { getAuthorName } from "@/utils/author";
import { formatSol } from "@/utils/solana";
import { sortPosts } from "@/utils/sortPosts";

export default function Home() {
  const { posts, error } = useFeed();
  const { winners, error: winnersError } = useRecentWinners();
  const rules = useRules();
  const trendingPosts = posts && sortPosts(posts, "score").slice(0, 3);
  // Totals over the posts in the feed (demo comments included)
  const paidComments = posts?.reduce((total, post) => total + post.commentCount, 0);
  const paidLamports = posts?.reduce((total, post) => total + post.commentsLamports, 0);
  const creatorsLamports =
    paidLamports !== undefined && rules ? (paidLamports * rules.creatorBps) / 10_000 : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 xl:px-0 py-6 space-y-6">
        <PinataPoolCard />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <section className="lg:col-span-2 space-y-4">
            <h3 className="text-lg font-bold text-foreground flex items-center justify-between">
              <span>🔥 Trending Posts</span>
              <span className="text-xs font-normal text-muted">
                Filtered by engagement and votes
              </span>
            </h3>

            <FeedPosts posts={trendingPosts} error={error} />
          </section>

          <aside className="space-y-4">
            <div className="rounded-2xl bg-card border border-card-border p-5 shadow-sm space-y-3">
              <h4 className="font-bold text-sm text-foreground">
                💡 How does Pinata work?
              </h4>

              <ul className="text-xs text-muted space-y-2 leading-relaxed">
                <li className="flex gap-2">
                  <span>1.</span>
                  <span>
                    <strong>No spam:</strong> pay a small symbolic fee to
                    publish each comment.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span>2.</span>
                  <span>
                    <strong>Fair split:</strong> on Solana, the fee is shared
                    between the post creator, the creator&apos;s Piñata, the
                    Piñata Pool, and the platform.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span>3.</span>
                  <span>
                    <strong>Reward:</strong> each comment is a ticket. When a
                    Piñata bursts, a verifiable random draw picks the winners
                    among the commenters.
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl bg-card border border-card-border p-5 shadow-sm space-y-2">
              <h4 className="font-bold text-sm text-foreground">
                📊 Protocol Statistics
              </h4>
              <div className="text-xs text-muted space-y-1">
                <p>
                  Paid comments:{" "}
                  <strong className="text-foreground">
                    {paidComments ?? "..."}
                  </strong>
                </p>
                <p>
                  Paid to creators:{" "}
                  <strong className="text-primary">
                    {creatorsLamports === undefined ? "..." : formatSol(creatorsLamports, 3)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-card border border-card-border p-5 shadow-sm space-y-3">
              <h4 className="font-bold text-sm text-foreground">
                🏆 Recent winners
              </h4>
              {winnersError ? (
                <p className="text-xs text-red-500">{winnersError}</p>
              ) : !winners ? (
                <p role="status" className="text-xs text-muted">
                  Loading...
                </p>
              ) : winners.length ? (
                <ul className="space-y-3">
                  {winners.map((item) => (
                    <li
                      key={`${item.wonAt}-${item.winner.wallet}`}
                      className="flex items-center gap-3"
                    >
                      <img
                        src={item.winner.avatarUrl}
                        alt=""
                        className="w-9 h-9 rounded-full border border-card-border bg-background"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {getAuthorName(item.winner)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {item.kind === "platform" ? "Piñata Pool" : "Creator Piñata"}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-success">
                        {formatSol(item.prizeLamports, 3)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">No draws yet.</p>
              )}
            </div>

            <WalletStatusCard />
          </aside>
        </div>
      </main>
    </div>
  );
}
