import { iAuthor } from "./author";

export interface iComment {
  id: string;
  postId: string;
  content: string;
  amountLamports: number;
  createdAt: string;
  /** Payment transaction; null for demo comments, which were never paid on-chain */
  txSignature: string | null;
  author: iAuthor;
}
