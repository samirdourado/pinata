import { iPost } from "@/interface/post";

export type PostSort =
  | "score"
  | "upvotes"
  | "downvotes"
  | "comments-most"
  | "comments-least"
  | "paid-most"
  | "paid-least";

export function sortPosts(posts: iPost[], sort: PostSort): iPost[] {
  return [...posts].sort((first, second) => {
    let comparison = 0;

    switch (sort) {
      case "upvotes":
        comparison = second.likes - first.likes;
        break;
      case "downvotes":
        comparison = second.dislikes - first.dislikes;
        break;
      case "comments-most":
        comparison = second.commentCount - first.commentCount;
        break;
      case "comments-least":
        comparison = first.commentCount - second.commentCount;
        break;
      case "paid-most":
        comparison = second.commentsLamports - first.commentsLamports;
        break;
      case "paid-least":
        comparison = first.commentsLamports - second.commentsLamports;
        break;
      default:
        comparison =
          second.likes -
          second.dislikes -
          (first.likes - first.dislikes);
    }

    return (
      comparison ||
      second.createdAt.localeCompare(first.createdAt) ||
      first.id.localeCompare(second.id)
    );
  });
}
