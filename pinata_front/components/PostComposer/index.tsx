"use client";

import { FormEvent, useCallback, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useRules } from "@/components/SocialProvider";
import { WalletModal } from "@/components/WalletModal";
import { iPost } from "@/interface/post";
import { addPaidComment } from "@/utils/socialStore";
import { lamportsToSol, solToLamports } from "@/utils/solana";

interface PostComposerProps {
  post: iPost;
  layout?: "inline" | "stacked";
}

type PaymentStep = "preparing" | "signing" | "confirming";

const STEP_LABELS: Record<PaymentStep, string> = {
  preparing: "Preparing...",
  signing: "Approve in your wallet...",
  confirming: "Confirming payment...",
};

function getPaymentErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/reject|denied|cancel/i.test(message)) {
    return "The payment was cancelled in the wallet. The comment was not published.";
  }
  if (/insufficient|0x1\b|debit an account/i.test(message)) {
    return "This wallet does not have enough Devnet SOL for this comment and the network fee.";
  }
  return message || "The comment could not be published.";
}

/** A paid comment: the connected wallet pays it on Solana, then the API publishes it. */
export const PostComposer = ({
  post,
  layout = "inline",
}: PostComposerProps) => {
  const [content, setContent] = useState("");
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<PaymentStep | null>(null);
  const [error, setError] = useState("");
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const closeWalletModal = useCallback(() => setIsWalletModalOpen(false), []);
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const rules = useRules();
  const minSol = rules ? lamportsToSol(rules.minCommentLamports) : null;
  // Empty amount means the minimum
  const amountSol = amount === "" ? minSol : Number(amount);
  const isValidAmount =
    minSol !== null && amountSol !== null && Number.isFinite(amountSol) && amountSol >= minSol;
  const isPaying = step !== null;

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!content.trim() || !isValidAmount || amountSol === null || isPaying) return;
    setError("");
    if (!publicKey) {
      setIsWalletModalOpen(true);
      setError("Connect a wallet to pay for your comment, then send it again.");
      return;
    }
    try {
      await addPaidComment({
        postId: post.id,
        content: content.trim(),
        amountLamports: solToLamports(amountSol),
        wallet: publicKey,
        connection,
        sendTransaction,
        onStep: setStep,
      });
      setContent("");
      setAmount("");
    } catch (paymentError) {
      setError(getPaymentErrorMessage(paymentError));
    } finally {
      setStep(null);
    }
  };

  return (
    <form onSubmit={submitComment} className="border-t border-card-border pt-3">
      <div
        className={
          layout === "stacked" ? "space-y-2" : "flex flex-col gap-2 sm:flex-row"
        }
      >
        {layout === "stacked" ? (
          <textarea
            rows={3}
            maxLength={500}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Add a high-value comment..."
            aria-label="New comment"
            disabled={isPaying}
            className="w-full resize-y rounded-xl border border-card-border bg-background px-4 py-3 text-sm text-foreground placeholder-muted focus:border-primary focus:outline-none"
          />
        ) : (
          <input
            type="text"
            maxLength={500}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Add a high-value comment..."
            aria-label="New comment"
            disabled={isPaying}
            className="min-w-0 flex-1 rounded-xl border border-card-border bg-background px-4 py-2.5 text-sm text-foreground placeholder-muted focus:border-primary focus:outline-none"
          />
        )}
        <div
          className={layout === "stacked" ? "flex w-full gap-2" : "contents"}
        >
          <label className="flex min-w-0 items-center gap-2 rounded-xl border border-card-border bg-background px-3 text-xs text-muted">
            SOL
            <input
              type="number"
              min={minSol ?? undefined}
              step="0.001"
              value={amount}
              placeholder={minSol?.toString() ?? ""}
              onChange={(event) => setAmount(event.target.value)}
              aria-label="Comment value in SOL"
              disabled={isPaying}
              className="w-24 bg-transparent py-2.5 text-sm font-semibold text-foreground outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!content.trim() || !isValidAmount || isPaying}
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {step ? (
              <span>{STEP_LABELS[step]}</span>
            ) : (
              <>
                <span>Comment</span>
                <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">
                  {isValidAmount ? amountSol : (minSol ?? "...")} SOL
                </span>
              </>
            )}
          </button>
        </div>
      </div>
      {amount.length > 0 && minSol !== null && !isValidAmount && (
        <p className="mt-2 text-xs text-red-500">
          Minimum comment value is {minSol} SOL.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-500">
          {error}
        </p>
      )}
      {isWalletModalOpen && <WalletModal onClose={closeWalletModal} />}
    </form>
  );
};
