import { PostCard } from "@/components/PostCard";
import { iPost } from "@/interface/post";

interface FeedPostsProps {
  /** null while loading */
  posts: iPost[] | null;
  error?: string;
  emptyMessage?: string;
}

/** A list of post cards with its loading, error and empty states. */
export const FeedPosts = ({ posts, error, emptyMessage = "No posts yet." }: FeedPostsProps) => {
  if (error) {
    return (
      <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    );
  }
  if (!posts) {
    return (
      <p role="status" className="py-6 text-center text-sm text-muted">
        Loading posts...
      </p>
    );
  }
  if (!posts.length) {
    return (
      <div className="rounded-xl border border-dashed border-card-border px-5 py-10 text-center text-sm text-muted">
        {emptyMessage}
      </div>
    );
  }
  return (
    <>
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </>
  );
};
