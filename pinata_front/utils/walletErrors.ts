/** A readable message for a failed wallet transaction. */
export function getTransactionErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/reject|denied|cancel/i.test(message)) {
    return "The transaction was cancelled in the wallet.";
  }
  if (/insufficient|debit an account/i.test(message)) {
    return "This wallet does not have enough Devnet SOL for this transaction.";
  }
  return message || fallback;
}
