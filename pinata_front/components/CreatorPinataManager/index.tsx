"use client";

import { FormEvent, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { CreatorPinataStatus } from "@/components/CreatorPinataStatus";
import { usePinataPage, useRules } from "@/components/SocialProvider";
import {
  burstCreatorPinata,
  openCreatorPinata,
  reloadPinataPage,
  settleCreatorPinata,
} from "@/utils/socialStore";
import { lamportsToSol, shortenAddress, solToLamports } from "@/utils/solana";
import { getTransactionErrorMessage } from "@/utils/walletErrors";

/** While the oracle draws (a few seconds), the Piñata is read again this often. */
const DRAW_REFRESH_MS = 3000;

interface CreatorPinataManagerProps {
  username: string;
  /** The account's wallet: it owns the Piñata and signs its transactions */
  wallet: string;
}

/**
 * The owner's Piñata on the dashboard: open one, burst it, and pay the winner.
 * Each action is a transaction signed by the connected wallet.
 */
export const CreatorPinataManager = ({ username, wallet }: CreatorPinataManagerProps) => {
  const { page } = usePinataPage(username);
  const rules = useRules();
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const [targetSol, setTargetSol] = useState("1");
  const [thresholdPercent, setThresholdPercent] = useState("60");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const active = page?.active;
  const isDrawing = active?.status === "drawing";

  // The VRF oracle answers within seconds: keep reading until the winner is drawn
  useEffect(() => {
    if (!isDrawing) return;
    const interval = window.setInterval(() => reloadPinataPage(username), DRAW_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [isDrawing, username]);

  const run = async (action: string, task: () => Promise<void>) => {
    setError("");
    if (!publicKey) {
      setError("Connect your wallet (Connect Wallet, at the top) to sign this transaction.");
      return;
    }
    setBusyAction(action);
    try {
      await task();
    } catch (actionError) {
      setError(getTransactionErrorMessage(actionError, "The transaction did not go through."));
    } finally {
      setBusyAction(null);
    }
  };

  const walletInput = () => ({ wallet: publicKey!, connection, sendTransaction });

  const minTargetSol = rules ? lamportsToSol(rules.creatorTargetMinLamports) : null;
  const maxTargetSol = rules ? lamportsToSol(rules.creatorTargetMaxLamports) : null;
  const minPercent = rules ? rules.creatorThresholdMinBps / 100 : null;
  const maxPercent = rules ? rules.creatorThresholdMaxBps / 100 : null;

  const handleOpen = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rules || !page || page.nextRound === null) return;
    const target = Number(targetSol);
    const percent = Number(thresholdPercent);
    if (!Number.isFinite(target) || target < minTargetSol! || target > maxTargetSol!) {
      setError(`The target must be between ${minTargetSol} and ${maxTargetSol} SOL.`);
      return;
    }
    if (!Number.isInteger(percent) || percent < minPercent! || percent > maxPercent!) {
      setError(`The early-burst minimum must be a whole number from ${minPercent}% to ${maxPercent}%.`);
      return;
    }
    void run("open", () =>
      openCreatorPinata(username, page.nextRound!, solToLamports(target), percent * 100, walletInput()),
    );
  };

  const message = error && (
    <p role="alert" className="mt-3 text-xs text-red-500">
      {error}
    </p>
  );
  const wrongWallet = publicKey && publicKey.toBase58() !== wallet;

  if (!page || !rules) {
    return <CreatorPinataStatus username={username} isOwner />;
  }

  if (!active) {
    return (
      <form onSubmit={handleOpen} noValidate className="space-y-3">
        <p className="text-xs leading-relaxed text-muted">
          Open your Piñata to start receiving paid comments.{" "}
          {rules.creatorPinataBps / 100}% of each comment on your posts fills it, and one
          commenter wins it. Once open, its settings cannot change.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-foreground">
            Target (SOL)
            <input
              type="number"
              min={minTargetSol ?? undefined}
              max={maxTargetSol ?? undefined}
              step="0.01"
              value={targetSol}
              onChange={(event) => setTargetSol(event.target.value)}
              className="mt-1 w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="text-xs font-semibold text-foreground">
            Early burst at (%)
            <input
              type="number"
              min={minPercent ?? undefined}
              max={maxPercent ?? undefined}
              step="1"
              value={thresholdPercent}
              onChange={(event) => setThresholdPercent(event.target.value)}
              className="mt-1 w-full rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
        </div>
        <p className="text-[11px] text-muted">
          It bursts on its own at 100%. From the early-burst minimum, you can burst it yourself.
        </p>
        <button
          type="submit"
          disabled={busyAction !== null || Boolean(wrongWallet)}
          className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busyAction === "open" ? "Approve in your wallet..." : "Create Piñata"}
        </button>
        {message}
      </form>
    );
  }

  const canBurst = active.status === "open" && active.prizeLamports >= active.thresholdLamports;

  return (
    <div className="space-y-3">
      <CreatorPinataStatus username={username} isOwner />

      {active.status === "open" && (
        <>
          {canBurst && active.ticketCount === 0 && (
            <p className="text-[11px] text-muted">
              Nobody has a ticket yet: bursting now sends half of the prize to the platform and
              half to the platform Piñata.
            </p>
          )}
          <button
            type="button"
            onClick={() =>
              run("burst", () => burstCreatorPinata(username, active.address, walletInput()))
            }
            disabled={!canBurst || busyAction !== null || Boolean(wrongWallet)}
            className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busyAction === "burst" ? "Approve in your wallet..." : "Burst Piñata"}
          </button>
        </>
      )}

      {active.status === "drawn" && (
        <>
          <p className="text-xs text-foreground">
            {active.winners.length
              ? `Winner: ${active.winners.map((winner) => shortenAddress(winner)).join(", ")}`
              : "No eligible tickets: the prize goes half to the platform, half to the platform Piñata."}
          </p>
          <button
            type="button"
            onClick={() =>
              run("settle", () =>
                settleCreatorPinata(username, wallet, active.address, active.winners, walletInput()),
              )
            }
            disabled={busyAction !== null}
            className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busyAction === "settle"
              ? "Approve in your wallet..."
              : active.winners.length
                ? "Pay the winner"
                : "Close the Piñata"}
          </button>
        </>
      )}

      {wrongWallet && (
        <p className="text-xs text-red-500">
          The connected wallet is not the one of this account.
        </p>
      )}
      {message}
    </div>
  );
};
