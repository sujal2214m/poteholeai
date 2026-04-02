/**
 * src/models/Pothole.js
 * ---------------------
 * Mongoose schema for a pothole document.
 *
 * Key design decisions:
 *
 * 1. GeoJSON Point  — location is stored as GeoJSON so MongoDB can run
 *    geospatial queries (e.g. "find all potholes within 500m of this GPS point").
 *    The 2dsphere index is required for these queries to work.
 *
 * 2. statusHistory  — every status change is appended here (never overwritten).
 *    This gives a full audit trail: who changed what, when, and why.
 *
 * 3. severity (0–1) — directly maps to the YOLOv8 confidence score.
 *    High confidence → high severity → road workers prioritise it first.
 *
 * 4. Compound index  — (status, region) speeds up the most common dashboard query:
 *    "show me all pending potholes in Ward 5".
 */

const mongoose = require("mongoose");

// ── Sub-schema: one entry per status change ────────────────────────────────
const statusEventSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      enum: ["detected", "pending", "in_progress", "submitted", "completed", "rejected"],
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null, // null = automated (vehicle unit)
    },
    note: {
      type: String,
      default: "",
      maxlength: 500,
    },
  },
  { _id: false, timestamps: { createdAt: "changedAt", updatedAt: false } }
);

// ── Main schema ────────────────────────────────────────────────────────────
const potholeSchema = new mongoose.Schema(
  {
    // ── Location ────────────────────────────────────────────────────────────
    location: {
      type: {
        type: String,
        enum: ["Point"],
        required: true,
        default: "Point",
      },
      coordinates: {
        type: [Number],   // [longitude, latitude]  — NOTE: GeoJSON is [lng, lat]
        required: true,
        validate: {
          validator: ([lng, lat]) =>
            lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90,
          message: "Invalid coordinates. Must be [longitude, latitude].",
        },
      },
    },

    address:  { type: String, default: "" },      // reverse-geocoded later (optional)
    region:   { type: String, default: "unknown", index: true },

    // ── Images ──────────────────────────────────────────────────────────────
    detectedImageUrl: { type: String, required: true },   // Cloudinary URL
    repairImageUrl:   { type: String, default: null },    // set after worker submits

    // ── Detection metadata ──────────────────────────────────────────────────
    severity: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
      // Map to human label for quick filtering
      get: (v) => parseFloat(v.toFixed(4)),
    },

    // ── Workflow ────────────────────────────────────────────────────────────
    status: {
      type: String,
      enum: ["detected", "pending", "in_progress", "submitted", "completed", "rejected"],
      default: "detected",
      index: true,
    },

    assignedWorker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    statusHistory: {
      type: [statusEventSchema],
      default: [],
    },

    detectedAt:  { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  {
    timestamps: true,   // adds createdAt + updatedAt automatically
    toJSON:  { getters: true, virtuals: true },
    toObject: { getters: true, virtuals: true },
  }
);

// ── Indexes ────────────────────────────────────────────────────────────────
potholeSchema.index({ location: "2dsphere" });             // geospatial queries
potholeSchema.index({ status: 1, region: 1 });             // dashboard list view
potholeSchema.index({ detectedAt: -1 });                   // sort newest first

// ── Virtual: severity label ────────────────────────────────────────────────
potholeSchema.virtual("severityLabel").get(function () {
  if (this.severity >= 0.75) return "high";
  if (this.severity >= 0.50) return "medium";
  return "low";
});

// ── Static: find potholes near a GPS point ─────────────────────────────────
potholeSchema.statics.findNear = function (lng, lat, radiusMeters = 500) {
  return this.find({
    location: {
      $near: {
        $geometry: { type: "Point", coordinates: [lng, lat] },
        $maxDistance: radiusMeters,
      },
    },
  });
};

module.exports = mongoose.model("Pothole", potholeSchema);
