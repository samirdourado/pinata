"use client";

import { ReactNode, useCallback, useEffect, useSyncExternalStore } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  subscribeAuth,
  getAuthSnapshot,
  getServerAuthSnapshot,
  authUserToProfile,
  logoutUser,
  ProfileUpdateInput,
  signInWithWallet,
  updateAccountProfile,
} from "@/utils/authStore";
import { updateSocialProfile, upsertProfile } from "@/utils/socialStore";

function useAuthSnapshot() {
  return useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerAuthSnapshot,
  );
}

async function updateProfile(input: ProfileUpdateInput) {
  const previousUsername = getAuthSnapshot().user?.username;
  const user = await updateAccountProfile(input);
  if (previousUsername) {
    updateSocialProfile(authUserToProfile(user), previousUsername);
  } else {
    upsertProfile(authUserToProfile(user));
  }
  return user;
}

/**
 * Keeps a social profile in sync with the signed-in account, and signs out
 * when the connected wallet changes: with wallet sign-in, the wallet is the account.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, pendingWallet } = useAuthSnapshot();
  const { publicKey } = useWallet();
  const sessionWallet = user?.wallet ?? pendingWallet;
  const connectedWallet = publicKey?.toBase58();

  useEffect(() => {
    if (user) upsertProfile(authUserToProfile(user));
  }, [user]);

  useEffect(() => {
    if (sessionWallet && connectedWallet && connectedWallet !== sessionWallet) {
      void logoutUser();
    }
  }, [connectedWallet, sessionWallet]);

  return <>{children}</>;
}

/**
 * Reads the session straight from the auth store, like useSocial(). Each
 * component gets the server snapshot while it hydrates, even late inside a
 * Suspense boundary, so its first render always matches the server HTML.
 */
export function useAuth() {
  const { user, pendingWallet, isReady } = useAuthSnapshot();
  const { publicKey, signMessage } = useWallet();

  /** Signs in with the connected wallet (it signs a message; no SOL moves). */
  const signIn = useCallback(async () => {
    if (!publicKey) throw new Error("Connect a wallet first.");
    if (!signMessage) {
      throw new Error("This wallet cannot sign messages. Try Phantom or Solflare.");
    }
    return signInWithWallet(publicKey.toBase58(), signMessage);
  }, [publicKey, signMessage]);

  return {
    user,
    pendingWallet,
    isReady,
    signIn,
    updateProfile,
    logout: logoutUser,
  };
}
