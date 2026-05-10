use anchor_lang::prelude::*;

#[error_code]
pub enum AegisError {
    #[msg("Health threshold must be between 1.1x and 2.0x (11000–20000)")]
    ThresholdOutOfRange,

    #[msg("Repay percentage must be between 1 and 50")]
    RepayPctOutOfRange,

    #[msg("Protection config is not active")]
    ProtectionNotActive,

    #[msg("Protection config is already active")]
    ProtectionAlreadyActive,

    #[msg("Caller is not the authorized keeper")]
    UnauthorizedKeeper,

    #[msg("Caller is not the protocol authority")]
    UnauthorizedAuthority,

    #[msg("Protocol is currently paused")]
    ProtocolPaused,

    #[msg("Health ratio values are invalid (before must be > 0, after must be >= before)")]
    InvalidHealthValues,

    #[msg("Amount protected must be greater than zero")]
    ZeroAmount,

    #[msg("Fee basis points must be <= 500 (5%)")]
    FeeBpsOutOfRange,

    #[msg("Account is not owned by the Kamino lending program")]
    InvalidObligation,
}
