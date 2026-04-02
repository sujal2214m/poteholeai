/**
 * src/models/User.js
 * ------------------
 * Mongoose schema for admin and worker accounts.
 *
 * Roles:
 *   admin  — can view all potholes, assign workers, approve/reject repairs
 *   worker — can only see their assigned potholes, submit repair proof
 *
 * Security notes:
 *   - Passwords are hashed with bcrypt (cost factor 12) on pre-save hook
 *   - passwordHash is excluded from all JSON responses via `select: false`
 *   - comparePassword() uses bcrypt.compare() which is timing-safe
 */

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name:  { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },

    passwordHash: {
      type: String,
      required: true,
      select: false,   // NEVER returned in queries unless explicitly requested
    },

    role: {
      type: String,
      enum: ["admin", "worker"],
      default: "worker",
    },

    assignedRegion: { type: String, default: "" },
    isActive:       { type: Boolean, default: true },
  },
  { timestamps: true }
);

// ── Pre-save: hash password only when it changes ───────────────────────────
userSchema.pre("save", async function (next) {
  // Only hash if the passwordHash field was just set (new user or password change)
  if (!this.isModified("passwordHash")) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  next();
});

// ── Instance method: verify password ─────────────────────────────────────
userSchema.methods.comparePassword = function (plainText) {
  return bcrypt.compare(plainText, this.passwordHash);
};

// ── Instance method: safe public data (no hash) ────────────────────────────
userSchema.methods.toPublic = function () {
  return {
    _id:            this._id,
    name:           this.name,
    email:          this.email,
    role:           this.role,
    assignedRegion: this.assignedRegion,
  };
};

module.exports = mongoose.model("User", userSchema);
