use anchor_lang::prelude::*;
use crate::state::GlobalConfig;
use crate::errors::AegisError;

#[derive(Accounts)]
pub struct EmergencyPause<'info> {
    #[account(
        mut,
        seeds = [b"global"],
        bump = global_config.bump,
        has_one = authority @ AegisError::UnauthorizedAuthority,
    )]
    pub global_config: Account<'info, GlobalConfig>,

    pub authority: Signer<'info>,
}

pub fn handler(ctx: Context<EmergencyPause>, paused: bool) -> Result<()> {
    ctx.accounts.global_config.is_paused = paused;

    emit!(PauseStateChanged { paused });

    Ok(())
}

#[event]
pub struct PauseStateChanged {
    pub paused: bool,
}
