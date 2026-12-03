"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useAuth } from "@/components/AuthProvider";
import {
  useDetectedWallets,
  useWalletError,
} from "@/components/SolanaProvider";
import { WalletModal } from "@/components/WalletModal";

function getSignInErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/reject|denied|cancel/i.test(message)) {
    return "The signature was cancelled in the wallet.";
  }
  return message || "Unable to sign in.";
}

interface WalletSignInButtonProps {
  /** "navbar": compact, error in a popover; "block": full width, error below. */
  variant?: "navbar" | "block";
}

/**
 * Connects a wallet and signs in with it in one click. With a single Solana
 * wallet in the browser it uses that one; otherwise it opens the wallet
 * picker and signs in as soon as the chosen wallet connects. A first sign-in
 * goes to /login to complete the profile.
 */
export function WalletSignInButton({ variant = "navbar" }: WalletSignInButtonProps) {
  const router = useRouter();
  const { signIn } = useAuth();
  const { publicKey, wallet, connecting, select, connect } = useWallet();
  const { walletError, clearWalletError } = useWalletError();
  const detectedWallets = useDetectedWallets();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState("");
  // Set by a click; the sign-in starts once the chosen wallet is connected
  const wantsSignIn = useRef(false);
  const closeModal = useCallback(() => setIsModalOpen(false), []);

  const runSignIn = useCallback(async () => {
    setIsSigning(true);
    try {
      const session = await signIn();
      if (!session.user) router.push("/login");
    } catch (signInError) {
      setError(getSignInErrorMessage(signInError));
    } finally {
      setIsSigning(false);
    }
  }, [router, signIn]);

  useEffect(() => {
    if (!wantsSignIn.current || !publicKey) return;
    wantsSignIn.current = false;
    void runSignIn();
  }, [publicKey, runSignIn]);

  const handleClick = () => {
    setError("");
    clearWalletError();
    if (publicKey) {
      void runSignIn();
      return;
    }
    wantsSignIn.current = true;
    if (detectedWallets.length !== 1) {
      setIsModalOpen(true);
      return;
    }
    const onlyWallet = detectedWallets[0].adapter.name;
    if (wallet?.adapter.name === onlyWallet) {
      // Already selected but not connected (for example, it was locked): connect
      // again. Failures reach the provider's onError, shown below.
      connect().catch(() => {});
    } else {
      select(onlyWallet);
    }
  };

  const message = error || walletError;
  const isBusy = connecting || isSigning;
  const label = isSigning
    ? "Waiting for the wallet..."
    : connecting
      ? "Connecting..."
      : "Connect with your wallet";

  return (
    <div className={variant === "navbar" ? "relative" : "space-y-3"}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy}
        className={
          variant === "navbar"
            ? "whitespace-nowrap rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70 sm:px-4 sm:text-sm"
            : "w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60"
        }
      >
        {label}
      </button>
      {message && (
        <p
          role="alert"
          className={
            variant === "navbar"
              ? "absolute right-0 top-12 z-50 w-64 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 shadow-lg"
              : "rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          }
        >
          {message}
        </p>
      )}
      {isModalOpen && <WalletModal onClose={closeModal} />}
    </div>
  );
}
