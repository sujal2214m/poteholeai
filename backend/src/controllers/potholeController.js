/**
 * src/controllers/potholeController.js
 * -------------------------------------
 * Business logic for every pothole-related API endpoint.
 *
 * All functions are async — errors are caught by express-async-errors
 * and forwarded to the global error handler automatically.
 */

const Pothole = require("../models/Pothole");
const { uploadStream } = require("../config/cloudinary");
const { emitNewPothole, emitPotholeUpdated } = require("../socket/socketHandler");

// ──────────────────────────────────────────────────────────────────────────
// POST /api/potholes
// Called by the Python vehicle unit when a pothole is detected.
//
// Expects multipart/form-data:
//   image      → JPEG file
//   latitude   → float string
//   longitude  → float string
//   confidence → float string (0–1)
//   timestamp  → ISO 8601 string (optional)
// ──────────────────────────────────────────────────────────────────────────
exports.createPothole = async (req, res) => {
  const { latitude, longitude, confidence, timestamp, region } = req.body;

  // ── Validate required fields ─────────────────────────────────────────────
  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  const conf = parseFloat(confidence);

  if (isNaN(lat) || isNaN(lng)) {
    return res.status(400).json({
      success: false,
      error: "latitude and longitude must be valid numbers.",
    });
  }
  if (!req.file) {
    return res.status(400).json({ success: false, error: "An image file is required." });
  }

  // ── Upload image to Cloudinary ────────────────────────────────────────────
  // req.file.buffer is available because we use multer memoryStorage
  const uploadResult = await uploadStream(
    req.file.buffer,
    "potholes/detected",
    {
      // Auto-optimize: convert to WebP, compress to 80% quality
      transformation: [{ fetch_format: "auto", quality: "auto:good" }],
    }
  );

  // ── Create database document ──────────────────────────────────────────────
  const pothole = await Pothole.create({
    location: {
      type: "Point",
      coordinates: [lng, lat],  // GeoJSON: [longitude, latitude]
    },
    detectedImageUrl: uploadResult.secure_url,
    severity:   isNaN(conf) ? 0.5 : Math.min(1, Math.max(0, conf)),
    region:     region || "unknown",
    detectedAt: timestamp ? new Date(timestamp) : new Date(),
    statusHistory: [
      { status: "detected", note: "Auto-detected by vehicle unit" },
    ],
  });

  // ── Broadcast to all connected dashboards via Socket.io ──────────────────
  // This is the real-time update that makes the map marker appear instantly
  emitNewPothole(pothole);

  console.log(
    `🕳️  New pothole | id=${pothole._id} conf=${pothole.severity} ` +
    `lat=${lat} lng=${lng}`
  );

  res.status(201).json({ success: true, data: pothole });
};

// ──────────────────────────────────────────────────────────────────────────
// GET /api/potholes
// Returns a paginated, filterable list of potholes.
//
// Query params:
//   status   → filter by status string
//   region   → filter by region string
//   severity → "high" | "medium" | "low"
//   page     → page number (default 1)
//   limit    → results per page (default 50, max 200)
//   sort     → "newest" (default) | "severity"
// ──────────────────────────────────────────────────────────────────────────
exports.getPotholes = async (req, res) => {
  const { status, region, severity, page = 1, limit = 50, sort = "newest" } = req.query;

  // ── Build filter object ───────────────────────────────────────────────────
  const filter = {};
  if (status)  filter.status = status;
  if (region)  filter.region = region;
  if (severity) {
    // Map severity label → numeric range
    const ranges = {
      high:   { $gte: 0.75 },
      medium: { $gte: 0.50, $lt: 0.75 },
      low:    { $lt: 0.50 },
    };
    if (ranges[severity]) filter.severity = ranges[severity];
  }

  // ── Pagination ────────────────────────────────────────────────────────────
  const pageNum  = Math.max(1, parseInt(page));
  const limitNum = Math.min(200, Math.max(1, parseInt(limit)));
  const skip     = (pageNum - 1) * limitNum;

  // ── Sort ──────────────────────────────────────────────────────────────────
  const sortMap = {
    newest:   { detectedAt: -1 },
    severity: { severity: -1 },
    oldest:   { detectedAt: 1 },
  };
  const sortObj = sortMap[sort] || sortMap.newest;

  // ── Execute query ─────────────────────────────────────────────────────────
  const [potholes, total] = await Promise.all([
    Pothole.find(filter)
      .populate("assignedWorker", "name email role")
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum)
      .lean({ virtuals: true }),
    Pothole.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: potholes,
    pagination: {
      total,
      page:       pageNum,
      limit:      limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  });
};

// ──────────────────────────────────────────────────────────────────────────
// GET /api/potholes/:id
// Returns a single pothole with full status history.
// ──────────────────────────────────────────────────────────────────────────
exports.getPotholeById = async (req, res) => {
  const pothole = await Pothole.findById(req.params.id)
    .populate("assignedWorker", "name email role")
    .populate("statusHistory.changedBy", "name role")
    .lean({ virtuals: true });

  if (!pothole) {
    return res.status(404).json({ success: false, error: "Pothole not found." });
  }

  res.json({ success: true, data: pothole });
};

// ──────────────────────────────────────────────────────────────────────────
// PATCH /api/potholes/:id/status
// Update a pothole's status. Admin only.
//
// Body: { status: "in_progress", note: "Scheduled for repair" }
// ──────────────────────────────────────────────────────────────────────────
exports.updateStatus = async (req, res) => {
  const { status, note } = req.body;

  const validStatuses = ["detected", "pending", "in_progress", "submitted", "completed", "rejected"];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      error: `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
    });
  }

  const update = {
    $set: {
      status,
      ...(status === "completed" ? { completedAt: new Date() } : {}),
    },
    $push: {
      statusHistory: {
        status,
        changedBy: req.user._id,
        note: note || "",
      },
    },
  };

  const pothole = await Pothole.findByIdAndUpdate(req.params.id, update, { new: true })
    .populate("assignedWorker", "name email");

  if (!pothole) {
    return res.status(404).json({ success: false, error: "Pothole not found." });
  }

  emitPotholeUpdated(pothole);
  res.json({ success: true, data: pothole });
};

// ──────────────────────────────────────────────────────────────────────────
// PATCH /api/potholes/:id/assign
// Assign a worker to a pothole. Admin only.
//
// Body: { workerId: "<user ObjectId>" }
// ──────────────────────────────────────────────────────────────────────────
exports.assignWorker = async (req, res) => {
  const { workerId } = req.body;
  if (!workerId) {
    return res.status(400).json({ success: false, error: "workerId is required." });
  }

  const pothole = await Pothole.findByIdAndUpdate(
    req.params.id,
    {
      $set: { assignedWorker: workerId, status: "pending" },
      $push: {
        statusHistory: {
          status: "pending",
          changedBy: req.user._id,
          note: "Worker assigned",
        },
      },
    },
    { new: true }
  ).populate("assignedWorker", "name email role");

  if (!pothole) {
    return res.status(404).json({ success: false, error: "Pothole not found." });
  }

  emitPotholeUpdated(pothole);
  res.json({ success: true, data: pothole });
};

// ──────────────────────────────────────────────────────────────────────────
// POST /api/potholes/:id/repair
// Worker submits a repair proof photo.
//
// Expects multipart/form-data:
//   image → JPEG file
// ──────────────────────────────────────────────────────────────────────────
exports.submitRepair = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "A repair photo is required." });
  }

  const uploadResult = await uploadStream(req.file.buffer, "potholes/repairs", {
    transformation: [{ fetch_format: "auto", quality: "auto:good" }],
  });

  const pothole = await Pothole.findByIdAndUpdate(
    req.params.id,
    {
      $set: { repairImageUrl: uploadResult.secure_url, status: "submitted" },
      $push: {
        statusHistory: {
          status:    "submitted",
          changedBy: req.user._id,
          note:      "Repair proof submitted by worker",
        },
      },
    },
    { new: true }
  );

  if (!pothole) {
    return res.status(404).json({ success: false, error: "Pothole not found." });
  }

  emitPotholeUpdated(pothole);
  res.json({ success: true, data: pothole });
};
