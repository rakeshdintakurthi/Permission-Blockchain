// backend/routes/data.js
// Protected data access routes.
// Every route here is gated by:
//   1. authJWT      — validates the user's JWT
//   2. verifyConsent — queries the blockchain to confirm on-chain consent

const express = require("express");
const authJWT = require("../middleware/authJWT");
const verifyConsent = require("../middleware/verifyConsent");
const DataRecord = require("../models/DataRecord");
const User = require("../models/User");

const router = express.Router();

// Apply both middleware layers to every route in this file
router.use(authJWT);
router.use(verifyConsent);

// ─────────────────────────────────────────────────────────────────────────────
//  GET /api/data/:userId
//  Returns the data records of userId that fall within the consented scope.
//
//  The verifyConsent middleware has already confirmed:
//    - The app's permission is granted and not expired.
//    - req.consent.scope contains the allowed data categories.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    // Verify the requested userId matches the authenticated user
    // (A user can only request their own data via this consent-gated route)
    if (userId !== req.user.userId) {
      return res.status(403).json({
        error: "You may only access your own data through this endpoint.",
      });
    }

    // Parse the granted scope into an array of allowed data types
    // e.g. "email,profile,dob" → ["email", "profile", "dob"]
    const allowedTypes = req.consent.scope
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    // Fetch only the data records that match the consented scope
    const records = await DataRecord.find({
      userId,
      dataType: { $in: allowedTypes },
    });

    return res.json({
      userId,
      consentedScope: req.consent.scope,
      expiresAt: req.consent.expiresAt,
      appAddress: req.consent.appAddress,
      recordCount: records.length,
      data: records,
    });
  } catch (err) {
    console.error("Data fetch error:", err);
    return res.status(500).json({ error: "Failed to retrieve data." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/data/seed
//  Utility endpoint to seed sample data records for development/testing.
//  Protected by consent middleware just like GET routes.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/seed", async (req, res) => {
  try {
    const userId = req.user.userId;
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    // Sample data records covering various data types
    const sampleRecords = [
      {
        userId,
        userWalletAddress: user.walletAddress || "",
        dataType: "email",
        content: { email: user.email },
        sensitivityLevel: "medium",
      },
      {
        userId,
        userWalletAddress: user.walletAddress || "",
        dataType: "profile",
        content: {
          username: user.username,
          joinedAt: user.createdAt,
        },
        sensitivityLevel: "low",
      },
      {
        userId,
        userWalletAddress: user.walletAddress || "",
        dataType: "dob",
        content: { dateOfBirth: "1990-01-15" },
        sensitivityLevel: "high",
      },
      {
        userId,
        userWalletAddress: user.walletAddress || "",
        dataType: "location",
        content: { city: "New York", country: "US" },
        sensitivityLevel: "medium",
      },
    ];

    // Upsert to avoid duplicates when seeding multiple times
    await DataRecord.deleteMany({ userId });
    const created = await DataRecord.insertMany(sampleRecords);

    return res.status(201).json({
      message: `Seeded ${created.length} data records.`,
      records: created,
    });
  } catch (err) {
    console.error("Seed error:", err);
    return res.status(500).json({ error: "Failed to seed data." });
  }
});

module.exports = router;
