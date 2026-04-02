/**
 * src/routes/stats.js
 */
const router = require("express").Router();
const ctrl   = require("../controllers/statsController");
const { authenticate } = require("../middleware/auth");

router.get("/overview", authenticate, ctrl.getOverview);

module.exports = router;
