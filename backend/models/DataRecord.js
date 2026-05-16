// backend/models/DataRecord.js
// Represents a piece of user data stored in the system.
// Access to this data is gated by blockchain consent verification.

const mongoose = require("mongoose");

const DataRecordSchema = new mongoose.Schema(
  {
    // The user who owns this data record
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // The Ethereum address of the owning user (denormalized for quick lookup)
    userWalletAddress: {
      type: String,
      required: true,
      lowercase: true,
    },

    // The data category — must match one of the scope strings in the Permission
    dataType: {
      type: String,
      required: true,
      enum: ["email", "profile", "dob", "location", "health", "financial"],
    },

    // The actual data payload (kept simple for demo purposes)
    content: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    // Sensitivity classification for UI presentation
    sensitivityLevel: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("DataRecord", DataRecordSchema);
