import { iAuthor } from "@/interface/author";
import { shortenAddress } from "@/utils/solana";

/** Profile name, or the shortened wallet of someone who commented without an account. */
export function getAuthorName(author: iAuthor) {
  return author.displayName ?? shortenAddress(author.wallet);
}
