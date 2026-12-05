"use client";

import { PinataProgress } from "@/components/PinataProgress";
import { usePinataPage } from "@/components/SocialProvider";
import { formatSol, lamportsToSol } from "@/utils/solana";

interface CreatorPinataStatusProps {
  username: string;
  /** Wording for the owner ("your posts") instead of a visitor */
  isOwner?: boolean;
}

/** A creator's open Piñata, read from Solana through the API. */
export const CreatorPinataStatus = ({ username, isOwner = false }: CreatorPinataStatusProps) => {
  const { page, error } = usePinataPage(username);

  if (error) {
    return <p className="text-xs text-red-500">{error}</p>;
  }
  if (!page) {
    return (
      <p role="status" className="text-xs text-muted">
        Loading Piñata...
      </p>
    );
  }
  if (!page.active) {
    return (
      <p className="text-xs leading-relaxed text-muted">
        {isOwner
          ? "You have no open Piñata yet, so your posts cannot receive paid comments. Opening one from Pinata is coming soon."
          : "No open Piñata yet, so these posts cannot receive paid comments."}
      </p>
    );
  }

  const { status, prizeLamports, targetLamports, thresholdLamports, thresholdBps, ticketCount } =
    page.active;
  const missingPercent = Math.max(
    0,
    Math.ceil(((thresholdLamports - prizeLamports) / targetLamports) * 100),
  );
  const statusText =
    status === "drawing"
      ? "Burst! Waiting for the verifiable random draw..."
      : status === "drawn"
        ? "Winner drawn. The prize is being paid automatically."
        : prizeLamports >= thresholdLamports
          ? isOwner
            ? "Your Piñata reached your early-burst minimum."
            : "The owner can burst this Piñata now."
          : `${missingPercent}% more to reach the early-burst minimum.`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <span className="text-foreground">
          {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}
        </span>
        <span className="text-primary">
          {formatSol(prizeLamports)} / {formatSol(targetLamports)}
        </span>
      </div>
      <PinataProgress
        valueSol={lamportsToSol(prizeLamports)}
        targetSol={lamportsToSol(targetLamports)}
        thresholdPercent={thresholdBps / 100}
      />
      <p className="text-[11px] text-muted">{statusText}</p>
    </div>
  );
};
