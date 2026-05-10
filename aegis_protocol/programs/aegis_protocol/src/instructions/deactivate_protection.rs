use anchor_lang::prelude::*;
use crate::state::{GlobalConfig, UserProtectionConfig};
use crate::errors::AegisError;

#[derive(Accounts)]
pub struct DeactivateProtection<'info> {
    #[account(seeds = [b"global"], bump = global_config.bump)]
    pub global_config: Account<'info, GlobalConfig>,

    #[account(
        mut,
        seeds = [b"protection", owner.key().as_ref(), protection_config.kamino_obligation.as_ref()],
        bump = protection_config.bump,
        has_one = owner,
    )]
    pub protection_config: Account<'info, UserProtectionConfig>,

    pub owner: Signer<'info>,
}

pub fn handler(ctx: Context<DeactivateProtection>) -> Result<()> {
    let cfg = &mut ctx.accounts.protection_config;
    require!(cfg.is_active, AegisError::ProtectionNotActive);

    cfg.is_active = false;

    emit!(ProtectionDeactivated {
        owner: cfg.owner,
        obligation: cfg.kamino_obligation,
    });

    Ok(())
}

#[event]
pub struct ProtectionDeactivated {
    pub owner: Pubkey,
    pub obligation: Pubkey,
}
