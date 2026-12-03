// The browser has no global Buffer; web3.js uses this same package
import { Buffer } from "buffer";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

/** What `POST /posts/{id}/comments` returns to build the payment. */
export interface ApiPayment {
  program_id: string;
  /** The comment's UUID as 32 hex characters: its 16 bytes are the on-chain comment_id */
  comment_id_hex: string;
  amount_lamports: number;
  commenter: string;
  config: string;
  creator: string;
  creator_pinata: string;
  platform_pinata: string;
  platform_wallet: string;
}

/**
 * Anchor's id for the `pay_comment` instruction: the first 8 bytes of
 * sha256("global:pay_comment"). Checked against a real Devnet payment.
 */
const PAY_COMMENT_DISCRIMINATOR = [103, 47, 40, 168, 180, 43, 239, 146];

function hexToBytes(hex: string) {
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], (byte) =>
    Number.parseInt(byte, 16),
  );
}

/**
 * The `pay_comment` instruction, as pinata_back/cli/src/api_demo.rs builds it.
 * Data: discriminator (8 bytes), comment_id (16), amount_lamports (u64, little endian).
 * The accounts follow the field order of the program's `PayComment` struct,
 * which the API also relies on to check the payment.
 */
export function buildPayCommentInstruction(payment: ApiPayment) {
  const commentId = hexToBytes(payment.comment_id_hex);
  if (commentId.length !== 16) throw new Error("Invalid comment id from the API.");

  const data = new Uint8Array(32);
  data.set(PAY_COMMENT_DISCRIMINATOR, 0);
  data.set(commentId, 8);
  new DataView(data.buffer).setBigUint64(24, BigInt(payment.amount_lamports), true);

  const account = (address: string, isWritable: boolean, isSigner = false) => ({
    pubkey: new PublicKey(address),
    isSigner,
    isWritable,
  });

  return new TransactionInstruction({
    programId: new PublicKey(payment.program_id),
    keys: [
      account(payment.commenter, true, true),
      account(payment.config, false),
      account(payment.creator, true),
      account(payment.creator_pinata, true),
      account(payment.platform_pinata, true),
      account(payment.platform_wallet, true),
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data),
  });
}
