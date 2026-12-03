"use client";

import { ReactNode, useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  subscribeAuth,
  getAuthSnapshot,
  getServerAuthSnapshot,
  logoutUser,
  ProfileUpdateInput,
  signInWithWallet,
  updateAccountProfile,
} from "@/utils/authStore";
import { resetSocial } from "@/utils/socialStore";

function useAuthSnapshot() {
  return useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerAuthSnapshot,
  );
}

function updateProfile(input: ProfileUpdateInput) {
  return updateAccountProfile(input);
}

/**
 * Reloads the social data when the account or its profile changes (votes are
 * per account, and names show on posts), and signs out when the connected
 * wallet changes: with wallet sign-in, the wallet is the account.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, pendingWallet, isReady } = useAuthSnapshot();
  const { publicKey } = useWallet();
  const sessionWallet = user?.wallet ?? pendingWallet;
  const connectedWallet = publicKey?.toBase58();
  const accountKey = isReady
    ? JSON.stringify([user?.id, user?.username, user?.displayName, user?.avatarUrl])
    : null;
  const previousAccountKey = useRef<string | null>(null);

  useEffect(() => {
    if (accountKey === null) return;
    // The first known session needs no reload: nothing was loaded for another one
    if (previousAccountKey.current !== null && previousAccountKey.current !== accountKey) {
      resetSocial();
    }
    previousAccountKey.current = accountKey;
  }, [accountKey]);

  useEffect(() => {
    if (sessionWallet && connectedWallet && connectedWallet !== sessionWallet) {
      void logoutUser();
    }
  }, [connectedWallet, sessionWallet]);

  return <>{children}</>;
}

/**
 * Reads the session straight from the auth store, like useSocialState(). Each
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
