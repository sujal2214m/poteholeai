/**
 * server.js
 * ---------
 * Entry point. Creates the HTTP server, attaches Socket.io,
 * then starts listening on the configured port.
 *
 * Why separate server.js from app.js?
 *   - app.js exports a pure Express app (easy to test with supertest)
 *   - server.js owns the Node http.Server + Socket.io lifecycle
 */

require("dotenv").config();
const http = require("http");
const app = require("./src/app");
const { initSocket } = require("./src/socket/socketHandler");

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSocket(server);

server.listen(PORT, () => {
  console.log(`\n🚀  Server running on http://localhost:${PORT}`);
  console.log(`📡  Socket.io ready`);
  console.log(`🌿  Environment: ${process.env.NODE_ENV || "development"}\n`);
});

// Graceful shutdown on Ctrl+C / Render signal
process.on("SIGTERM", () => {
  console.log("SIGTERM received — shutting down gracefully");
  server.close(() => process.exit(0));
});
