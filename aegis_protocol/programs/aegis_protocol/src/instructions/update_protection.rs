use anchor_lang::prelude::*;
use crate::state::{GlobalConfig, UserProtectionConfig, ProtectionMode};
use crate::errors::AegisError;

#[derive(Accounts)]
pub struct UpdateProtection<'info> {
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

pub fn handler(
    ctx: Context<UpdateProtection>,
    health_threshold: u64,
    protection_mode: ProtectionMode,
    repay_pct: u8,
    notification_only: bool,
) -> Result<()> {
    require!(!ctx.accounts.global_config.is_paused, AegisError::ProtocolPaused);
    require!(
        health_threshold >= 11_000 && health_threshold <= 20_000,
        AegisError::ThresholdOutOfRange
    );
    require!(repay_pct >= 1 && repay_pct <= 50, AegisError::RepayPctOutOfRange);

    let cfg = &mut ctx.accounts.protection_config;
    cfg.health_threshold = health_threshold;
    cfg.protection_mode = protection_mode;
    cfg.repay_pct = repay_pct;
    cfg.notification_only = notification_only;
    cfg.is_active = true;

    emit!(ProtectionUpdated {
        owner: cfg.owner,
        obligation: cfg.kamino_obligation,
        health_threshold,
        repay_pct,
    });

    Ok(())
}

#[event]
pub struct ProtectionUpdated {
    pub owner: Pubkey,
    pub obligation: Pubkey,
    pub health_threshold: u64,
    pub repay_pct: u8,
}
