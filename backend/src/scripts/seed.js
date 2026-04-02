/**
 * src/scripts/seed.js
 * --------------------
 * Populates the database with demo data for testing and presentations.
 *
 * Creates:
 *   - 1 admin account
 *   - 2 worker accounts
 *   - 10 potholes at realistic Mumbai GPS coordinates
 *
 * Run: npm run seed
 * ⚠️  This DELETES all existing potholes and users first!
 *     Only use in development / demo environments.
 */

require("dotenv").config({ path: require("path").join(__dirname, "../../.env") });
const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");
const User     = require("../models/User");
const Pothole  = require("../models/Pothole");

// ── Demo GPS coordinates (Mumbai area potholes) ────────────────────────────
const DEMO_LOCATIONS = [
  { lat: 19.0760, lng: 72.8777, region: "Ward-A" },
  { lat: 19.0825, lng: 72.8803, region: "Ward-A" },
  { lat: 19.0695, lng: 72.8750, region: "Ward-A" },
  { lat: 19.1136, lng: 72.8697, region: "Ward-B" },
  { lat: 19.1080, lng: 72.8770, region: "Ward-B" },
  { lat: 19.1200, lng: 72.8650, region: "Ward-B" },
  { lat: 19.0540, lng: 72.8320, region: "Ward-C" },
  { lat: 19.0480, lng: 72.8280, region: "Ward-C" },
  { lat: 19.0390, lng: 72.8400, region: "Ward-C" },
  { lat: 19.0610, lng: 72.8360, region: "Ward-C" },
];

const STATUSES = [
  "detected", "detected", "detected",
  "pending",
  "in_progress", "in_progress",
  "submitted",
  "completed", "completed",
  "rejected",
];

// Placeholder image (1×1 red GIF) encoded as base64 — just for demo
const PLACEHOLDER_IMAGE_URL =
  "https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg";

async function seed() {
  try {
    // ── Wipe existing data ──────────────────────────────────────────────────
    await Promise.all([User.deleteMany(), Pothole.deleteMany()]);
    console.log("🗑️   Cleared existing data");

    // ── Create users ────────────────────────────────────────────────────────
    const passwordHash = await bcrypt.hash("password123", 12);

    const [admin, worker1, worker2] = await User.insertMany([
      {
        name: "Admin User", email: "admin@pothole.app",
        passwordHash, role: "admin", assignedRegion: "",
      },
      {
        name: "Ravi Kumar", email: "ravi@pothole.app",
        passwordHash, role: "worker", assignedRegion: "Ward-A",
      },
      {
        name: "Priya Singh", email: "priya@pothole.app",
        passwordHash, role: "worker", assignedRegion: "Ward-B",
      },
    ]);

    console.log("👤  Created users:");
    console.log("    admin@pothole.app  / password123  (admin)");
    console.log("    ravi@pothole.app   / password123  (worker - Ward-A)");
    console.log("    priya@pothole.app  / password123  (worker - Ward-B)");

    // ── Create potholes ─────────────────────────────────────────────────────
    const potholes = DEMO_LOCATIONS.map((loc, i) => {
      const status   = STATUSES[i];
      const severity = parseFloat((Math.random() * 0.5 + 0.45).toFixed(3));
      const worker   = loc.region === "Ward-A" ? worker1 : loc.region === "Ward-B" ? worker2 : null;

      const history = [{ status: "detected", note: "Auto-detected by vehicle unit" }];
      if (["pending","in_progress","submitted","completed","rejected"].includes(status)) {
        history.push({ status: "pending", changedBy: admin._id, note: "Worker assigned" });
      }
      if (["in_progress","submitted","completed","rejected"].includes(status)) {
        history.push({ status: "in_progress", changedBy: worker?._id || admin._id, note: "Work started" });
      }
      if (["submitted","completed","rejected"].includes(status)) {
        history.push({ status: "submitted", changedBy: worker?._id || admin._id, note: "Repair submitted" });
      }
      if (status === "completed") {
        history.push({ status: "completed", changedBy: admin._id, note: "Marked complete" });
      }
      if (status === "rejected") {
        history.push({ status: "rejected", changedBy: admin._id, note: "Proof insufficient" });
      }

      return {
        location: { type: "Point", coordinates: [loc.lng, loc.lat] },
        region:    loc.region,
        detectedImageUrl: PLACEHOLDER_IMAGE_URL,
        repairImageUrl:   ["submitted","completed"].includes(status) ? PLACEHOLDER_IMAGE_URL : null,
        severity,
        status,
        assignedWorker: ["pending","in_progress","submitted","completed","rejected"].includes(status)
          ? (worker?._id || null)
          : null,
        statusHistory:  history,
        detectedAt:     new Date(Date.now() - i * 3_600_000),
        completedAt:    status === "completed" ? new Date() : null,
      };
    });

    await Pothole.insertMany(potholes);
    console.log(`\n🕳️   Created ${potholes.length} demo potholes`);

  } catch (err) {
    console.error("❌  Seed failed:", err.message);
  }
}

// Support running directly via `node seed.js`
if (require.main === module) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      console.log("✅  Connected to MongoDB\n");
      await seed();
      console.log("\n✅  Seed complete! Start the server with: npm run dev\n");
    } finally {
      await mongoose.disconnect();
    }
  })();
}

module.exports = seed;

