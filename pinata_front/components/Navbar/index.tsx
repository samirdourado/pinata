"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { WalletButton } from "@/components/WalletButton";
import { WalletSignInButton } from "@/components/WalletSignInButton";
import { SOLANA_CLUSTER_LABEL } from "@/utils/solana";

const navigation = [
  { label: "Home", href: "/" },
  { label: "Trending Posts", href: "/trending" },
];

export const Navbar = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, pendingWallet, isReady, logout } = useAuth();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-card-border bg-(--card)/80 backdrop-blur-md px-4 sm:px-8 xl:px-0 py-3">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-10 h-10 flex items-center justify-center text-xl">
            <Image
              alt="Pinata image."
              src="/pinataA.png"
              width={60}
              height={60}
            />
          </div>
          <div>
            <span className="text-xl font-black">Pinata</span>
            <span className="hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded-full bg-purple-500/10 text-primary font-medium border border-purple-500/20">
              {SOLANA_CLUSTER_LABEL}
            </span>
          </div>
        </Link>

        {isReady && user && (
          <nav
            aria-label="Main navigation"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-2 sm:w-auto"
          >
            {navigation.map((item) => {
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:bg-background hover:text-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/me"
              aria-current={
                pathname === "/me" || pathname === `/profile/${user.username}`
                  ? "page"
                  : undefined
              }
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                pathname === "/me" || pathname === `/profile/${user.username}`
                  ? "bg-primary/10 text-primary"
                  : "text-muted hover:bg-background hover:text-foreground"
              }`}
            >
              Profile
            </Link>
          </nav>
        )}

        <div className="order-2 ml-auto flex items-center gap-2 sm:order-3 sm:ml-0 sm:gap-4">
          {!isReady ? (
            <div aria-hidden="true" className="h-10 w-36" />
          ) : user ? (
            <>
              <Link
                href="/dashboard"
                className="whitespace-nowrap rounded-xl border border-card-border bg-background px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:border-primary sm:text-sm"
              >
                Dashboard
              </Link>
              <button
                type="button"
                onClick={() => {
                  void logout();
                  router.replace("/");
                }}
                className="whitespace-nowrap rounded-xl px-2 py-2.5 text-xs font-semibold text-muted transition-colors hover:bg-background hover:text-foreground sm:px-3 sm:text-sm"
              >
                Sign out
              </button>
            </>
          ) : pendingWallet ? (
            // Signed with the wallet, but no username yet
            <Link
              href="/login"
              className="whitespace-nowrap rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-hover sm:px-4 sm:text-sm"
            >
              Complete profile
            </Link>
          ) : (
            <WalletSignInButton />
          )}
          {isReady && user && <WalletButton />}
        </div>
      </div>
    </header>
  );
};
