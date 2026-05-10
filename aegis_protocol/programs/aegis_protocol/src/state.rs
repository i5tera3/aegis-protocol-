use anchor_lang::prelude::*;

// ─────────────────────────────────────────────
// GlobalConfig   PDA: [b"global"]
// ─────────────────────────────────────────────
#[account]
#[derive(Default)]
pub struct GlobalConfig {
    /// Protocol admin / upgrade authority
    pub authority: Pubkey,
    /// Authorized keeper wallet — only this key can call record_protection_event
    pub keeper: Pubkey,
    /// Fee collection wallet
    pub fee_receiver: Pubkey,
    /// Protocol fee in basis points (default 10 = 0.1 %)
    pub fee_bps: u16,
    /// Cumulative metrics (publicly verifiable on-chain)
    pub total_users: u32,
    pub total_protections: u64,
    /// USDC micro-lamports (6 decimals)
    pub total_value_protected: u64,
    /// Emergency stop — keeper checks this before executing
    pub is_paused: bool,
    pub bump: u8,
}

impl GlobalConfig {
    pub const LEN: usize = 8          // discriminator
        + 32 + 32 + 32                // authority, keeper, fee_receiver
        + 2                           // fee_bps
        + 4 + 8 + 8                   // counters
        + 1 + 1;                      // is_paused, bump
}

// ─────────────────────────────────────────────
// UserProtectionConfig  PDA: [b"protection", owner, obligation]
// ─────────────────────────────────────────────
#[account]
pub struct UserProtectionConfig {
    pub owner: Pubkey,
    /// Kamino ObligationState PDA being protected
    pub kamino_obligation: Pubkey,
    /// Health threshold scaled by 1e4 (e.g. 14000 = 1.4x). Range: 11000–20000.
    pub health_threshold: u64,
    pub protection_mode: ProtectionMode,
    /// Percentage of total debt to repay (1–50)
    pub repay_pct: u8,
    /// When true: send Solflare Blink, do NOT auto-execute
    pub notification_only: bool,
    pub is_active: bool,
    pub created_at: i64,
    pub last_triggered: i64,
    pub trigger_count: u32,
    pub bump: u8,
}

impl UserProtectionConfig {
    pub const LEN: usize = 8          // discriminator
        + 32 + 32                     // owner, kamino_obligation
        + 8                           // health_threshold
        + 1 + 4                       // protection_mode enum (1 tag + 4 padding)
        + 1 + 1 + 1                   // repay_pct, notification_only, is_active
        + 8 + 8 + 4                   // timestamps + trigger_count
        + 1;                          // bump
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Default)]
pub enum ProtectionMode {
    #[default]
    NotifyOnly,
    PartialRepay,
}

// ─────────────────────────────────────────────
// ProtectionEvent   PDA: [b"event", owner, slot_bytes]
// ─────────────────────────────────────────────
#[account]
pub struct ProtectionEvent {
    pub user: Pubkey,
    pub obligation: Pubkey,
    /// Scaled 1e4
    pub health_before: u64,
    /// Scaled 1e4
    pub health_after: u64,
    /// USDC micro-lamports
    pub amount_protected: u64,
    /// Protocol fee collected
    pub fee_charged: u64,
    /// DFlow execution price vs reference (basis points saved)
    pub dflow_savings_bps: u16,
    pub protection_mode: ProtectionMode,
    pub keeper: Pubkey,
    pub timestamp: i64,
    pub slot: u64,
    pub bump: u8,
}

impl ProtectionEvent {
    pub const LEN: usize = 8          // discriminator
        + 32 + 32                     // user, obligation
        + 8 + 8 + 8 + 8              // health_before/after, amount, fee
        + 2                           // dflow_savings_bps
        + 1 + 4                       // protection_mode
        + 32                          // keeper
        + 8 + 8 + 1;                  // timestamp, slot, bump
}
