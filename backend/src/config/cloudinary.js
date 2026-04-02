/**
 * src/config/cloudinary.js
 * ------------------------
 * Configures and exports the Cloudinary v2 SDK.
 *
 * Cloudinary is used to:
 *   - Store detected pothole images (uploaded by the vehicle unit)
 *   - Store repair proof images (uploaded by the worker mobile app)
 *
 * Images are uploaded as streams so we never write temp files to disk.
 * This matters on hosted platforms (Render, Railway) that have read-only filesystems.
 */

const cloudinary = require("cloudinary").v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true, // always use https URLs
});

/**
 * uploadStream
 * ------------
 * Uploads a buffer to Cloudinary using a readable stream.
 * This avoids writing any temp files to disk.
 *
 * @param {Buffer} buffer        - Image data (from multer memoryStorage)
 * @param {string} folder        - Cloudinary folder, e.g. "potholes/detected"
 * @param {object} [options]     - Extra Cloudinary upload options
 * @returns {Promise<object>}    - Cloudinary upload result (secure_url, public_id, …)
 */
const uploadStream = (buffer, folder, options = {}) => {
  const streamifier = require("streamifier");

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image", ...options },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    streamifier.createReadStream(buffer).pipe(stream);
  });
};

module.exports = { cloudinary, uploadStream };
