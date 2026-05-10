use anchor_lang::prelude::*;
use crate::state::GlobalConfig;
use crate::errors::AegisError;

#[derive(Accounts)]
pub struct CollectFees<'info> {
    #[account(
        seeds = [b"global"],
        bump = global_config.bump,
        has_one = authority @ AegisError::UnauthorizedAuthority,
        has_one = fee_receiver,
    )]
    pub global_config: Account<'info, GlobalConfig>,

    pub authority: Signer<'info>,

    /// CHECK: validated via has_one constraint on global_config
    #[account(mut)]
    pub fee_receiver: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

/// Fees are collected off-chain in USDC by the keeper after each event.
/// This instruction exists as an admin utility to update the fee_receiver or fee_bps.
pub fn handler(ctx: Context<CollectFees>, new_fee_bps: Option<u16>) -> Result<()> {
    if let Some(bps) = new_fee_bps {
        require!(bps <= 500, AegisError::FeeBpsOutOfRange);
        ctx.accounts.global_config.fee_bps = bps;
    }

    emit!(FeesUpdated {
        fee_receiver: ctx.accounts.fee_receiver.key(),
        fee_bps: ctx.accounts.global_config.fee_bps,
    });

    Ok(())
}

#[event]
pub struct FeesUpdated {
    pub fee_receiver: Pubkey,
    pub fee_bps: u16,
}
