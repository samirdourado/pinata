import { iAuthor } from "./author";

/** A Piñata round, read live from Solana by the API. */
export interface iPinata {
  address: string;
  round: number;
  status: "open" | "drawing" | "drawn";
  targetLamports: number;
  thresholdBps: number;
  thresholdLamports: number;
  prizeLamports: number;
  ticketCount: number;
}

export interface iPinataWinner {
  kind: "creator" | "platform";
  prizeLamports: number;
  txSignature: string | null;
  wonAt: string;
  winner: iAuthor;
}

export interface iPinataPage {
  /** The open (or drawing) round, if any */
  active: iPinata | null;
  winners: iPinataWinner[];
}

/** Rules from the program's on-chain Config. */
export interface iRules {
  minCommentLamports: number;
  creatorBps: number;
  creatorPinataBps: number;
  platformPoolBps: number;
  platformBps: number;
}
