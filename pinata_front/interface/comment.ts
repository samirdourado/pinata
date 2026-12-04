import { iAuthor } from "./author";

export interface iComment {
  id: string;
  postId: string;
  content: string;
  amountLamports: number;
  createdAt: string;
  /** Payment transaction */
  txSignature: string | null;
  author: iAuthor;
}
