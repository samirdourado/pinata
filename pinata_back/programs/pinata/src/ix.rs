//! Instructions built off-chain, for the CLI and the crank: the accounts come
//! from `pda`, in the order the program expects. Not compiled into the program.

use anchor_lang::{
    prelude::{AccountMeta, Pubkey},
    solana_program::instruction::Instruction,
    system_program, InstructionData, ToAccountMetas,
};
use ephemeral_vrf_sdk::consts as vrf_consts;

use crate::{accounts, instruction, pda, ConfigParams, Pinata, PinataKind};

fn vrf_accounts() -> accounts::VrfAccounts {
    accounts::VrfAccounts {
        oracle_queue: vrf_consts::DEFAULT_QUEUE,
        program_identity: pda::program_identity(),
        vrf_program: vrf_consts::VRF_PROGRAM_ID,
        slot_hashes: ephemeral_vrf_sdk::compat::slot_hashes::ID,
    }
}

/// Creates the Config and the first platform Piñata. `admin` must be the upgrade authority.
pub fn initialize(admin: Pubkey, params: ConfigParams) -> Instruction {
    Instruction::new_with_bytes(
        crate::ID,
        &instruction::Initialize { params }.data(),
        accounts::Initialize {
            admin,
            config: pda::config(),
            platform_pinata: pda::platform_pinata(1),
            system_program: system_program::ID,
            program_data: pda::program_data(),
        }
        .to_account_metas(None),
    )
}

pub fn update_config(admin: Pubkey, params: ConfigParams) -> Instruction {
    Instruction::new_with_bytes(
        crate::ID,
        &instruction::UpdateConfig { params }.data(),
        accounts::UpdateConfig { admin, config: pda::config() }.to_account_metas(None),
    )
}

/// Bursts a creator Piñata (anyone can at 100% of its target).
pub fn request_creator_draw(caller: Pubkey, pinata: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        crate::ID,
        &instruction::RequestCreatorDraw {}.data(),
        accounts::RequestCreatorDraw {
            caller,
            pinata,
            vrf: vrf_accounts(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

/// Bursts the platform Piñata of `round` and opens the next round, paid by `caller`.
pub fn request_platform_draw(caller: Pubkey, round: u64) -> Instruction {
    Instruction::new_with_bytes(
        crate::ID,
        &instruction::RequestPlatformDraw {}.data(),
        accounts::RequestPlatformDraw {
            caller,
            config: pda::config(),
            pinata: pda::platform_pinata(round),
            next_pinata: pda::platform_pinata(round + 1),
            vrf: vrf_accounts(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

/// Pays a drawn Piñata's winners and closes it. Anyone can send it.
/// `platform_round` is the platform Piñata open right now.
pub fn settle(pinata: Pubkey, state: &Pinata, platform_wallet: Pubkey, platform_round: u64) -> Instruction {
    let mut metas = accounts::Settle {
        config: pda::config(),
        pinata,
        rent_payer: state.rent_payer,
        platform_wallet,
        platform_pinata: pda::platform_pinata(platform_round),
        creator_profile: match state.kind {
            PinataKind::Creator => Some(pda::creator_profile(&state.owner)),
            PinataKind::Platform => None,
        },
    }
    .to_account_metas(None);
    // The winners receive the prize, so they go in as writable extra accounts
    metas.extend(state.winners().iter().map(|winner| AccountMeta::new(*winner, false)));
    Instruction::new_with_bytes(crate::ID, &instruction::Settle {}.data(), metas)
}

/// What each winner receives from `settle`: equal shares, the rounding dust to the first.
pub fn prize_shares(state: &Pinata) -> Vec<(Pubkey, u64)> {
    let winners = state.winners();
    if winners.is_empty() {
        return Vec::new();
    }
    let share = state.prize_lamports / winners.len() as u64;
    let dust = state.prize_lamports - share * winners.len() as u64;
    winners
        .iter()
        .enumerate()
        .map(|(i, winner)| (*winner, if i == 0 { share + dust } else { share }))
        .collect()
}
