use anchor_lang::prelude::*;
use crate::state::{GlobalConfig, UserProtectionConfig, ProtectionEvent, ProtectionMode};
use crate::errors::AegisError;

#[derive(Accounts)]
#[instruction(health_before: u64, health_after: u64, amount_protected: u64, fee_charged: u64, dflow_savings_bps: u16)]
pub struct RecordProtectionEvent<'info> {
    #[account(
        mut,
        seeds = [b"global"],
        bump = global_config.bump,
    )]
    pub global_config: Account<'info, GlobalConfig>,

    #[account(
        mut,
        seeds = [b"protection", protection_config.owner.as_ref(), protection_config.kamino_obligation.as_ref()],
        bump = protection_config.bump,
    )]
    pub protection_config: Account<'info, UserProtectionConfig>,

    #[account(
        init,
        payer = keeper,
        space = ProtectionEvent::LEN,
        seeds = [
            b"event",
            protection_config.owner.as_ref(),
            &Clock::get()?.slot.to_le_bytes()
        ],
        bump
    )]
    pub protection_event: Account<'info, ProtectionEvent>,

    /// Must match GlobalConfig.keeper
    #[account(
        mut,
        constraint = keeper.key() == global_config.keeper @ AegisError::UnauthorizedKeeper
    )]
    pub keeper: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<RecordProtectionEvent>,
    health_before: u64,
    health_after: u64,
    amount_protected: u64,
    fee_charged: u64,
    dflow_savings_bps: u16,
) -> Result<()> {
    require!(!ctx.accounts.global_config.is_paused, AegisError::ProtocolPaused);
    require!(ctx.accounts.protection_config.is_active, AegisError::ProtectionNotActive);
    require!(health_before > 0, AegisError::InvalidHealthValues);
    require!(health_after >= health_before, AegisError::InvalidHealthValues);
    require!(amount_protected > 0, AegisError::ZeroAmount);

    let clock = Clock::get()?;
    let slot = clock.slot;

    let event = &mut ctx.accounts.protection_event;
    event.user = ctx.accounts.protection_config.owner;
    event.obligation = ctx.accounts.protection_config.kamino_obligation;
    event.health_before = health_before;
    event.health_after = health_after;
    event.amount_protected = amount_protected;
    event.fee_charged = fee_charged;
    event.dflow_savings_bps = dflow_savings_bps;
    event.protection_mode = ctx.accounts.protection_config.protection_mode.clone();
    event.keeper = ctx.accounts.keeper.key();
    event.timestamp = clock.unix_timestamp;
    event.slot = slot;
    event.bump = ctx.bumps.protection_event;

    // Update UserProtectionConfig
    let cfg = &mut ctx.accounts.protection_config;
    cfg.last_triggered = clock.unix_timestamp;
    cfg.trigger_count = cfg.trigger_count.saturating_add(1);

    // Update GlobalConfig cumulative stats
    let global = &mut ctx.accounts.global_config;
    global.total_protections = global.total_protections.saturating_add(1);
    global.total_value_protected = global
        .total_value_protected
        .saturating_add(amount_protected);

    emit!(ProtectionExecuted {
        user: event.user,
        obligation: event.obligation,
        health_before,
        health_after,
        amount_protected,
        fee_charged,
        dflow_savings_bps,
        keeper: event.keeper,
        slot,
    });

    Ok(())
}

#[event]
pub struct ProtectionExecuted {
    pub user: Pubkey,
    pub obligation: Pubkey,
    pub health_before: u64,
    pub health_after: u64,
    pub amount_protected: u64,
    pub fee_charged: u64,
    pub dflow_savings_bps: u16,
    pub keeper: Pubkey,
    pub slot: u64,
}
