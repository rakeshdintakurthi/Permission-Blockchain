// backend/routes/permissions.js
// Permission management routes.
// All routes are protected by JWT authentication.
// Grant and revoke routes call the smart contract via ethers.js.

const express = require("express");
const authJWT = require("../middleware/authJWT");
const AccessRequest = require("../models/AccessRequest");
const User = require("../models/User");
const { contract, fetchPermissionEvents } = require("../utils/blockchainClient");

const router = express.Router();

// Apply JWT middleware to ALL permission routes
router.use(authJWT);

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/permissions/request
//  A third-party app submits an access request for a user's data.
//  Body: { targetUserId, appAddress, appName, requestedScope, requestedDuration, reason? }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/request", async (req, res) => {
  try {
    const {
      targetUserId,
      appAddress,
      appName,
      requestedScope,
      requestedDuration,
      reason,
    } = req.body;

    // Validate required fields
    if (!targetUserId || !appAddress || !appName || !requestedScope) {
      return res.status(400).json({
        error: "targetUserId, appAddress, appName, and requestedScope are required.",
      });
    }

    // Validate Ethereum address format
    if (!/^0x[a-fA-F0-9]{40}$/.test(appAddress)) {
      return res.status(400).json({ error: "Invalid Ethereum app address." });
    }

    // Verify the target user exists
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ error: "Target user not found." });
    }

    // Check for duplicate pending request from the same app
    const existing = await AccessRequest.findOne({
      targetUserId,
      appAddress: appAddress.toLowerCase(),
      status: "pending",
    });
    if (existing) {
      return res.status(409).json({
        error: "A pending access request from this app already exists.",
        requestId: existing._id,
      });
    }

    // Persist the request to MongoDB
    const accessRequest = await AccessRequest.create({
      appAddress: appAddress.toLowerCase(),
      appName,
      targetUserId,
      targetUserWalletAddress: targetUser.walletAddress || "",
      requestedScope,
      requestedDuration: requestedDuration || 86400,
      reason: reason || "",
    });

    return res.status(201).json({
      message: "Access request submitted. The user will be notified.",
      request: accessRequest,
    });
  } catch (err) {
    console.error("Permission request error:", err);
    return res.status(500).json({ error: "Failed to submit access request." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/permissions/grant
//  Authenticated user approves a pending access request.
//  Backend calls grantPermission() on the smart contract.
//  Body: { requestId }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/grant", async (req, res) => {
  try {
    const { requestId } = req.body;

    if (!requestId) {
      return res.status(400).json({ error: "requestId is required." });
    }

    // Fetch and validate the access request
    const accessRequest = await AccessRequest.findById(requestId);
    if (!accessRequest) {
      return res.status(404).json({ error: "Access request not found." });
    }

    // Only the target user can approve their own requests
    if (accessRequest.targetUserId.toString() !== req.user.userId) {
      return res.status(403).json({
        error: "You can only approve access requests targeting your own account.",
      });
    }

    if (accessRequest.status !== "pending") {
      return res.status(400).json({
        error: `Cannot grant: request is already '${accessRequest.status}'.`,
      });
    }

    // User must have a wallet linked
    if (!req.user.walletAddress) {
      return res.status(400).json({
        error:
          "No wallet address linked to your account. Please connect MetaMask and link your wallet first.",
      });
    }

    // ── Smart Contract Interaction ─────────────────────────────────────────
    // The backend wallet signs and sends the grantPermission transaction.
    // Note: In production you may prefer the user to sign this via MetaMask
    // on the frontend (the frontend also triggers a MetaMask signing flow).
    // This backend call serves as a server-side confirmation.
    console.log(
      `Granting permission: user=${req.user.walletAddress}, app=${accessRequest.appAddress}, scope=${accessRequest.requestedScope}, duration=${accessRequest.requestedDuration}s`
    );

    const tx = await contract.grantPermission(
      accessRequest.appAddress,
      accessRequest.requestedScope,
      accessRequest.requestedDuration
    );
    const receipt = await tx.wait(); // Wait for transaction to be mined

    // Calculate expiry timestamp to mirror in MongoDB
    const expiresAt =
      accessRequest.requestedDuration > 0
        ? new Date(Date.now() + accessRequest.requestedDuration * 1000)
        : null;

    // Update the DB record with approval details
    accessRequest.status = "approved";
    accessRequest.txHash = receipt.hash;
    accessRequest.grantedAt = new Date();
    accessRequest.expiresAt = expiresAt;
    await accessRequest.save();

    return res.json({
      message: "Permission granted successfully on-chain.",
      txHash: receipt.hash,
      expiresAt: expiresAt ? expiresAt.toISOString() : "never",
      request: accessRequest,
    });
  } catch (err) {
    console.error("Grant permission error:", err);

    // Distinguish blockchain errors from other errors
    if (err.code === "CALL_EXCEPTION" || err.reason) {
      return res.status(400).json({
        error: `Smart contract rejected the transaction: ${err.reason || err.message}`,
      });
    }

    return res.status(500).json({ error: "Failed to grant permission. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/permissions/revoke
//  Authenticated user revokes an approved permission.
//  Backend calls revokePermission() on the smart contract.
//  Body: { requestId }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/revoke", async (req, res) => {
  try {
    const { requestId } = req.body;

    if (!requestId) {
      return res.status(400).json({ error: "requestId is required." });
    }

    const accessRequest = await AccessRequest.findById(requestId);
    if (!accessRequest) {
      return res.status(404).json({ error: "Access request not found." });
    }

    // Only the data owner can revoke
    if (accessRequest.targetUserId.toString() !== req.user.userId) {
      return res.status(403).json({ error: "You can only revoke your own permissions." });
    }

    if (accessRequest.status !== "approved") {
      return res.status(400).json({
        error: `Cannot revoke: permission is not in 'approved' state (current: '${accessRequest.status}').`,
      });
    }

    // ── Smart Contract Interaction ─────────────────────────────────────────
    console.log(
      `Revoking permission: user=${req.user.walletAddress}, app=${accessRequest.appAddress}`
    );

    const tx = await contract.revokePermission(accessRequest.appAddress);
    const receipt = await tx.wait();

    // Update DB record
    accessRequest.status = "revoked";
    await accessRequest.save();

    return res.json({
      message: "Permission revoked on-chain.",
      txHash: receipt.hash,
      request: accessRequest,
    });
  } catch (err) {
    console.error("Revoke permission error:", err);

    if (err.code === "CALL_EXCEPTION" || err.reason) {
      return res.status(400).json({
        error: `Smart contract rejected the revocation: ${err.reason || err.message}`,
      });
    }

    return res.status(500).json({ error: "Failed to revoke permission. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  GET /api/permissions/history
//  Returns all PermissionGranted and PermissionRevoked events from blockchain logs.
//  Query params: ?blockRange=10000 (optional, default 10000)
// ─────────────────────────────────────────────────────────────────────────────
router.get("/history", async (req, res) => {
  try {
    const blockRange = parseInt(req.query.blockRange) || 10000;

    // Clamp to a safe maximum to avoid timeouts on public RPCs
    const safeRange = Math.min(blockRange, 50000);

    const events = await fetchPermissionEvents(safeRange);

    return res.json({
      count: events.length,
      events,
    });
  } catch (err) {
    console.error("Fetch history error:", err);
    return res.status(500).json({ error: "Failed to fetch permission history from blockchain." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  GET /api/permissions/pending
//  Returns all pending access requests for the authenticated user.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/pending", async (req, res) => {
  try {
    const requests = await AccessRequest.find({
      targetUserId: req.user.userId,
      status: "pending",
    }).sort({ createdAt: -1 });

    return res.json({ requests });
  } catch (err) {
    console.error("Fetch pending error:", err);
    return res.status(500).json({ error: "Failed to fetch pending requests." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  GET /api/permissions/active
//  Returns all currently approved (non-revoked) permissions for the authenticated user.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/active", async (req, res) => {
  try {
    const permissions = await AccessRequest.find({
      targetUserId: req.user.userId,
      status: "approved",
    }).sort({ grantedAt: -1 });

    return res.json({ permissions });
  } catch (err) {
    console.error("Fetch active error:", err);
    return res.status(500).json({ error: "Failed to fetch active permissions." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/permissions/deny
//  Authenticated user denies a pending access request (no on-chain action needed).
//  Body: { requestId }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/deny", async (req, res) => {
  try {
    const { requestId } = req.body;

    if (!requestId) {
      return res.status(400).json({ error: "requestId is required." });
    }

    const accessRequest = await AccessRequest.findById(requestId);
    if (!accessRequest) {
      return res.status(404).json({ error: "Access request not found." });
    }

    if (accessRequest.targetUserId.toString() !== req.user.userId) {
      return res.status(403).json({ error: "You can only deny your own requests." });
    }

    if (accessRequest.status !== "pending") {
      return res.status(400).json({
        error: `Cannot deny: request is already '${accessRequest.status}'.`,
      });
    }

    accessRequest.status = "denied";
    await accessRequest.save();

    return res.json({ message: "Access request denied.", request: accessRequest });
  } catch (err) {
    console.error("Deny request error:", err);
    return res.status(500).json({ error: "Failed to deny request." });
  }
});

module.exports = router;
