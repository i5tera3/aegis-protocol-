use anchor_lang::prelude::*;
use crate::state::GlobalConfig;
use crate::errors::AegisError;

#[derive(Accounts)]
pub struct InitializeGlobal<'info> {
    #[account(
        init,
        payer = authority,
        space = GlobalConfig::LEN,
        seeds = [b"global"],
        bump
    )]
    pub global_config: Account<'info, GlobalConfig>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<InitializeGlobal>,
    keeper: Pubkey,
    fee_receiver: Pubkey,
    fee_bps: u16,
) -> Result<()> {
    require!(fee_bps <= 500, AegisError::FeeBpsOutOfRange);

    let cfg = &mut ctx.accounts.global_config;
    cfg.authority = ctx.accounts.authority.key();
    cfg.keeper = keeper;
    cfg.fee_receiver = fee_receiver;
    cfg.fee_bps = fee_bps;
    cfg.total_users = 0;
    cfg.total_protections = 0;
    cfg.total_value_protected = 0;
    cfg.is_paused = false;
    cfg.bump = ctx.bumps.global_config;

    emit!(GlobalInitialized {
        authority: cfg.authority,
        keeper,
        fee_bps,
    });

    Ok(())
}

#[event]
pub struct GlobalInitialized {
    pub authority: Pubkey,
    pub keeper: Pubkey,
    pub fee_bps: u16,
}
