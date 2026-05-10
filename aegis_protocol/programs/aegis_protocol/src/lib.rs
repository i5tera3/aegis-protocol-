use anchor_lang::prelude::*;

pub mod errors;
pub mod instructions;
pub mod state;

use instructions::*;
use state::ProtectionMode;

declare_id!("6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y");

#[program]
pub mod aegis_protocol {
    use super::*;

    /// Deploy and configure protocol parameters.
    /// Called once by the admin after deployment.
    pub fn initialize_global(
        ctx: Context<InitializeGlobal>,
        keeper: Pubkey,
        fee_receiver: Pubkey,
        fee_bps: u16,
    ) -> Result<()> {
        initialize_global::handler(ctx, keeper, fee_receiver, fee_bps)
    }

    /// User creates a protection config for a Kamino obligation.
    pub fn register_protection(
        ctx: Context<RegisterProtection>,
        kamino_obligation: Pubkey,
        health_threshold: u64,
        protection_mode: ProtectionMode,
        repay_pct: u8,
        notification_only: bool,
    ) -> Result<()> {
        register_protection::handler(
            ctx,
            kamino_obligation,
            health_threshold,
            protection_mode,
            repay_pct,
            notification_only,
        )
    }

    /// User modifies threshold, mode, or repay percentage.
    pub fn update_protection(
        ctx: Context<UpdateProtection>,
        health_threshold: u64,
        protection_mode: ProtectionMode,
        repay_pct: u8,
        notification_only: bool,
    ) -> Result<()> {
        update_protection::handler(ctx, health_threshold, protection_mode, repay_pct, notification_only)
    }

    /// User pauses or permanently removes protection.
    pub fn deactivate_protection(ctx: Context<DeactivateProtection>) -> Result<()> {
        deactivate_protection::handler(ctx)
    }

    /// Keeper-only: log a completed protection execution on-chain.
    /// Creates an immutable ProtectionEvent PDA.
    pub fn record_protection_event(
        ctx: Context<RecordProtectionEvent>,
        health_before: u64,
        health_after: u64,
        amount_protected: u64,
        fee_charged: u64,
        dflow_savings_bps: u16,
    ) -> Result<()> {
        record_protection_event::handler(
            ctx,
            health_before,
            health_after,
            amount_protected,
            fee_charged,
            dflow_savings_bps,
        )
    }

    /// Devnet demo entrypoint — records a ProtectionEvent without requiring an
    /// existing GlobalConfig / UserProtectionConfig.  Used by /api/execute on
    /// devnet to produce on-chain execution proof when Kamino isn't available.
    pub fn demo_record_event(
        ctx: Context<DemoRecordEvent>,
        event_id: u64,
        obligation: Pubkey,
        health_before: u64,
        health_after: u64,
        amount_protected: u64,
    ) -> Result<()> {
        demo_record_event::handler(
            ctx,
            event_id,
            obligation,
            health_before,
            health_after,
            amount_protected,
        )
    }

    /// Admin: halt all keeper activity protocol-wide.
    pub fn emergency_pause(ctx: Context<EmergencyPause>, paused: bool) -> Result<()> {
        emergency_pause::handler(ctx, paused)
    }

    /// Admin: update fee configuration.
    pub fn collect_fees(ctx: Context<CollectFees>, new_fee_bps: Option<u16>) -> Result<()> {
        collect_fees::handler(ctx, new_fee_bps)
    }
}
