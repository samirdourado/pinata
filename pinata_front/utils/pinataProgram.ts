// The browser has no global Buffer; web3.js uses this same package
import { Buffer } from "buffer";
import {
  AccountMeta,
  Connection,
  PublicKey,
  SystemProgram,
  SYSVAR_SLOT_HASHES_PUBKEY,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { WalletAdapterProps } from "@solana/wallet-adapter-base";

/**
 * Instructions of the Pinata program (pinata_back/programs/pinata), built by
 * hand: the app does not load the program's IDL. Each instruction's data
 * starts with Anchor's 8-byte id, sha256("global:<name>")[0..8]; the
 * arguments follow in Borsh (little endian). The accounts follow the field
 * order of the instruction's `#[derive(Accounts)]` struct in the program.
 */

const DISCRIMINATORS = {
  open_creator_pinata: [125, 174, 17, 168, 107, 222, 160, 187],
  pay_comment: [103, 47, 40, 168, 180, 43, 239, 146],
  request_creator_draw: [214, 179, 217, 133, 190, 157, 250, 219],
  settle: [175, 42, 185, 87, 144, 131, 102, 212],
};

// MagicBlock VRF (ephemeral-vrf-sdk consts): its program and the oracle queue
const VRF_PROGRAM_ID = new PublicKey("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
const VRF_ORACLE_QUEUE = new PublicKey("Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh");

const encoder = new TextEncoder();

function u64(value: number) {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
  return bytes;
}

function u16(value: number) {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function instructionData(name: keyof typeof DISCRIMINATORS, ...args: Uint8Array[]) {
  return Buffer.concat([Buffer.from(DISCRIMINATORS[name]), ...args.map((arg) => Buffer.from(arg))]);
}

function hexToBytes(hex: string) {
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], (byte) => Number.parseInt(byte, 16));
}

const writable = (pubkey: PublicKey, isSigner = false): AccountMeta => ({
  pubkey,
  isSigner,
  isWritable: true,
});
const readonly = (pubkey: PublicKey): AccountMeta => ({ pubkey, isSigner: false, isWritable: false });

// ----- Addresses (the same seeds as programs/pinata/src/pda.rs) -----

function configPda(programId: PublicKey) {
  return PublicKey.findProgramAddressSync([encoder.encode("config")], programId)[0];
}

function creatorProfilePda(programId: PublicKey, creator: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [encoder.encode("creator"), creator.toBytes()],
    programId,
  )[0];
}

function pinataPda(programId: PublicKey, owner: PublicKey, round: number) {
  return PublicKey.findProgramAddressSync(
    [encoder.encode("pinata"), owner.toBytes(), u64(round)],
    programId,
  )[0];
}

function programIdentityPda(programId: PublicKey) {
  return PublicKey.findProgramAddressSync([encoder.encode("identity")], programId)[0];
}

// ----- Instructions -----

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

/** A commenter pays for a comment (data: comment_id 16 bytes, amount u64). */
export function payCommentInstruction(payment: ApiPayment) {
  const commentId = hexToBytes(payment.comment_id_hex);
  if (commentId.length !== 16) throw new Error("Invalid comment id from the API.");
  return new TransactionInstruction({
    programId: new PublicKey(payment.program_id),
    keys: [
      writable(new PublicKey(payment.commenter), true),
      readonly(new PublicKey(payment.config)),
      writable(new PublicKey(payment.creator)),
      writable(new PublicKey(payment.creator_pinata)),
      writable(new PublicKey(payment.platform_pinata)),
      writable(new PublicKey(payment.platform_wallet)),
      readonly(SystemProgram.programId),
    ],
    data: instructionData("pay_comment", commentId, u64(payment.amount_lamports)),
  });
}

/** A creator opens their Piñata (data: round u64, target u64, threshold_bps u16). */
export function openCreatorPinataInstruction(
  programId: PublicKey,
  creator: PublicKey,
  round: number,
  targetLamports: number,
  thresholdBps: number,
) {
  return new TransactionInstruction({
    programId,
    keys: [
      writable(creator, true),
      readonly(configPda(programId)),
      writable(creatorProfilePda(programId, creator)),
      writable(pinataPda(programId, creator, round)),
      readonly(SystemProgram.programId),
    ],
    data: instructionData("open_creator_pinata", u64(round), u64(targetLamports), u16(thresholdBps)),
  });
}

/** Bursts a creator Piñata: freezes the prize and asks the VRF oracle for randomness. */
export function requestCreatorDrawInstruction(
  programId: PublicKey,
  caller: PublicKey,
  pinata: PublicKey,
) {
  return new TransactionInstruction({
    programId,
    keys: [
      writable(caller, true),
      writable(pinata),
      // VrfAccounts, flattened in its field order
      writable(VRF_ORACLE_QUEUE),
      readonly(programIdentityPda(programId)),
      readonly(VRF_PROGRAM_ID),
      readonly(SYSVAR_SLOT_HASHES_PUBKEY),
      readonly(SystemProgram.programId),
    ],
    data: instructionData("request_creator_draw"),
  });
}

/**
 * Pays a drawn creator Piñata's winners and closes it. Anyone can send it;
 * the winners go in as extra writable accounts. `rentPayer` is the creator,
 * who paid the account's rent when opening it.
 */
export function settleCreatorPinataInstruction(
  programId: PublicKey,
  pinata: PublicKey,
  creator: PublicKey,
  platformWallet: PublicKey,
  platformPinata: PublicKey,
  winners: PublicKey[],
) {
  return new TransactionInstruction({
    programId,
    keys: [
      readonly(configPda(programId)),
      writable(pinata),
      writable(creator),
      writable(platformWallet),
      writable(platformPinata),
      writable(creatorProfilePda(programId, creator)),
      ...winners.map((winner) => writable(winner)),
    ],
    data: instructionData("settle"),
  });
}

/**
 * Signs with the connected wallet, sends, and waits for confirmation. Returns
 * the signature. `onSent` runs once the wallet has approved and sent it.
 */
export async function sendAndConfirm(
  connection: Connection,
  wallet: PublicKey,
  sendTransaction: WalletAdapterProps["sendTransaction"],
  instruction: TransactionInstruction,
  onSent?: () => void,
) {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({ feePayer: wallet, blockhash, lastValidBlockHeight }).add(
    instruction,
  );
  const signature = await sendTransaction(transaction, connection);
  onSent?.();
  const confirmation = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (confirmation.value.err) {
    throw new Error("The transaction failed on Solana.");
  }
  return signature;
}
