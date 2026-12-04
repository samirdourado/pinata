import { Connection, PublicKey } from "@solana/web3.js";
import { WalletAdapterProps } from "@solana/wallet-adapter-base";
import { iAuthor } from "@/interface/author";
import { iComment } from "@/interface/comment";
import { iPinataPage, iPinataWinner, iRules } from "@/interface/pinata";
import { iPost } from "@/interface/post";
import { iProfile } from "@/interface/profile";
import { apiRequest, ApiError } from "@/utils/apiClient";
import {
  ApiPayment,
  openCreatorPinataInstruction,
  payCommentInstruction,
  requestCreatorDrawInstruction,
  sendAndConfirm,
  settleCreatorPinataInstruction,
} from "@/utils/pinataProgram";

// ----- API shapes (snake_case, as pinata_back/api returns them) -----

interface ApiAuthor {
  wallet: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string;
}

interface ApiComment {
  id: string;
  post_id: string;
  content: string;
  amount_lamports: number;
  tx_signature: string | null;
  created_at: string;
  author: ApiAuthor;
}

interface ApiPost {
  id: string;
  content: string;
  created_at: string;
  author: ApiAuthor;
  likes: number;
  dislikes: number;
  my_vote: 1 | -1 | null;
  comment_count: number;
  comments_lamports: number;
  /** Feed only */
  recent_comments?: ApiComment[];
}

interface ApiPostDetail extends ApiPost {
  comments: ApiComment[];
}

interface ApiProfile {
  wallet: string;
  username: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  created_at: string;
}

interface ApiWinner {
  kind: "creator" | "platform";
  prize_lamports: number;
  tx_signature: string | null;
  won_at: string;
  winner: ApiAuthor;
}

interface ApiPinataPage {
  active: {
    address: string;
    round: number;
    status: "open" | "drawing" | "drawn";
    target_lamports: number;
    threshold_bps: number;
    threshold_lamports: number;
    prize_lamports: number;
    ticket_count: number;
    winners: string[];
  } | null;
  winners: ApiWinner[];
  /** Creator Piñatas only */
  next_round?: number;
}

interface ApiRules {
  program_id: string;
  platform_wallet: string;
  min_comment_lamports: number;
  creator_bps: number;
  creator_pinata_bps: number;
  platform_pool_bps: number;
  platform_bps: number;
  creator_target_min_lamports: number;
  creator_target_max_lamports: number;
  creator_threshold_min_bps: number;
  creator_threshold_max_bps: number;
  platform_target_lamports: number;
  platform_threshold_bps: number;
  platform_winners: number;
}

interface ApiVoteResult {
  likes: number;
  dislikes: number;
  my_vote: 1 | -1 | null;
}

const toAuthor = (author: ApiAuthor): iAuthor => ({
  wallet: author.wallet,
  username: author.username,
  displayName: author.display_name,
  avatarUrl: author.avatar_url,
});

const toComment = (comment: ApiComment): iComment => ({
  id: comment.id,
  postId: comment.post_id,
  content: comment.content,
  amountLamports: comment.amount_lamports,
  createdAt: comment.created_at,
  txSignature: comment.tx_signature,
  author: toAuthor(comment.author),
});

const toWinner = (winner: ApiWinner): iPinataWinner => ({
  kind: winner.kind,
  prizeLamports: winner.prize_lamports,
  txSignature: winner.tx_signature,
  wonAt: winner.won_at,
  winner: toAuthor(winner.winner),
});

const toPinataPage = (data: ApiPinataPage): iPinataPage => ({
  active: data.active && {
    address: data.active.address,
    round: data.active.round,
    status: data.active.status,
    targetLamports: data.active.target_lamports,
    thresholdBps: data.active.threshold_bps,
    thresholdLamports: data.active.threshold_lamports,
    prizeLamports: data.active.prize_lamports,
    ticketCount: data.active.ticket_count,
    winners: data.active.winners,
  },
  winners: data.winners.map(toWinner),
  nextRound: data.next_round ?? null,
});

function toPost(post: ApiPost, comments: ApiComment[], hasAllComments: boolean): iPost {
  return {
    id: post.id,
    content: post.content,
    createdAt: post.created_at,
    author: toAuthor(post.author),
    likes: post.likes,
    dislikes: post.dislikes,
    myVote: post.my_vote,
    commentCount: post.comment_count,
    commentsLamports: post.comments_lamports,
    comments: comments.map(toComment),
    hasAllComments,
  };
}

// ----- Store -----

interface SocialState {
  /** Every post loaded so far, by id, so a vote or comment shows up in every view */
  posts: Record<string, iPost>;
  /** Feed order (newest first); null until loaded */
  feed: string[] | null;
  /** Post ids of each author, newest first */
  authorPosts: Record<string, string[]>;
  /** null: no such profile */
  profiles: Record<string, iProfile | null>;
  /** Creator Piñatas, by username */
  pinatas: Record<string, iPinataPage>;
  platformPinata: iPinataPage | null;
  /** Latest winners of every Piñata, for the home page */
  recentWinners: iPinataWinner[] | null;
  /** Comments paid by each account */
  userComments: Record<string, iComment[]>;
  rules: iRules | null;
  /** Load errors, by resource key */
  errors: Record<string, string>;
}

const EMPTY_STATE: SocialState = {
  posts: {},
  feed: null,
  authorPosts: {},
  profiles: {},
  pinatas: {},
  platformPinata: null,
  recentWinners: null,
  userComments: {},
  rules: null,
  errors: {},
};

const FEED_SIZE = 100;

let state = EMPTY_STATE;
const listeners = new Set<() => void>();
/** Resources already requested since the last reset */
const requested = new Set<string>();
/** Bumped by resetSocial, so answers to requests made before it are dropped */
let generation = 0;

function publish(next: SocialState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Merges posts into the store. A feed preview never replaces a post's full comment list. */
function withPosts(current: SocialState, posts: iPost[]) {
  const merged = { ...current.posts };
  for (const post of posts) {
    const existing = merged[post.id];
    merged[post.id] =
      !post.hasAllComments && existing?.hasAllComments
        ? { ...post, comments: existing.comments, hasAllComments: true }
        : post;
  }
  return merged;
}

/** Requests a resource once (until the next reset) and records a failure under its key. */
function load(key: string, run: () => Promise<(current: SocialState) => SocialState>) {
  if (requested.has(key)) return;
  requested.add(key);
  const startedIn = generation;
  run()
    .then((update) => {
      if (startedIn === generation) publish(update(state));
    })
    .catch((error: unknown) => {
      if (startedIn !== generation) return;
      const message = error instanceof Error ? error.message : "Could not load the data.";
      publish({ ...state, errors: { ...state.errors, [key]: message } });
    });
}

export function getSocialSnapshot() {
  return state;
}

/** The server renders the loading state; the API is only called from the browser. */
export function getServerSocialSnapshot() {
  return EMPTY_STATE;
}

export function subscribeSocial(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Drops everything loaded, for example when the session changes (votes are per account). */
export function resetSocial() {
  generation += 1;
  requested.clear();
  publish(EMPTY_STATE);
}

// ----- Loaders (safe to call on every render: each runs once) -----

export function ensureFeed() {
  load("feed", async () => {
    const posts = await apiRequest<ApiPost[]>(`/posts?limit=${FEED_SIZE}`);
    const loaded = posts.map((post) => toPost(post, post.recent_comments ?? [], false));
    return (current) => ({
      ...current,
      posts: withPosts(current, loaded),
      feed: loaded.map((post) => post.id),
    });
  });
}

export function ensurePost(id: string) {
  load(`post:${id}`, async () => {
    const post = await apiRequest<ApiPostDetail>(`/posts/${id}`);
    return (current) => ({
      ...current,
      posts: withPosts(current, [toPost(post, post.comments, true)]),
    });
  });
}

export function ensureAuthorPosts(username: string) {
  load(`author:${username}`, async () => {
    const posts = await apiRequest<ApiPost[]>(
      `/posts?author=${encodeURIComponent(username)}&limit=${FEED_SIZE}`,
    );
    const loaded = posts.map((post) => toPost(post, post.recent_comments ?? [], false));
    return (current) => ({
      ...current,
      posts: withPosts(current, loaded),
      authorPosts: { ...current.authorPosts, [username]: loaded.map((post) => post.id) },
    });
  });
}

export function ensureProfile(username: string) {
  load(`profile:${username}`, async () => {
    let profile: iProfile | null = null;
    try {
      const data = await apiRequest<ApiProfile>(`/users/${encodeURIComponent(username)}`);
      profile = {
        wallet: data.wallet,
        username: data.username,
        displayName: data.display_name,
        avatarUrl: data.avatar_url,
        bio: data.bio,
        createdAt: data.created_at,
      };
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
    }
    return (current) => ({ ...current, profiles: { ...current.profiles, [username]: profile } });
  });
}

export function ensurePinataPage(username: string) {
  load(`pinata:${username}`, async () => {
    const data = await apiRequest<ApiPinataPage>(`/users/${encodeURIComponent(username)}/pinata`);
    const page = toPinataPage(data);
    return (current) => ({ ...current, pinatas: { ...current.pinatas, [username]: page } });
  });
}

/** Loads a creator's Piñata again, after a transaction changed it on-chain. */
export function reloadPinataPage(username: string) {
  requested.delete(`pinata:${username}`);
  ensurePinataPage(username);
}

export function ensurePlatformPinata() {
  load("platform", async () => {
    const page = toPinataPage(await apiRequest<ApiPinataPage>("/pinatas/platform"));
    return (current) => ({ ...current, platformPinata: page });
  });
}

export function ensureRecentWinners() {
  load("winners", async () => {
    const winners = await apiRequest<ApiWinner[]>("/pinatas/winners?limit=5");
    return (current) => ({ ...current, recentWinners: winners.map(toWinner) });
  });
}

export function ensureUserComments(username: string) {
  load(`comments:${username}`, async () => {
    const comments = await apiRequest<ApiComment[]>(
      `/users/${encodeURIComponent(username)}/comments`,
    );
    return (current) => ({
      ...current,
      userComments: { ...current.userComments, [username]: comments.map(toComment) },
    });
  });
}

export function ensureRules() {
  load("rules", async () => {
    const rules = await apiRequest<ApiRules>("/pinatas/rules");
    return (current) => ({
      ...current,
      rules: {
        programId: rules.program_id,
        platformWallet: rules.platform_wallet,
        minCommentLamports: rules.min_comment_lamports,
        creatorBps: rules.creator_bps,
        creatorPinataBps: rules.creator_pinata_bps,
        platformPoolBps: rules.platform_pool_bps,
        platformBps: rules.platform_bps,
        creatorTargetMinLamports: rules.creator_target_min_lamports,
        creatorTargetMaxLamports: rules.creator_target_max_lamports,
        creatorThresholdMinBps: rules.creator_threshold_min_bps,
        creatorThresholdMaxBps: rules.creator_threshold_max_bps,
        platformTargetLamports: rules.platform_target_lamports,
        platformThresholdBps: rules.platform_threshold_bps,
        platformWinners: rules.platform_winners,
      },
    });
  });
}

// ----- Actions -----

/** Publishes a post (needs a signed-in account with a profile). */
export async function createPost(content: string) {
  const data = await apiRequest<ApiPost>("/posts", { method: "POST", body: { content } });
  const post = toPost(data, [], true);
  const author = post.author.username;
  publish({
    ...state,
    posts: withPosts(state, [post]),
    feed: state.feed && [post.id, ...state.feed],
    authorPosts:
      author && state.authorPosts[author]
        ? { ...state.authorPosts, [author]: [post.id, ...state.authorPosts[author]] }
        : state.authorPosts,
  });
  return post;
}

/** Likes (1) or dislikes (-1); repeating the same vote removes it. */
export async function votePost(postId: string, value: 1 | -1) {
  const post = state.posts[postId];
  const result = await apiRequest<ApiVoteResult>(`/posts/${postId}/vote`, {
    method: "POST",
    body: { value: post?.myVote === value ? 0 : value },
  });
  const current = state.posts[postId];
  if (!current) return;
  publish({
    ...state,
    posts: {
      ...state.posts,
      [postId]: {
        ...current,
        likes: result.likes,
        dislikes: result.dislikes,
        myVote: result.my_vote,
      },
    },
  });
}

interface CommentIntent {
  comment: ApiComment;
  payment: ApiPayment;
}

/** The connected wallet, which signs and pays the transactions. */
interface WalletInput {
  wallet: PublicKey;
  connection: Connection;
  sendTransaction: WalletAdapterProps["sendTransaction"];
}

interface PaidCommentInput extends WalletInput {
  postId: string;
  content: string;
  amountLamports: number;
  /** Reports each step, for the button label */
  onStep?: (step: "preparing" | "signing" | "confirming") => void;
}

/**
 * A paid comment, end to end:
 * 1. the API saves it as pending and returns the payment's accounts;
 * 2. the wallet signs and sends `pay_comment`, with the comment id inside;
 * 3. once Solana confirms it, the API checks the transaction and publishes the comment.
 */
export async function addPaidComment({
  postId,
  content,
  amountLamports,
  wallet,
  connection,
  sendTransaction,
  onStep,
}: PaidCommentInput) {
  onStep?.("preparing");
  const intent = await apiRequest<CommentIntent>(`/posts/${postId}/comments`, {
    method: "POST",
    body: { wallet: wallet.toBase58(), content, amount_lamports: amountLamports },
  });

  onStep?.("signing");
  const signature = await sendAndConfirm(
    connection,
    wallet,
    sendTransaction,
    payCommentInstruction(intent.payment),
    () => onStep?.("confirming"),
  );
  const comment = toComment(
    await apiRequest<ApiComment>(`/comments/${intent.comment.id}/confirm`, {
      method: "POST",
      body: { signature },
    }),
  );

  const post = state.posts[postId];
  const commenter = comment.author.username;
  // The author's Piñata prize changed on-chain: load it again when shown
  const creator = post?.author.username;
  const pinatas = { ...state.pinatas };
  if (creator) {
    delete pinatas[creator];
    requested.delete(`pinata:${creator}`);
  }
  publish({
    ...state,
    pinatas,
    posts: post
      ? {
          ...state.posts,
          [postId]: {
            ...post,
            comments: [comment, ...post.comments],
            commentCount: post.commentCount + 1,
            commentsLamports: post.commentsLamports + comment.amountLamports,
          },
        }
      : state.posts,
    userComments:
      commenter && state.userComments[commenter]
        ? { ...state.userComments, [commenter]: [comment, ...state.userComments[commenter]] }
        : state.userComments,
  });
  return comment;
}

// ----- Creator Piñata (each action is a transaction signed by the connected wallet) -----

function programId() {
  if (!state.rules) throw new Error("The Piñata rules are still loading. Try again.");
  return new PublicKey(state.rules.programId);
}

/**
 * Opens the creator's next Piñata. The program checks that the creator has no
 * active one and that the target and early-burst minimum are within the Config ranges.
 */
export async function openCreatorPinata(
  username: string,
  round: number,
  targetLamports: number,
  thresholdBps: number,
  { wallet, connection, sendTransaction }: WalletInput,
) {
  await sendAndConfirm(
    connection,
    wallet,
    sendTransaction,
    openCreatorPinataInstruction(programId(), wallet, round, targetLamports, thresholdBps),
  );
  reloadPinataPage(username);
}

/**
 * Bursts the creator's Piñata: the owner can do it from their early-burst
 * minimum (anyone at 100%). The VRF oracle then picks the winner in a few seconds.
 */
export async function burstCreatorPinata(
  username: string,
  pinataAddress: string,
  { wallet, connection, sendTransaction }: WalletInput,
) {
  await sendAndConfirm(
    connection,
    wallet,
    sendTransaction,
    requestCreatorDrawInstruction(programId(), wallet, new PublicKey(pinataAddress)),
  );
  reloadPinataPage(username);
}

/** Pays a drawn Piñata's winner and closes it, so the creator can open the next one. */
export async function settleCreatorPinata(
  username: string,
  creatorWallet: string,
  pinataAddress: string,
  winners: string[],
  { wallet, connection, sendTransaction }: WalletInput,
) {
  const rules = state.rules;
  if (!rules) throw new Error("The Piñata rules are still loading. Try again.");
  // The platform Piñata open right now (it gets half when nobody was eligible)
  const platform = await apiRequest<ApiPinataPage>("/pinatas/platform");
  if (!platform.active) throw new Error("The platform Piñata could not be read. Try again.");
  await sendAndConfirm(
    connection,
    wallet,
    sendTransaction,
    settleCreatorPinataInstruction(
      programId(),
      new PublicKey(pinataAddress),
      new PublicKey(creatorWallet),
      new PublicKey(rules.platformWallet),
      new PublicKey(platform.active.address),
      winners.map((winner) => new PublicKey(winner)),
    ),
  );
  reloadPinataPage(username);
}
