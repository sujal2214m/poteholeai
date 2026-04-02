/**
 * src/config/db.js
 * ----------------
 * Connects to MongoDB Atlas using Mongoose.
 *
 * Why a separate file?
 *   - Central place to configure connection options
 *   - Easy to mock in unit tests
 *   - Single retry warning if URI is missing
 */

const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const seed = require("../scripts/seed");

let memoryServer;

const connectDB = async () => {
  try {
    let uri = process.env.MONGODB_URI;

    // Use zero-config fallback if URI is placeholder or empty
    if (!uri || uri.includes("<username>")) {
      console.log("⚠️ No MongoDB Atlas URI provided. Starting ZERO-CONFIG in-memory database...");
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
      process.env.MONGODB_URI = uri; // Set it globally

      await mongoose.connect(uri);
      console.log(`✅ Connected to local In-Memory MongoDB`);
      
      console.log("🌱 Auto-seeding database because we are running in zero-config mode...");
      await seed();
    } else {
      await mongoose.connect(uri);
      console.log(`✅ Connected to MongoDB Atlas: ${mongoose.connection.host}`);
    }
  } catch (err) {
    console.error(`❌ MongoDB connection error: ${err.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
