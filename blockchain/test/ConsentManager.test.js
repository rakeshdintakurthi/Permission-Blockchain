// test/ConsentManager.test.js
// Comprehensive unit tests for ConsentManager.sol
// Run: npx hardhat test

const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("ConsentManager", function () {
  // ───────────────────────────────────────────────────────────────────────────
  //  Test fixtures
  // ───────────────────────────────────────────────────────────────────────────
  let consentManager;
  let owner;  // Simulates a data-owning user
  let app;    // Simulates a third-party application
  let other;  // An unrelated account

  // Common test values
  const SCOPE = "email,profile,dob";
  const ONE_HOUR = 3600; // seconds

  beforeEach(async function () {
    [owner, app, other] = await ethers.getSigners();

    const ConsentManager = await ethers.getContractFactory("ConsentManager");
    consentManager = await ConsentManager.deploy();
    await consentManager.waitForDeployment();
  });

  // ───────────────────────────────────────────────────────────────────────────
  //  Test 1 — grantPermission: happy path
  // ───────────────────────────────────────────────────────────────────────────
  describe("grantPermission", function () {
    it("should grant permission and emit PermissionGranted event", async function () {
      const tx = await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);

      // Verify event emission
      await expect(tx)
        .to.emit(consentManager, "PermissionGranted")
        .withArgs(
          owner.address,
          app.address,
          SCOPE,
          (val) => val > 0n // expiresAt should be a future timestamp
        );

      // Verify stored state via checkPermission
      const [isValid, expiresAt, scope] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(true);
      expect(scope).to.equal(SCOPE);
      expect(expiresAt).to.be.gt(0n);
    });

    it("should allow granting a permission that never expires (durationSeconds = 0)", async function () {
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, 0);

      const [isValid, expiresAt, scope] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(true);
      expect(expiresAt).to.equal(0n); // 0 means no expiry
      expect(scope).to.equal(SCOPE);
    });

    it("should revert if appAddress is the zero address", async function () {
      await expect(
        consentManager
          .connect(owner)
          .grantPermission(ethers.ZeroAddress, SCOPE, ONE_HOUR)
      ).to.be.revertedWith("ConsentManager: invalid app address");
    });

    it("should revert if user tries to grant permission to themselves", async function () {
      await expect(
        consentManager
          .connect(owner)
          .grantPermission(owner.address, SCOPE, ONE_HOUR)
      ).to.be.revertedWith("ConsentManager: cannot grant permission to self");
    });

    it("should revert if scope is an empty string", async function () {
      await expect(
        consentManager
          .connect(owner)
          .grantPermission(app.address, "", ONE_HOUR)
      ).to.be.revertedWith("ConsentManager: scope cannot be empty");
    });

    it("should allow updating (re-granting) a permission with a new scope and duration", async function () {
      // Initial grant
      await consentManager
        .connect(owner)
        .grantPermission(app.address, "email", ONE_HOUR);

      // Re-grant with extended scope
      const newScope = "email,profile,location";
      await consentManager
        .connect(owner)
        .grantPermission(app.address, newScope, ONE_HOUR * 2);

      const [isValid, , scope] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(true);
      expect(scope).to.equal(newScope);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  //  Test 2 — revokePermission: happy path
  // ───────────────────────────────────────────────────────────────────────────
  describe("revokePermission", function () {
    beforeEach(async function () {
      // Pre-grant permission so revoke tests have something to work with
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);
    });

    it("should revoke an active permission and emit PermissionRevoked", async function () {
      const tx = await consentManager
        .connect(owner)
        .revokePermission(app.address);

      await expect(tx)
        .to.emit(consentManager, "PermissionRevoked")
        .withArgs(owner.address, app.address);

      const [isValid] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(false);
    });

    it("should revert when trying to revoke a permission that is not active", async function () {
      // First revoke — should succeed
      await consentManager.connect(owner).revokePermission(app.address);

      // Second revoke — should fail because it's already revoked
      await expect(
        consentManager.connect(owner).revokePermission(app.address)
      ).to.be.revertedWith("ConsentManager: permission not active");
    });

    it("should revert when revoking for the zero address", async function () {
      await expect(
        consentManager.connect(owner).revokePermission(ethers.ZeroAddress)
      ).to.be.revertedWith("ConsentManager: invalid app address");
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  //  Test 3 — checkPermission: expiry logic
  // ───────────────────────────────────────────────────────────────────────────
  describe("Permission expiry", function () {
    it("should return isValid = false after the permission has expired", async function () {
      // Grant a short-lived permission (1 second)
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, 1);

      // Still valid immediately after granting
      const [validBefore] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(validBefore).to.equal(true);

      // Advance chain time by 10 seconds to ensure expiry
      await time.increase(10);

      const [validAfter] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(validAfter).to.equal(false);
    });

    it("should return isValid = true for a non-expiring permission regardless of time", async function () {
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, 0); // 0 = never expires

      // Fast-forward 1 year
      await time.increase(365 * 24 * 3600);

      const [isValid] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  //  Test 4 — Unauthorized / isolation checks
  // ───────────────────────────────────────────────────────────────────────────
  describe("Unauthorized access", function () {
    it("should return isValid = false for an app that was never granted permission", async function () {
      const [isValid, expiresAt, scope] = await consentManager.checkPermission(
        owner.address,
        app.address
      );
      expect(isValid).to.equal(false);
      expect(expiresAt).to.equal(0n);
      expect(scope).to.equal("");
    });

    it("should isolate permissions between different users", async function () {
      // owner grants app access; `other` should still have no access
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);

      const [isValid] = await consentManager.checkPermission(
        other.address,
        app.address
      );
      expect(isValid).to.equal(false);
    });

    it("should not allow one user to revoke another user's permission", async function () {
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);

      // `other` attempts to revoke owner's permission — should revert
      // because other has never granted this permission themselves
      await expect(
        consentManager.connect(other).revokePermission(app.address)
      ).to.be.revertedWith("ConsentManager: permission not active");
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  //  Test 5 — getPermission raw struct
  // ───────────────────────────────────────────────────────────────────────────
  describe("getPermission", function () {
    it("should return the full Permission struct with correct fields", async function () {
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);

      const perm = await consentManager.getPermission(owner.address, app.address);
      expect(perm.isGranted).to.equal(true);
      expect(perm.scope).to.equal(SCOPE);
      expect(perm.expiresAt).to.be.gt(0n);
    });

    it("should reflect revoked state in raw struct", async function () {
      await consentManager
        .connect(owner)
        .grantPermission(app.address, SCOPE, ONE_HOUR);
      await consentManager.connect(owner).revokePermission(app.address);

      const perm = await consentManager.getPermission(owner.address, app.address);
      expect(perm.isGranted).to.equal(false);
      // Scope and expiresAt are preserved for audit purposes
      expect(perm.scope).to.equal(SCOPE);
    });
  });
});
