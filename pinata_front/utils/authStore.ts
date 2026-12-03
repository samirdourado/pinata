import bs58 from "bs58";
import { z } from "zod";
import { iProfile } from "@/interface/profile";
import { apiRequest, ApiError } from "@/utils/apiClient";

/** Same rules as the API (pinata_back/api/src/users.rs). */
export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(60, "Name must be 60 characters or fewer."),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(20, "Username must be 20 characters or fewer.")
    .regex(/^[a-zA-Z0-9_]+$/, "Use only letters, numbers, and underscores.")
    .transform((value) => value.toLowerCase()),
  bio: z.string().trim().max(160, "Bio must be 160 characters or fewer."),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

/** A signed-in account with a complete profile. */
export interface AuthUser {
  id: string;
  wallet: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  createdAt: string;
}

/** The API's account (`GET /me`). */
interface ApiAccount {
  id: string;
  wallet: string;
  username: string | null;
  display_name: string | null;
  bio: string;
  avatar_url: string;
  created_at: string;
  needs_profile: boolean;
}

interface SignInChallenge {
  nonce: string;
  message: string;
}

export interface AuthSnapshot {
  /** Null when signed out, and while the profile is still incomplete. */
  user: AuthUser | null;
  /** Wallet of a session whose username and name are not set yet. */
  pendingWallet: string | null;
  isReady: boolean;
}

/** A wallet's `signMessage` (Wallet Adapter): signs bytes, moves no SOL. */
export type SignMessage = (message: Uint8Array) => Promise<Uint8Array>;

export function authUserToProfile(user: AuthUser): iProfile {
  return {
    name: user.displayName,
    handle: user.username,
    avatar: user.avatarUrl,
    bio: user.bio,
    memberSince: new Date(user.createdAt).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    }),
    pinataTargetSol: 1,
  };
}

const SERVER_AUTH_SNAPSHOT: AuthSnapshot = {
  user: null,
  pendingWallet: null,
  isReady: false,
};
let snapshot = SERVER_AUTH_SNAPSHOT;
let sessionRequested = false;
const listeners = new Set<() => void>();

function setSnapshot(next: AuthSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setAccount(account: ApiAccount | null) {
  if (account && !account.needs_profile && account.username && account.display_name) {
    setSnapshot({
      user: {
        id: account.id,
        wallet: account.wallet,
        username: account.username,
        displayName: account.display_name,
        bio: account.bio,
        avatarUrl: account.avatar_url,
        createdAt: account.created_at,
      },
      pendingWallet: null,
      isReady: true,
    });
  } else {
    setSnapshot({
      user: null,
      pendingWallet: account?.wallet ?? null,
      isReady: true,
    });
  }
}

/** Reads the session from the API cookie. A 401 just means signed out. */
async function loadSession() {
  try {
    setAccount(await apiRequest<ApiAccount>("/me"));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      console.error("Could not load the session:", error);
    }
    setAccount(null);
  }
}

/** Current session for useSyncExternalStore. Same object until the session changes. */
export function getAuthSnapshot(): AuthSnapshot {
  return snapshot;
}

/** The server has no session cookie access here, so it renders the loading state. */
export function getServerAuthSnapshot(): AuthSnapshot {
  return SERVER_AUTH_SNAPSHOT;
}

/** The signed-in user, for code outside React (socialStore). */
export function getStoredAuthUser(): AuthUser | null {
  return snapshot.user;
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  // The first subscriber, after hydration, asks the API who is signed in
  if (!sessionRequested) {
    sessionRequested = true;
    void loadSession();
  }
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Sign In With Solana: the API sends a message, the wallet signs it, and the
 * API checks the signature and sets the session cookie. The first sign-in
 * creates the account; `pendingWallet` is then set until the profile is completed.
 */
export async function signInWithWallet(wallet: string, signMessage: SignMessage) {
  const challenge = await apiRequest<SignInChallenge>("/auth/nonce", {
    method: "POST",
    body: { wallet },
  });
  const signature = await signMessage(new TextEncoder().encode(challenge.message));
  const account = await apiRequest<ApiAccount>("/auth/verify", {
    method: "POST",
    body: { wallet, nonce: challenge.nonce, signature: bs58.encode(signature) },
  });
  setAccount(account);
  return snapshot;
}

/** Sets the username, name and bio (also completes a new account's profile). */
export async function updateAccountProfile(input: ProfileUpdateInput) {
  const account = await apiRequest<ApiAccount>("/me", {
    method: "PATCH",
    body: {
      username: input.username,
      display_name: input.displayName,
      bio: input.bio,
    },
  });
  setAccount(account);
  if (!snapshot.user) throw new Error("The profile could not be saved.");
  return snapshot.user;
}

export async function logoutUser() {
  try {
    await apiRequest("/auth/logout", { method: "POST" });
  } catch (error) {
    // Signed out locally even if the API is unreachable; the cookie then expires
    console.error("Could not end the session on the API:", error);
  }
  setAccount(null);
}
