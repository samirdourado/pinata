"use client";

import { ReactNode, useEffect, useSyncExternalStore } from "react";
import { iPost } from "@/interface/post";
import {
  ensureAuthorPosts,
  ensureFeed,
  ensurePinataPage,
  ensurePlatformPinata,
  ensurePost,
  ensureProfile,
  ensureRecentWinners,
  ensureRules,
  ensureUserComments,
  getServerSocialSnapshot,
  getSocialSnapshot,
  subscribeSocial,
} from "@/utils/socialStore";

export function SocialProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/**
 * The whole social store (posts, profiles, Piñatas), shared by every view.
 * The server snapshot is empty, so the first render is the loading state on
 * both sides and hydration always matches.
 */
export function useSocialState() {
  return useSyncExternalStore(subscribeSocial, getSocialSnapshot, getServerSocialSnapshot);
}

function postsByIds(posts: Record<string, iPost>, ids: string[] | null | undefined) {
  return ids ? ids.map((id) => posts[id]).filter(Boolean) : null;
}

/** Newest posts; null while loading. */
export function useFeed() {
  const state = useSocialState();
  useEffect(() => ensureFeed(), [state.feed]);
  return { posts: postsByIds(state.posts, state.feed), error: state.errors.feed };
}

/** A post with all its comments (it shows the feed copy until they arrive). */
export function usePost(id: string) {
  const state = useSocialState();
  const post = state.posts[id];
  useEffect(() => ensurePost(id), [id, post?.hasAllComments]);
  return { post, error: state.errors[`post:${id}`] };
}

export function useAuthorPosts(username: string) {
  const state = useSocialState();
  const ids = state.authorPosts[username];
  useEffect(() => ensureAuthorPosts(username), [username, ids]);
  return { posts: postsByIds(state.posts, ids), error: state.errors[`author:${username}`] };
}

/** undefined while loading, null when the profile does not exist. */
export function useProfile(username: string) {
  const state = useSocialState();
  const profile = state.profiles[username];
  useEffect(() => ensureProfile(username), [username, profile]);
  return { profile, error: state.errors[`profile:${username}`] };
}

export function usePinataPage(username: string) {
  const state = useSocialState();
  const page = state.pinatas[username];
  useEffect(() => ensurePinataPage(username), [username, page]);
  return { page, error: state.errors[`pinata:${username}`] };
}

export function useUserComments(username: string) {
  const state = useSocialState();
  const comments = state.userComments[username];
  useEffect(() => ensureUserComments(username), [username, comments]);
  return { comments, error: state.errors[`comments:${username}`] };
}

export function usePlatformPinata() {
  const state = useSocialState();
  useEffect(() => ensurePlatformPinata(), [state.platformPinata]);
  return { page: state.platformPinata, error: state.errors.platform };
}

/** Latest winners of every Piñata. */
export function useRecentWinners() {
  const state = useSocialState();
  useEffect(() => ensureRecentWinners(), [state.recentWinners]);
  return { winners: state.recentWinners, error: state.errors.winners };
}

export function useRules() {
  const state = useSocialState();
  useEffect(() => ensureRules(), [state.rules]);
  return state.rules;
}
