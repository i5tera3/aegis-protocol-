use anchor_lang::prelude::*;
use crate::state::{ProtectionEvent, ProtectionMode};

/// Demo-only entrypoint that records a ProtectionEvent on-chain WITHOUT
/// requiring an existing GlobalConfig / UserProtectionConfig (i.e. without
/// Kamino being deployed on the same cluster).
///
/// Usable on devnet for execution-proof artifacts.  PDA seeds:
///     [b"demo-event", signer, event_id.to_le_bytes()]
///
/// `event_id` is a client-supplied u64 (typically `Date.now()` or a random
/// number).  Using a client argument — instead of `Clock::get()?.slot` —
/// removes the off-chain / on-chain slot race that otherwise breaks the
/// `init` constraint.
#[derive(Accounts)]
#[instruction(
    event_id: u64,
    obligation: Pubkey,
    health_before: u64,
    health_after: u64,
    amount_protected: u64,
)]
pub struct DemoRecordEvent<'info> {
    #[account(
        init,
        payer = signer,
        space = ProtectionEvent::LEN,
        seeds = [
            b"demo-event",
            signer.key().as_ref(),
            &event_id.to_le_bytes()
        ],
        bump
    )]
    pub demo_event: Account<'info, ProtectionEvent>,

    #[account(mut)]
    pub signer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<DemoRecordEvent>,
    event_id: u64,
    obligation: Pubkey,
    health_before: u64,
    health_after: u64,
    amount_protected: u64,
) -> Result<()> {
    let clock = Clock::get()?;

    let event = &mut ctx.accounts.demo_event;
    event.user              = ctx.accounts.signer.key();
    event.obligation        = obligation;
    event.health_before     = health_before;
    event.health_after      = health_after;
    event.amount_protected  = amount_protected;
    event.fee_charged       = 0;
    event.dflow_savings_bps = 0;
    event.protection_mode   = ProtectionMode::PartialRepay;
    event.keeper            = ctx.accounts.signer.key();
    event.timestamp         = clock.unix_timestamp;
    event.slot              = clock.slot;
    event.bump              = ctx.bumps.demo_event;

    msg!("=== AEGIS PROTECTION EVENT (devnet demo) ===");
    msg!("event_id:         {}", event_id);
    msg!("obligation:       {}", obligation);
    msg!("health_before:    {} (scaled 1e4)", health_before);
    msg!("health_after:     {} (scaled 1e4)", health_after);
    msg!("amount_protected: {} (USDC 1e6)", amount_protected);
    msg!("user:             {}", event.user);
    msg!("slot:             {}", clock.slot);
    msg!("=== END EVENT ===");

    emit!(DemoEventRecorded {
        user:              event.user,
        obligation,
        event_id,
        health_before,
        health_after,
        amount_protected,
        slot:              clock.slot,
    });

    Ok(())
}

#[event]
pub struct DemoEventRecorded {
    pub user: Pubkey,
    pub obligation: Pubkey,
    pub event_id: u64,
    pub health_before: u64,
    pub health_after: u64,
    pub amount_protected: u64,
    pub slot: u64,
}
