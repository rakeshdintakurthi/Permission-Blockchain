// backend/routes/auth.js
// Authentication routes: register and login.
// Returns a signed JWT on success.

const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
//  Helper: sign a JWT for a user
// ─────────────────────────────────────────────────────────────────────────────
const signToken = (user) => {
  return jwt.sign(
    {
      userId: user._id,
      walletAddress: user.walletAddress,
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" } // Token valid for 7 days
  );
};

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/auth/register
//  Body: { username, email, password, walletAddress? }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/register", async (req, res) => {
  try {
    const { username, email, password, walletAddress } = req.body;

    // Basic validation
    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ error: "username, email, and password are required." });
    }

    // Check for duplicate email or username
    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: "An account with that email or username already exists." });
    }

    // Validate wallet address if provided
    if (walletAddress && !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ error: "Invalid Ethereum wallet address." });
    }

    // Create user — password will be hashed by the pre-save hook in User.js
    const user = await User.create({
      username,
      email: email.toLowerCase(),
      password,
      walletAddress: walletAddress ? walletAddress.toLowerCase() : null,
    });

    const token = signToken(user);

    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        walletAddress: user.walletAddress,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    // Handle Mongoose validation errors gracefully
    if (err.name === "ValidationError") {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ error: messages.join(". ") });
    }
    return res.status(500).json({ error: "Registration failed. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  POST /api/auth/login
//  Body: { email, password }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    // Find user — include password field (normally excluded by toJSON transform)
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+password"
    );

    if (!user) {
      // Deliberately vague error to prevent user enumeration
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // Compare plaintext password against stored hash
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const token = signToken(user);

    return res.json({
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        walletAddress: user.walletAddress,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  PATCH /api/auth/wallet
//  Allows an authenticated user to link / update their wallet address.
//  Body: { walletAddress }
// ─────────────────────────────────────────────────────────────────────────────
const authJWT = require("../middleware/authJWT");

router.patch("/wallet", authJWT, async (req, res) => {
  try {
    const { walletAddress } = req.body;

    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ error: "A valid Ethereum wallet address is required." });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { walletAddress: walletAddress.toLowerCase() },
      { new: true }
    );

    return res.json({
      message: "Wallet address updated.",
      walletAddress: user.walletAddress,
    });
  } catch (err) {
    console.error("Wallet update error:", err);
    return res.status(500).json({ error: "Failed to update wallet address." });
  }
});

module.exports = router;
