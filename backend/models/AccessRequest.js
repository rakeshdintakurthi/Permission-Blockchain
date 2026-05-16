// backend/models/AccessRequest.js
// Tracks permission requests submitted by third-party apps.
// A request moves through states: pending → approved | denied.

const mongoose = require("mongoose");

const AccessRequestSchema = new mongoose.Schema(
  {
    // Address of the third-party app requesting access (acts as appAddress on-chain)
    appAddress: {
      type: String,
      required: [true, "App address is required"],
      lowercase: true,
      match: [/^0x[a-f0-9]{40}$/, "Invalid Ethereum address"],
    },

    // Human-readable name of the requesting app (for display purposes)
    appName: {
      type: String,
      required: [true, "App name is required"],
      trim: true,
    },

    // The user whose data is being requested (references User._id)
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Wallet address of the target user (denormalized for quick blockchain calls)
    targetUserWalletAddress: {
      type: String,
      required: true,
      lowercase: true,
    },

    // Comma-separated data scopes being requested (e.g. "email,profile")
    requestedScope: {
      type: String,
      required: [true, "Requested scope is required"],
    },

    // How long the app wants access (in seconds); 0 = permanent
    requestedDuration: {
      type: Number,
      default: 86400, // 24 hours
      min: 0,
    },

    // Current lifecycle state of the request
    status: {
      type: String,
      enum: ["pending", "approved", "denied", "revoked"],
      default: "pending",
      index: true,
    },

    // Brief justification message from the requesting app
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    // Transaction hash of the on-chain grant (populated after approval)
    txHash: {
      type: String,
      default: null,
    },

    // Timestamp when the permission was granted on-chain
    grantedAt: {
      type: Date,
      default: null,
    },

    // Expiry date mirror from the blockchain (for quick DB queries)
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("AccessRequest", AccessRequestSchema);
