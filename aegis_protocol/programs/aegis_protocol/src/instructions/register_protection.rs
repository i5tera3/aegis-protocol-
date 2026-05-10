use anchor_lang::prelude::*;
use crate::state::{GlobalConfig, UserProtectionConfig, ProtectionMode};
use crate::errors::AegisError;

/// Kamino lending program ID (mainnet).
/// The obligation account's owner must equal this key.
pub const KLEND_PROGRAM_ID: Pubkey =
    pubkey!("KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD");

#[derive(Accounts)]
#[instruction(kamino_obligation: Pubkey)]
pub struct RegisterProtection<'info> {
    #[account(
        seeds = [b"global"],
        bump = global_config.bump,
    )]
    pub global_config: Account<'info, GlobalConfig>,

    #[account(
        init,
        payer = owner,
        space = UserProtectionConfig::LEN,
        seeds = [b"protection", owner.key().as_ref(), kamino_obligation.as_ref()],
        bump
    )]
    pub protection_config: Account<'info, UserProtectionConfig>,

    /// The Kamino ObligationState account being protected.
    /// Key must match the `kamino_obligation` argument.
    /// Owner must be the Kamino lending program — prevents fake obligation registration.
    ///
    /// CHECK: key equality enforced by constraint; owner enforced in handler.
    #[account(
        constraint = kamino_obligation_account.key() == kamino_obligation @ AegisError::InvalidObligation
    )]
    pub kamino_obligation_account: UncheckedAccount<'info>,

    #[account(mut)]
    pub owner: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<RegisterProtection>,
    kamino_obligation: Pubkey,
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

    // Verify the obligation account is owned by the Kamino lending program.
    require_keys_eq!(
        *ctx.accounts.kamino_obligation_account.owner,
        KLEND_PROGRAM_ID,
        AegisError::InvalidObligation
    );

    let cfg = &mut ctx.accounts.protection_config;
    cfg.owner = ctx.accounts.owner.key();
    cfg.kamino_obligation = kamino_obligation;
    cfg.health_threshold = health_threshold;
    cfg.protection_mode = protection_mode.clone();
    cfg.repay_pct = repay_pct;
    cfg.notification_only = notification_only;
    cfg.is_active = true;
    cfg.created_at = Clock::get()?.unix_timestamp;
    cfg.last_triggered = 0;
    cfg.trigger_count = 0;
    cfg.bump = ctx.bumps.protection_config;

    // Increment global user counter
    ctx.accounts.global_config.total_users = ctx
        .accounts
        .global_config
        .total_users
        .saturating_add(1);

    emit!(ProtectionRegistered {
        owner: cfg.owner,
        obligation: kamino_obligation,
        health_threshold,
        protection_mode,
        repay_pct,
        notification_only,
    });

    Ok(())
}

#[event]
pub struct ProtectionRegistered {
    pub owner: Pubkey,
    pub obligation: Pubkey,
    pub health_threshold: u64,
    pub protection_mode: ProtectionMode,
    pub repay_pct: u8,
    pub notification_only: bool,
}
