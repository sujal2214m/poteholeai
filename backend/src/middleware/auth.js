/**
 * src/middleware/auth.js
 * ----------------------
 * JWT authentication middleware.
 *
 * How JWT works (simple explanation):
 *   1. User logs in → server creates a signed token containing { id, role }
 * -----------------------
 * Replaced JWT auth with zero-config role detection.
 * Reads 'x-demo-role' header from request.
 */
const User = require("../models/User");

const authenticate = async (req, res, next) => {
  try {
    const role = req.headers["x-demo-role"] || "admin";
    
    // Grab any user with this role so controllers have a valid ObjectId
    const user = await User.findOne({ role });
    
    if (user) {
      req.user = user;
    } else {
      // Fallback if db isn't seeded yet
      req.user = { _id: "000000000000000000000000", role, name: `Demo ${role}` };
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden. You do not have permission to perform this action.",
      });
    }
    next();
  };
};

module.exports = { authenticate, requireRole };
