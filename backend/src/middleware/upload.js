/**
 * src/middleware/upload.js
 * ------------------------
 * Multer configuration for handling multipart/form-data file uploads.
 *
 * Why memoryStorage instead of diskStorage?
 *   - On cloud platforms (Render, Railway) the filesystem is often read-only
 *     or ephemeral. Storing files in memory and piping them directly to
 *     Cloudinary is more portable and avoids cleanup code.
 *   - File size limit (10 MB) prevents abuse.
 *
 * Usage in routes:
 *   router.post("/", upload.single("image"), controller);
 *   → req.file.buffer  (Buffer with JPEG bytes)
 *   → req.file.mimetype
 */

const multer = require("multer");

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(), // keep file in memory → stream to Cloudinary

  limits: { fileSize: MAX_SIZE_BYTES },

  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new multer.MulterError(
          "LIMIT_UNEXPECTED_FILE",
          `Only JPEG, PNG and WebP images are accepted. Got: ${file.mimetype}`
        )
      );
    }
  },
});

module.exports = upload;
