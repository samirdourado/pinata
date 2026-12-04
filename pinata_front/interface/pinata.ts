import { iAuthor } from "./author";

/** A Piñata round, read live from Solana by the API. */
interface iPinata {
  address: string;
  round: number;
  /** open: takes comments; drawing: waiting for the VRF oracle; drawn: winners chosen, not paid yet */
  status: "open" | "drawing" | "drawn";
  targetLamports: number;
  thresholdBps: number;
  thresholdLamports: number;
  prizeLamports: number;
  ticketCount: number;
  /** Winner wallets, once drawn */
  winners: string[];
}

export interface iPinataWinner {
  kind: "creator" | "platform";
  prizeLamports: number;
  txSignature: string | null;
  wonAt: string;
  winner: iAuthor;
}

export interface iPinataPage {
  /** The active round (open, drawing, or drawn and not paid yet), if any */
  active: iPinata | null;
  winners: iPinataWinner[];
  /** Creator Piñatas only: the round number to open next */
  nextRound: number | null;
}

/** Rules from the program's on-chain Config. */
export interface iRules {
  programId: string;
  platformWallet: string;
  minCommentLamports: number;
  creatorBps: number;
  creatorPinataBps: number;
  platformPoolBps: number;
  platformBps: number;
  creatorTargetMinLamports: number;
  creatorTargetMaxLamports: number;
  creatorThresholdMinBps: number;
  creatorThresholdMaxBps: number;
  platformTargetLamports: number;
  platformThresholdBps: number;
  platformWinners: number;
}
