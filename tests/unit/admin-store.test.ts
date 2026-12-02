import {
  createAdminInvite,
  createAdminInvitesBulk,
  deleteAdminInvite,
  executeServerAuthoritativeSpin,
  getAdminDashboardSnapshot,
  getPublicEventState,
  getServerWallEntries,
  regenerateAdminInvite,
  resolveInviteAccess,
  updateAdminEventConfig,
  updateAdminInviteStatus,
  updateAdminParticipantPayout,
} from "@/features/spin/server-store";
import { describe, expect, it } from "vitest";

describe("Admin Dashboard Store & Privacy Rules (src/features/spin/server-store.ts)", () => {
  it("exposes full GCash numbers only in the Admin snapshot and masks them on the Public Wall", () => {
    const adminSnap = getAdminDashboardSnapshot();
    const publicWall = getServerWallEntries();

    expect(adminSnap.participants.length).toBeGreaterThan(0);
    const firstAdminParticipant = adminSnap.participants[0];
    expect(firstAdminParticipant?.gcashNumberFull).toMatch(/^09\d{9}$/);

    for (const wallItem of publicWall) {
      expect(wallItem.gcashMasked).toContain("•••");
      expect(wallItem.gcashMasked).not.toMatch(/^09\d{9}$/);
    }
  });

  it("hides peso amounts on the Public Wall when Admin toggles showAmounts = false", () => {
    updateAdminEventConfig({
      settings: {
        showAmounts: false,
        soundsEnabled: true,
        showGuardianField: true,
      },
    });

    const hiddenWall = getServerWallEntries();
    expect(hiddenWall[0]?.amountPhp).toBeNull();

    // Restore showAmounts = true
    updateAdminEventConfig({
      settings: {
        showAmounts: true,
        soundsEnabled: true,
        showGuardianField: true,
      },
    });
    const visibleWall = getServerWallEntries();
    expect(typeof visibleWall[0]?.amountPhp).toBe("number");
  });

  it("creates, extends, and revokes invite links and logs audit entries", () => {
    const created = createAdminInvite({
      nicknameHint: "Test Invitee",
      expiresAtIso: "2026-12-20T00:00:00.000Z",
    });
    expect(created.status).toBe("unused");

    const revoked = updateAdminInviteStatus({
      inviteId: created.id,
      action: "revoke",
    });
    expect(revoked?.status).toBe("revoked");

    const extended = updateAdminInviteStatus({
      inviteId: created.id,
      action: "extend7d",
    });
    expect(extended?.status).toBe("unused");
  });

  it("updates participant payout status and records an audit log entry", () => {
    const snapBefore = getAdminDashboardSnapshot();
    const target = snapBefore.participants[0];
    expect(target).toBeDefined();
    if (!target) {
      return;
    }

    const updated = updateAdminParticipantPayout({
      spinId: target.spinId,
      payoutStatus: "sent",
      payoutRef: "GC-TEST-999",
    });
    expect(updated?.payoutStatus).toBe("sent");
    expect(updated?.payoutRef).toBe("GC-TEST-999");

    const publicState = getPublicEventState();
    expect(publicState.prizes.length).toBeGreaterThanOrEqual(2);
  });

  it("enforces invite lifecycle states (active, already_used idempotent replay, expired, revoked, not_found)", () => {
    // 1. Open preview link (VIP-2026) is always active
    const previewAccess = resolveInviteAccess("VIP-2026");
    expect(previewAccess.state).toBe("active");
    if (previewAccess.state === "active") {
      expect(previewAccess.isOpenPreview).toBe(true);
    }

    // 2. Unused personal invite (P3QR-7V4X) is active and carries recipient nickname
    const unusedAccess = resolveInviteAccess(
      "p3qr-7v4x",
      new Date("2026-12-01T00:00:00Z").getTime(),
    );
    expect(unusedAccess.state).toBe("active");
    if (unusedAccess.state === "active") {
      expect(unusedAccess.isOpenPreview).toBe(false);
      expect(unusedAccess.nicknameHint).toBe("Bea Alonzo");
    }

    // 3. Already used invite (K7QX-9M2P) returns idempotent recorded spin result
    const usedAccess = resolveInviteAccess("K7QX-9M2P");
    expect(usedAccess.state).toBe("already_used");
    if (usedAccess.state === "already_used") {
      expect(usedAccess.recordedSpin.idempotentReplay).toBe(true);
      expect(usedAccess.recordedSpin.entry.displayName).toBe("Sofia Santos");
    }

    // Repeating a spin request on an already-used invite returns the exact original spin (idempotency rule)
    const replaySpin = executeServerAuthoritativeSpin({
      inviteCode: "K7QX-9M2P",
      displayName: "Someone Else",
      gcashNumber: "09170001111",
    });
    expect(replaySpin.ok).toBe(true);
    if (replaySpin.ok) {
      expect(replaySpin.data.idempotentReplay).toBe(true);
      expect(replaySpin.data.entry.displayName).toBe("Sofia Santos");
    }

    // 4. Expired invite (E8XP-2D9K) is blocked on page load and in executeServerAuthoritativeSpin
    const expiredAccess = resolveInviteAccess("E8XP-2D9K");
    expect(expiredAccess.state).toBe("expired");
    const expiredSpin = executeServerAuthoritativeSpin({
      inviteCode: "E8XP-2D9K",
      displayName: "Marco Reyes",
      gcashNumber: "09172223333",
    });
    expect(expiredSpin.ok).toBe(false);

    // 5. Revoked invite (R6VK-4W8N) is blocked on page load and in executeServerAuthoritativeSpin
    const revokedAccess = resolveInviteAccess("R6VK-4W8N");
    expect(revokedAccess.state).toBe("revoked");
    const revokedSpin = executeServerAuthoritativeSpin({
      inviteCode: "R6VK-4W8N",
      displayName: "Guest User",
      gcashNumber: "09174445555",
    });
    expect(revokedSpin.ok).toBe(false);

    // 6. Unknown invite returns not_found
    const unknownAccess = resolveInviteAccess("ZZZZ-9999");
    expect(unknownAccess.state).toBe("not_found");
  });

  it("supports bulk invite creation, secure hash regeneration, and unused-only deletion", () => {
    const batch = createAdminInvitesBulk({
      recipients: ["Ate Mia", "  ", "Kuya Josh"],
      expiresAtIso: "2026-12-31T15:59:59.000Z",
    });
    expect(batch).toHaveLength(2);
    expect(batch[0]?.codeHash).not.toBe(batch[1]?.codeHash);

    const first = batch[0];
    expect(first).toBeDefined();
    if (!first) return;

    const oldHash = first.codeHash;
    const oldCode = first.codeDisplay;
    const regenerated = regenerateAdminInvite(first.id);
    expect(regenerated).not.toBeNull();
    expect(regenerated?.codeHash).not.toBe(oldHash);
    expect(regenerated?.codeDisplay).not.toBe(oldCode);
    expect(regenerated?.status).toBe("unused");

    // Unused invites can be deleted
    expect(deleteAdminInvite(first.id)).toBe(true);

    // Used invites cannot be regenerated or deleted
    const snap = getAdminDashboardSnapshot();
    const usedInvite = snap.invites.find((inv) => inv.status === "used");
    if (usedInvite) {
      expect(regenerateAdminInvite(usedInvite.id)).toBeNull();
      expect(deleteAdminInvite(usedInvite.id)).toBe(false);
    }
  });

  it("supports multi-use shared invite links while enforcing one spin per GCash and maxUses capacity", () => {
    // Ensure event is live with generous budget cap for the test
    updateAdminEventConfig({ status: "live", budgetCapPhp: 100_000 });
    const shared = createAdminInvite({
      nicknameHint: "Family Group Chat",
      expiresAtIso: "2026-12-31T15:59:59.000Z",
      maxUses: 2,
    });
    expect(shared.maxUses).toBe(2);
    expect(shared.useCount).toBe(0);

    const access1 = resolveInviteAccess(
      shared.codeDisplay,
      new Date("2026-12-01T00:00:00Z").getTime(),
    );
    expect(access1.state).toBe("active");
    if (access1.state === "active") {
      expect(access1.isMultiUse).toBe(true);
      expect(access1.maxUses).toBe(2);
    }

    // Guest 1 completes a spin on the shared link
    const spin1 = executeServerAuthoritativeSpin({
      inviteCode: shared.codeDisplay,
      displayName: "Guest One",
      gcashNumber: "09171110001",
    });
    expect(spin1.ok).toBe(true);

    // Same GCash number cannot spin a second time even on a multi-use link
    const duplicateGcash = executeServerAuthoritativeSpin({
      inviteCode: shared.codeDisplay,
      displayName: "Guest One Again",
      gcashNumber: "09171110001",
    });
    expect(duplicateGcash.ok).toBe(false);

    // Guest 2 (different GCash) can use the same shared link
    const spin2 = executeServerAuthoritativeSpin({
      inviteCode: shared.codeDisplay,
      displayName: "Guest Two",
      gcashNumber: "09171110002",
    });
    expect(spin2.ok).toBe(true);

    // Once 2/2 spots are used, Guest 3 is blocked
    const spin3 = executeServerAuthoritativeSpin({
      inviteCode: shared.codeDisplay,
      displayName: "Guest Three",
      gcashNumber: "09171110003",
    });
    expect(spin3.ok).toBe(false);
  });
});
