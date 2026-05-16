// backend/server.js
// Main Express application entry point
// Wires together middleware, routes, and the MongoDB connection.

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const permissionsRoutes = require("./routes/permissions");
const dataRoutes = require("./routes/data");

const app = express();

// ─────────────────────────────────────────────────────────────────────────────
//  Security & Middleware
// ─────────────────────────────────────────────────────────────────────────────

// Secure HTTP headers
app.use(helmet());

// Allow cross-origin requests from the React dev server
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);

// Parse incoming JSON bodies
app.use(express.json());

// ── Rate Limiting ──────────────────────────────────────────────────────────
// Global limiter: 100 requests per 15-minute window per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this IP, please try again later." },
});

// Strict limiter for auth routes: 10 attempts per 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many auth attempts. Please wait before trying again." },
});

app.use(globalLimiter);

// ─────────────────────────────────────────────────────────────────────────────
//  Routes
// ─────────────────────────────────────────────────────────────────────────────

// Health-check endpoint (no auth required)
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    network: process.env.NETWORK || "unknown",
  });
});

// Auth routes (register / login) — apply strict rate limiter
app.use("/api/auth", authLimiter, authRoutes);

// Permission management routes
app.use("/api/permissions", permissionsRoutes);

// Protected data access routes (consent-verified)
app.use("/api/data", dataRoutes);

// ── 404 handler ────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

// ── Global error handler ───────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error." });
});

// ─────────────────────────────────────────────────────────────────────────────
//  MongoDB Connection & Server Start
// ─────────────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/consent_system";

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
    app.listen(PORT, () => {
      console.log(`🚀 Backend server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

module.exports = app; // Exported for testing
