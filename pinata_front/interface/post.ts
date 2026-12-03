import { iAuthor } from "./author";
import { iComment } from "./comment";

export interface iPost {
  id: string;
  content: string;
  createdAt: string;
  author: iAuthor;
  likes: number;
  dislikes: number;
  /** The signed-in account's vote */
  myVote: 1 | -1 | null;
  commentCount: number;
  /** Sum of the confirmed comment payments */
  commentsLamports: number;
  /** Newest first: a preview in the feed, all of them once the post is opened */
  comments: iComment[];
  hasAllComments: boolean;
}
