/**
 * src/controllers/workerController.js
 * -------------------------------------
 * Controller for worker-specific operations.
 */

const User    = require("../models/User");
const Pothole = require("../models/Pothole");

// ── GET /api/workers  (admin only) ────────────────────────────────────────
// Returns all active worker accounts — used to populate the assign dropdown.
exports.listWorkers = async (req, res) => {
  const workers = await User.find({ role: "worker", isActive: true })
    .select("name email assignedRegion")
    .sort({ name: 1 })
    .lean();

  res.json({ success: true, data: workers });
};

// ── GET /api/workers/me/tasks  (worker only) ──────────────────────────────
// Returns potholes assigned to the logged-in worker, sorted by status priority.
exports.getMyTasks = async (req, res) => {
  const potholes = await Pothole.find({
    assignedWorker: req.user._id,
    status: { $in: ["pending", "in_progress", "submitted"] },
  })
    .sort({ detectedAt: -1 })
    .lean({ virtuals: true });

  res.json({ success: true, data: potholes });
};
