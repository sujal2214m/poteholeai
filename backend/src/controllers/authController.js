/**
 * src/controllers/authController.js
 * -----------------------------------
 * Handles user registration and login.
 *
 * Flow:
 *   POST /api/auth/register  → create user, return JWT
 *   POST /api/auth/login     → verify credentials, return JWT
 *   GET  /api/auth/me        → return current user from JWT
 */

const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ── Helper: sign a JWT ─────────────────────────────────────────────────────
const signToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

// ── Helper: send token + user data ────────────────────────────────────────
const sendTokenResponse = (user, statusCode, res) => {
  const token = signToken(user);
  res.status(statusCode).json({
    success: true,
    token,
    user: user.toPublic(),
  });
};

// ──────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// Body: { name, email, password, role, assignedRegion }
//
// Note: In production you'd restrict this to admins only.
//       For the MVP/demo it's open so you can create accounts easily.
// ──────────────────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
  const { name, email, password, role, assignedRegion } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({
      success: false,
      error: "name, email, and password are required.",
    });
  }
  if (password.length < 6) {
    return res.status(400).json({
      success: false,
      error: "Password must be at least 6 characters.",
    });
  }

  // passwordHash field is what the pre-save hook will bcrypt
  const user = await User.create({
    name,
    email,
    passwordHash: password,
    role:          role || "worker",
    assignedRegion: assignedRegion || "",
  });

  sendTokenResponse(user, 201, res);
};

// ──────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// Body: { email, password }
// ──────────────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, error: "email and password are required." });
  }

  // Explicitly select passwordHash (it's excluded by default)
  const user = await User.findOne({ email }).select("+passwordHash");

  // Use a vague error message to prevent user enumeration attacks
  const invalid = () =>
    res.status(401).json({ success: false, error: "Invalid email or password." });

  if (!user || !user.isActive) return invalid();

  const passwordMatches = await user.comparePassword(password);
  if (!passwordMatches) return invalid();

  sendTokenResponse(user, 200, res);
};

// ──────────────────────────────────────────────────────────────────────────
// GET /api/auth/me      (requires authenticate middleware)
// Returns the currently logged-in user's data.
// ──────────────────────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toPublic() });
};
