// backend/middleware/verifyConsent.js
// Consent verification middleware.
// Runs on EVERY request to /api/data/:userId.
// Queries the blockchain to confirm the requesting app has valid consent
// before the route handler returns any user data.

const { checkPermissionOnChain } = require("../utils/blockchainClient");

/**
 * Express middleware that gates data access behind an on-chain consent check.
 *
 * Expected request shape:
 *   - req.params.userId   — the MongoDB user ID of the data owner
 *   - req.user.walletAddress — wallet of the data owner (from JWT, set by authJWT)
 *   - req.headers["x-app-address"] — Ethereum address of the requesting app
 *
 * If the permission is missing, expired, or revoked on-chain → 403 Forbidden.
 * If the header is missing → 400 Bad Request.
 */
const verifyConsent = async (req, res, next) => {
  try {
    // The requesting app must identify itself via a custom header
    const appAddress = req.headers["x-app-address"];

    if (!appAddress) {
      return res.status(400).json({
        error:
          "Missing X-App-Address header. Third-party apps must send their Ethereum address.",
      });
    }

    // Validate basic address format
    if (!/^0x[a-fA-F0-9]{40}$/.test(appAddress)) {
      return res.status(400).json({ error: "Invalid app address format." });
    }

    // The data owner's wallet address comes from the JWT (set by authJWT)
    const userWalletAddress = req.user?.walletAddress;

    if (!userWalletAddress) {
      return res.status(401).json({
        error: "User wallet address not found. Ensure the user has linked a wallet.",
      });
    }

    // ── On-chain consent check ──────────────────────────────────────────────
    const { isValid, expiresAt, scope } = await checkPermissionOnChain(
      userWalletAddress,
      appAddress
    );

    if (!isValid) {
      return res.status(403).json({
        error:
          "Access denied. The requesting app does not have valid consent to access this user's data. " +
          "Permission may have been revoked or has expired.",
      });
    }

    // Attach consent details so route handlers can filter data by scope
    req.consent = {
      isValid,
      expiresAt: expiresAt.toString(),
      scope,          // e.g. "email,profile"
      appAddress,
    };

    next();
  } catch (err) {
    console.error("verifyConsent error:", err);
    return res.status(500).json({
      error: "Failed to verify consent on blockchain. Please try again.",
    });
  }
};

module.exports = verifyConsent;
