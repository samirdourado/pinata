"use client";

import Image from "next/image";
import { MonthlyCountdown } from "@/components/MonthlyCountdown";
import { PinataProgress } from "@/components/PinataProgress";
import { usePlatformPinata, useRules } from "@/components/SocialProvider";
import { formatSol, lamportsToSol } from "@/utils/solana";

/** The platform Piñata, read live from Solana through the API. */
export const PinataPoolCard = () => {
  const { page, error } = usePlatformPinata();
  const rules = useRules();
  const pool = page?.active;
  const percent = pool ? Math.min(Math.floor((pool.prizeLamports / pool.targetLamports) * 100), 100) : 0;
  const winners = rules?.platformWinners ?? 3;
  const poolShare = rules ? rules.platformPoolBps / 100 : 20;

  return (
    <section className="w-full rounded-2xl bg-card border border-card-border p-6 shadow-sm relative overflow-hidden transition-all">
      <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10 max-w-6xl">
        <div className="flex-1 space-y-3 text-center md:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 text-accent text-xs font-bold border border-pink-500/20">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
            {pool?.status === "open" || !pool ? "Monthly draw active" : "Drawing winners"}
          </div>

          <h2 className="text-3xl font-black tracking-tight text-foreground flex items-center justify-center md:justify-start gap-2">
            <Image
              alt="Pinata image."
              src="/pinataB.png"
              width={20}
              height={20}
            />{" "}
            Piñata Pool
          </h2>

          <p className="text-sm text-muted max-w-lg">
            {poolShare}% of every paid comment feeds the Piñata Pool on Solana. It bursts when
            it reaches its target, or on the first day of the month, and {winners} different
            commenters share the prize.
          </p>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="flex items-center justify-center md:justify-start gap-6 pt-2">
            <div>
              <span className="text-xs text-muted uppercase font-semibold block">
                Prize pool
              </span>
              <span className="text-2xl font-black text-primary">
                {pool ? formatSol(pool.prizeLamports) : "..."}
              </span>
            </div>

            <div className="h-8 w-px bg-card-border" />

            <div>
              <span className="text-xs text-muted uppercase font-semibold block">
                Tickets
              </span>
              <span className="text-xl font-bold text-foreground">
                {pool ? `${pool.ticketCount} ${pool.ticketCount === 1 ? "comment" : "comments"}` : "..."}
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col items-center gap-3 rounded-xl border border-card-border bg-background p-5 text-center md:w-72">
          <div className="w-full">
            <span className="text-xs font-medium text-muted block mb-1">
              Draw on the first day of the month
            </span>
            <MonthlyCountdown />
          </div>

          <div className="flex w-full items-center gap-3 rounded-xl border border-card-border bg-card p-3">
            <Image
              alt="Pinata image"
              src="/pinataB.png"
              width={24}
              height={24}
              className="shrink-0"
            />

            <div className="flex-1 min-w-40 space-y-1">
              <div className="flex justify-between items-center text-xs font-semibold">
                <span className="text-(--text-muted)">
                  Pool target{pool ? ` · ${formatSol(pool.targetLamports)}` : ""}
                </span>
                <span className="text-primary font-bold">{pool ? `${percent}%` : "..."}</span>
              </div>

              <PinataProgress
                valueSol={pool ? lamportsToSol(pool.prizeLamports) : 0}
                targetSol={pool ? lamportsToSol(pool.targetLamports) : 1}
                thresholdPercent={pool ? pool.thresholdBps / 100 : 60}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
