/** Who wrote a post or comment. Anonymous commenters have only a wallet. */
export interface iAuthor {
  wallet: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string;
}
