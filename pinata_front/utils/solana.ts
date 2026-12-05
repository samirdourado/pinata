import { WalletReadyState } from "@solana/wallet-adapter-base";
import { clusterApiUrl, LAMPORTS_PER_SOL } from "@solana/web3.js";

/** Set at build time: "mainnet" (or "mainnet-beta") for mainnet, anything else means Devnet. */
const SOLANA_CLUSTER = ["mainnet", "mainnet-beta"].includes(process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "")
  ? "mainnet-beta"
  : "devnet";

export const IS_DEVNET = SOLANA_CLUSTER === "devnet";

export const SOLANA_CLUSTER_LABEL = IS_DEVNET ? "Devnet" : "Mainnet";

/** The network's public RPC: the browser only reads balances and sends the wallet's transactions. */
export const SOLANA_RPC_URL = clusterApiUrl(SOLANA_CLUSTER);

const EXPLORER_CLUSTER = IS_DEVNET ? "?cluster=devnet" : "";

export const SOLANA_FAUCET_URL = "https://faucet.solana.com";

export function lamportsToSol(lamports: number) {
  return lamports / LAMPORTS_PER_SOL;
}

export function solToLamports(sol: number) {
  return Math.round(sol * LAMPORTS_PER_SOL);
}

/** "0.005 SOL": up to `maxDigits` decimals, without trailing zeros. */
export function formatSol(lamports: number, maxDigits = 4) {
  return `${Number(lamportsToSol(lamports).toFixed(maxDigits))} SOL`;
}

export function shortenAddress(address: string, visibleChars = 4) {
  if (address.length <= visibleChars * 2 + 3) return address;
  return `${address.slice(0, visibleChars)}...${address.slice(-visibleChars)}`;
}

export function getExplorerAddressUrl(address: string) {
  return `https://explorer.solana.com/address/${address}${EXPLORER_CLUSTER}`;
}

export function getExplorerTxUrl(signature: string) {
  return `https://explorer.solana.com/tx/${signature}${EXPLORER_CLUSTER}`;
}

export function isWalletDetected(readyState: WalletReadyState) {
  return (
    readyState === WalletReadyState.Installed ||
    readyState === WalletReadyState.Loadable
  );
}
