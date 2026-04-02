/**
 * src/routes/workers.js
 * ----------------------
 * Worker management routes.
 *
 * GET  /api/workers           → list all workers (for admin assign dropdown)
 * GET  /api/workers/me/tasks  → worker's own assigned potholes
 */

const router = require("express").Router();
const { authenticate, requireRole } = require("../middleware/auth");
const {
  listWorkers,
  getMyTasks,
} = require("../controllers/workerController");

// Admin: fetch list of all workers (populate assign dropdown in UI)
router.get("/", authenticate, requireRole("admin"), listWorkers);

// Worker: fetch only their own assigned potholes
router.get("/me/tasks", authenticate, getMyTasks);

module.exports = router;
