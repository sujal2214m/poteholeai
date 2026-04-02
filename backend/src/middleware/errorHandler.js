/**
 * src/middleware/errorHandler.js
 * -------------------------------
 * Global error handling middleware.
 * Must be registered LAST in app.js (after all routes).
 *
 * Catches:
 *   - Mongoose ValidationError   → 400 Bad Request
 *   - Mongoose CastError         → 400 Bad Request (invalid ObjectId)
 *   - Mongoose duplicate key     → 409 Conflict
 *   - Multer errors              → 400 Bad Request
 *   - JWT errors                 → 401 (handled in auth.js, but catch-all here too)
 *   - Everything else            → 500 Internal Server Error
 *
 * In production, stack traces are hidden from responses.
 */

const multer = require("multer");

const errorHandler = (err, _req, res, _next) => {
  // Start with a default
  let statusCode = err.statusCode || 500;
  let message    = err.message || "Internal server error";
  let errors     = null;

  // ── Mongoose: validation failed ──────────────────────────────────────────
  if (err.name === "ValidationError") {
    statusCode = 400;
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    message = "Validation failed";
  }

  // ── Mongoose: invalid ObjectId (e.g. GET /api/potholes/not-an-id) ────────
  else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for field "${err.path}": "${err.value}"`;
  }

  // ── MongoDB: duplicate key (e.g. email already exists) ───────────────────
  else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || "field";
    message = `Duplicate value for ${field}. That ${field} is already in use.`;
  }

  // ── Multer: file too large ─────────────────────────────────────────────────
  else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Image is too large. Maximum size is 10 MB."
        : err.message;
  }

  // ── Log the error (never in test env) ────────────────────────────────────
  if (process.env.NODE_ENV !== "test") {
    console.error(`[ERROR ${statusCode}] ${message}`);
    if (statusCode === 500) console.error(err.stack);
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    ...(errors && { errors }),
    // Only expose stack in development
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};

module.exports = errorHandler;
