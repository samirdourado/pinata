"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { WalletSignInButton } from "@/components/WalletSignInButton";
import { profileUpdateSchema, ProfileUpdateInput } from "@/utils/authStore";
import { IS_DEVNET, shortenAddress, SOLANA_CLUSTER_LABEL } from "@/utils/solana";

/**
 * Wallet sign-in: connect a wallet, sign a free message, and on the first
 * sign-in choose a username and name.
 */
export function WalletSignIn() {
  const router = useRouter();
  const { user, pendingWallet, isReady, updateProfile, logout } = useAuth();
  const [isBusy, setIsBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [fields, setFields] = useState<ProfileUpdateInput>({
    displayName: "",
    username: "",
    bio: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isReady && user) router.replace("/dashboard");
  }, [isReady, router, user]);

  const updateField = (field: keyof ProfileUpdateInput, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
    setFormError("");
  };

  const handleCompleteProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    const result = profileUpdateSchema.safeParse(fields);
    if (!result.success) {
      setFieldErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [
            String(issue.path[0]),
            issue.message,
          ]),
        ),
      );
      return;
    }

    setIsBusy(true);
    try {
      await updateProfile(result.data);
      router.replace("/dashboard");
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Unable to save your profile.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const inputClassName =
    "mt-1.5 w-full rounded-xl border border-card-border bg-background px-3.5 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-8">
      <div className="grid w-full overflow-hidden rounded-3xl border border-card-border bg-card shadow-xl shadow-slate-900/5 lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative flex min-h-64 flex-col justify-between overflow-hidden bg-slate-950 p-7 text-white sm:p-10 lg:min-h-170">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full border-44 border-pink-500/15" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full border-44 border-emerald-400/15" />
          <Link href="/" className="relative z-10 flex w-fit items-center gap-3">
            <Image src="/pinataA.png" alt="" width={42} height={42} />
            <span className="text-xl font-black">Pinata</span>
          </Link>
          <div className="relative z-10 max-w-md py-8">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-pink-300">
              SocialFi for meaningful participation
            </p>
            <h1 className="mt-4 text-4xl font-black leading-tight sm:text-5xl">
              Better conversations. Shared rewards.
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-6 text-slate-300">
              Join a community where useful contributions help creators and
              bring participants closer to the Piñata rewards.
            </p>
          </div>
          <p className="relative z-10 text-xs text-slate-400">
            Solana {SOLANA_CLUSTER_LABEL} · Your wallet is your account, no password needed
          </p>
        </aside>

        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-md">
            {!isReady ? (
              <p role="status" className="text-sm text-muted">
                Checking your session...
              </p>
            ) : pendingWallet ? (
              <>
                <div className="mb-8">
                  <p className="text-sm font-semibold text-primary">
                    Wallet {shortenAddress(pendingWallet)} signed in
                  </p>
                  <h2 className="mt-2 text-3xl font-black text-foreground">
                    Complete your profile
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Choose how people see you on Pinata. You need a username
                    to publish posts.
                  </p>
                </div>

                <form onSubmit={handleCompleteProfile} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="displayName" className="text-sm font-semibold text-foreground">
                      Display name
                    </label>
                    <input
                      id="displayName"
                      autoComplete="name"
                      value={fields.displayName}
                      onChange={(event) => updateField("displayName", event.target.value)}
                      className={inputClassName}
                      aria-invalid={Boolean(fieldErrors.displayName)}
                      aria-describedby={fieldErrors.displayName ? "displayName-error" : undefined}
                    />
                    {fieldErrors.displayName && (
                      <p id="displayName-error" className="mt-1 text-xs text-red-600">
                        {fieldErrors.displayName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="username" className="text-sm font-semibold text-foreground">
                      Username
                    </label>
                    <div className="mt-1.5 flex items-center rounded-xl border border-card-border bg-background px-3.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                      <span className="text-sm text-muted">@</span>
                      <input
                        id="username"
                        autoComplete="username"
                        maxLength={20}
                        value={fields.username}
                        onChange={(event) => updateField("username", event.target.value)}
                        className="w-full bg-transparent px-2 py-3 text-sm text-foreground outline-none"
                        aria-invalid={Boolean(fieldErrors.username)}
                        aria-describedby={fieldErrors.username ? "username-error" : undefined}
                      />
                    </div>
                    {fieldErrors.username && (
                      <p id="username-error" className="mt-1 text-xs text-red-600">
                        {fieldErrors.username}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="bio" className="text-sm font-semibold text-foreground">
                      Bio <span className="font-normal text-muted">(optional)</span>
                    </label>
                    <textarea
                      id="bio"
                      rows={2}
                      maxLength={160}
                      value={fields.bio}
                      onChange={(event) => updateField("bio", event.target.value)}
                      className={`${inputClassName} resize-y`}
                      aria-invalid={Boolean(fieldErrors.bio)}
                      aria-describedby={fieldErrors.bio ? "bio-error" : undefined}
                    />
                    {fieldErrors.bio && (
                      <p id="bio-error" className="mt-1 text-xs text-red-600">
                        {fieldErrors.bio}
                      </p>
                    )}
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
                    >
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60"
                  >
                    {isBusy ? "Saving..." : "Save profile"}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="mt-6 w-full text-center text-sm font-semibold text-muted hover:text-foreground"
                >
                  Use another wallet
                </button>
              </>
            ) : (
              <>
                <div className="mb-8">
                  <p className="text-sm font-semibold text-primary">Welcome to Pinata</p>
                  <h2 className="mt-2 text-3xl font-black text-foreground">
                    Sign in with your wallet
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Connect a Solana wallet and sign a message to prove it is
                    yours. Signing is free and moves no SOL. Your first
                    sign-in creates your account.
                  </p>
                </div>

                <WalletSignInButton variant="block" />

                <p className="mt-6 text-center text-xs leading-5 text-muted">
                  No wallet yet?{" "}
                  <Link href="/wallets" className="font-bold text-primary hover:underline">
                    See supported wallets
                  </Link>
                  {IS_DEVNET ? " and get free Devnet SOL." : "."}
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
