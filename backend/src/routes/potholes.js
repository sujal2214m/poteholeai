/**
 * src/routes/potholes.js
 * -----------------------
 * Pothole API route definitions.
 *
 * Public route (no auth):
 *   POST /api/potholes         — vehicle unit sends detections
 *
 * Protected routes (JWT required):
 *   GET  /api/potholes         — list potholes (admin + worker)
 *   GET  /api/potholes/:id     — pothole detail (admin + worker)
 *
 * Admin-only routes:
 *   PATCH /api/potholes/:id/status  — update workflow status
 *   PATCH /api/potholes/:id/assign  — assign worker
 *
 * Worker routes:
 *   POST  /api/potholes/:id/repair  — submit repair proof photo
 */

const router = require("express").Router();
const ctrl   = require("../controllers/potholeController");
const { authenticate, requireRole } = require("../middleware/auth");
const upload = require("../middleware/upload");

// ── Public ────────────────────────────────────────────────────────────────
// The vehicle unit posts here without authentication.
// In production you'd add API-key auth for the vehicle unit.
router.post(
  "/",
  upload.single("image"),   // parse multipart body, put file in req.file
  ctrl.createPothole
);

// ── Authenticated ─────────────────────────────────────────────────────────
router.get("/",    authenticate, ctrl.getPotholes);
router.get("/:id", authenticate, ctrl.getPotholeById);

// ── Admin only ────────────────────────────────────────────────────────────
router.patch("/:id/status", authenticate, requireRole("admin"), ctrl.updateStatus);
router.patch("/:id/assign", authenticate, requireRole("admin"), ctrl.assignWorker);

// ── Worker (submit repair proof) ──────────────────────────────────────────
router.post(
  "/:id/repair",
  authenticate,
  upload.single("image"),
  ctrl.submitRepair
);

module.exports = router;
