// backend/models/User.js
// Mongoose schema for platform users.
// Stores hashed password and linked Ethereum wallet address.

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema(
  {
    // Display name — shown on the dashboard
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true,
      trim: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [30, "Username must be at most 30 characters"],
    },

    // Email for login
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/\S+@\S+\.\S+/, "Please enter a valid email address"],
    },

    // Bcrypt-hashed password — never stored in plaintext
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
    },

    // Ethereum wallet address linked to this user account.
    // Used as the `userAddress` parameter in smart-contract calls.
    walletAddress: {
      type: String,
      default: null,
      lowercase: true, // Normalize to lowercase for consistent comparisons
      match: [/^0x[a-f0-9]{40}$/, "Invalid Ethereum address"],
    },

    // Role for potential future role-based access control
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

// ─────────────────────────────────────────────────────────────────────────────
//  Pre-save hook: hash password before persisting
// ─────────────────────────────────────────────────────────────────────────────
UserSchema.pre("save", async function (next) {
  // Only hash if the password field was modified (avoids double-hashing on updates)
  if (!this.isModified("password")) return next();

  try {
    const salt = await bcrypt.genSalt(12); // Salt rounds: 12 is a good security/performance trade-off
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Instance method: compare a plaintext password against the stored hash
// ─────────────────────────────────────────────────────────────────────────────
UserSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ─────────────────────────────────────────────────────────────────────────────
//  Transform: never send the password hash over the wire
// ─────────────────────────────────────────────────────────────────────────────
UserSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    return ret;
  },
});

module.exports = mongoose.model("User", UserSchema);
