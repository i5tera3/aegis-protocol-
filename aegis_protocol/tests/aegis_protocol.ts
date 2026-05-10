import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import { assert } from "chai";
import { AegisProtocol } from "../target/types/aegis_protocol";

describe("aegis_protocol", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.AegisProtocol as Program<AegisProtocol>;
  const authority = provider.wallet as anchor.Wallet;

  // Keypairs
  const keeper = Keypair.generate();
  const fakeObligation = Keypair.generate();

  // PDAs
  let globalConfigPda: PublicKey;
  let globalConfigBump: number;
  let protectionConfigPda: PublicKey;

  before(async () => {
    [globalConfigPda, globalConfigBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("global")],
      program.programId
    );

    [protectionConfigPda] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("protection"),
        authority.publicKey.toBuffer(),
        fakeObligation.publicKey.toBuffer(),
      ],
      program.programId
    );

    // Airdrop SOL to keeper for transaction fees
    const sig = await provider.connection.requestAirdrop(
      keeper.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(sig);
  });

  // ─────────────────────────────────────────────
  // initialize_global
  // ─────────────────────────────────────────────
  it("initializes global config", async () => {
    await program.methods
      .initializeGlobal(keeper.publicKey, authority.publicKey, 10)
      .accounts({
        globalConfig: globalConfigPda,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const config = await program.account.globalConfig.fetch(globalConfigPda);
    assert.equal(config.keeper.toBase58(), keeper.publicKey.toBase58());
    assert.equal(config.feeBps, 10);
    assert.isFalse(config.isPaused);
    assert.equal(config.totalUsers, 0);
    assert.equal(config.totalProtections.toNumber(), 0);
  });

  // ─────────────────────────────────────────────
  // register_protection
  // ─────────────────────────────────────────────
  it("registers a protection config", async () => {
    await program.methods
      .registerProtection(
        fakeObligation.publicKey,
        new BN(14_000), // 1.4x threshold
        { partialRepay: {} },
        20,            // 20% repay
        false          // auto-execute
      )
      .accounts({
        globalConfig: globalConfigPda,
        protectionConfig: protectionConfigPda,
        owner: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const cfg = await program.account.userProtectionConfig.fetch(protectionConfigPda);
    assert.equal(cfg.owner.toBase58(), authority.publicKey.toBase58());
    assert.equal(cfg.healthThreshold.toNumber(), 14_000);
    assert.isTrue(cfg.isActive);
    assert.equal(cfg.repayPct, 20);
    assert.isFalse(cfg.notificationOnly);
    assert.deepEqual(cfg.protectionMode, { partialRepay: {} });

    // Global counter incremented
    const global = await program.account.globalConfig.fetch(globalConfigPda);
    assert.equal(global.totalUsers, 1);
  });

  // ─────────────────────────────────────────────
  // register_protection — boundary validation
  // ─────────────────────────────────────────────
  it("rejects threshold below 1.1x", async () => {
    const badObligation = Keypair.generate();
    const [badCfgPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("protection"), authority.publicKey.toBuffer(), badObligation.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .registerProtection(badObligation.publicKey, new BN(10_999), { notifyOnly: {} }, 10, false)
        .accounts({
          globalConfig: globalConfigPda,
          protectionConfig: badCfgPda,
          owner: authority.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      assert.fail("should have thrown ThresholdOutOfRange");
    } catch (e: any) {
      assert.include(e.message, "ThresholdOutOfRange");
    }
  });

  it("rejects repay_pct above 50", async () => {
    const badObligation = Keypair.generate();
    const [badCfgPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("protection"), authority.publicKey.toBuffer(), badObligation.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .registerProtection(badObligation.publicKey, new BN(14_000), { partialRepay: {} }, 51, false)
        .accounts({
          globalConfig: globalConfigPda,
          protectionConfig: badCfgPda,
          owner: authority.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      assert.fail("should have thrown RepayPctOutOfRange");
    } catch (e: any) {
      assert.include(e.message, "RepayPctOutOfRange");
    }
  });

  // ─────────────────────────────────────────────
  // update_protection
  // ─────────────────────────────────────────────
  it("updates protection config", async () => {
    await program.methods
      .updateProtection(new BN(16_000), { notifyOnly: {} }, 30, true)
      .accounts({
        globalConfig: globalConfigPda,
        protectionConfig: protectionConfigPda,
        owner: authority.publicKey,
      })
      .rpc();

    const cfg = await program.account.userProtectionConfig.fetch(protectionConfigPda);
    assert.equal(cfg.healthThreshold.toNumber(), 16_000);
    assert.isTrue(cfg.notificationOnly);
    assert.equal(cfg.repayPct, 30);
    assert.deepEqual(cfg.protectionMode, { notifyOnly: {} });
  });

  // ─────────────────────────────────────────────
  // record_protection_event — keeper only
  // ─────────────────────────────────────────────
  it("records a protection event (keeper)", async () => {
    // First switch config back to auto-execute so event is valid
    await program.methods
      .updateProtection(new BN(14_000), { partialRepay: {} }, 20, false)
      .accounts({
        globalConfig: globalConfigPda,
        protectionConfig: protectionConfigPda,
        owner: authority.publicKey,
      })
      .rpc();

    const slot = await provider.connection.getSlot();
    const slotBytes = Buffer.alloc(8);
    slotBytes.writeBigUInt64LE(BigInt(slot));

    const [eventPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("event"), authority.publicKey.toBuffer(), slotBytes],
      program.programId
    );

    await program.methods
      .recordProtectionEvent(
        new BN(13_700), // health_before 1.37x
        new BN(16_800), // health_after  1.68x
        new BN(1_240_000_000), // $1,240 USDC (6 decimals)
        new BN(1_240_000),    // $1.24 fee (0.1%)
        184               // 1.84% saved vs reference
      )
      .accounts({
        globalConfig: globalConfigPda,
        protectionConfig: protectionConfigPda,
        protectionEvent: eventPda,
        keeper: keeper.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([keeper])
      .rpc();

    const event = await program.account.protectionEvent.fetch(eventPda);
    assert.equal(event.healthBefore.toNumber(), 13_700);
    assert.equal(event.healthAfter.toNumber(), 16_800);
    assert.equal(event.amountProtected.toNumber(), 1_240_000_000);
    assert.equal(event.keeper.toBase58(), keeper.publicKey.toBase58());

    // Global stats updated
    const global = await program.account.globalConfig.fetch(globalConfigPda);
    assert.equal(global.totalProtections.toNumber(), 1);
    assert.equal(global.totalValueProtected.toNumber(), 1_240_000_000);
  });

  it("rejects record_protection_event from non-keeper", async () => {
    const impostor = Keypair.generate();
    const sig = await provider.connection.requestAirdrop(impostor.publicKey, anchor.web3.LAMPORTS_PER_SOL);
    await provider.connection.confirmTransaction(sig);

    const slot = await provider.connection.getSlot();
    const slotBytes = Buffer.alloc(8);
    slotBytes.writeBigUInt64LE(BigInt(slot));
    const [eventPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("event"), authority.publicKey.toBuffer(), slotBytes],
      program.programId
    );

    try {
      await program.methods
        .recordProtectionEvent(new BN(13_700), new BN(16_800), new BN(1_000_000), new BN(1_000), 100)
        .accounts({
          globalConfig: globalConfigPda,
          protectionConfig: protectionConfigPda,
          protectionEvent: eventPda,
          keeper: impostor.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([impostor])
        .rpc();
      assert.fail("should have thrown UnauthorizedKeeper");
    } catch (e: any) {
      assert.include(e.message, "UnauthorizedKeeper");
    }
  });

  // ─────────────────────────────────────────────
  // deactivate_protection
  // ─────────────────────────────────────────────
  it("deactivates a protection config", async () => {
    await program.methods
      .deactivateProtection()
      .accounts({
        globalConfig: globalConfigPda,
        protectionConfig: protectionConfigPda,
        owner: authority.publicKey,
      })
      .rpc();

    const cfg = await program.account.userProtectionConfig.fetch(protectionConfigPda);
    assert.isFalse(cfg.isActive);
  });

  // ─────────────────────────────────────────────
  // emergency_pause
  // ─────────────────────────────────────────────
  it("pauses and unpauses the protocol", async () => {
    await program.methods
      .emergencyPause(true)
      .accounts({ globalConfig: globalConfigPda, authority: authority.publicKey })
      .rpc();

    let global = await program.account.globalConfig.fetch(globalConfigPda);
    assert.isTrue(global.isPaused);

    await program.methods
      .emergencyPause(false)
      .accounts({ globalConfig: globalConfigPda, authority: authority.publicKey })
      .rpc();

    global = await program.account.globalConfig.fetch(globalConfigPda);
    assert.isFalse(global.isPaused);
  });
});
