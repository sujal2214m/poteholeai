/**
 * src/controllers/statsController.js
 * ------------------------------------
 * Returns KPI counts shown on the admin dashboard.
 *
 * Uses Promise.all() to run all count queries in parallel —
 * much faster than running them sequentially.
 *
 * GET /api/stats/overview
 * Response:
 * {
 *   total, detected, pending, in_progress,
 *   submitted, completed, rejected,
 *   avgSeverity,
 *   todayCount,
 *   completionRate  (completed / total * 100)
 * }
 */

const Pothole = require("../models/Pothole");

exports.getOverview = async (req, res) => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    total,
    detected,
    pending,
    inProgress,
    submitted,
    completed,
    rejected,
    todayCount,
    severityAgg,
  ] = await Promise.all([
    Pothole.countDocuments(),
    Pothole.countDocuments({ status: "detected" }),
    Pothole.countDocuments({ status: "pending" }),
    Pothole.countDocuments({ status: "in_progress" }),
    Pothole.countDocuments({ status: "submitted" }),
    Pothole.countDocuments({ status: "completed" }),
    Pothole.countDocuments({ status: "rejected" }),
    Pothole.countDocuments({ detectedAt: { $gte: todayStart } }),
    Pothole.aggregate([
      { $group: { _id: null, avg: { $avg: "$severity" }, max: { $max: "$severity" } } },
    ]),
  ]);

  const avgSeverity    = severityAgg[0]?.avg   ?? 0;
  const completionRate = total > 0 ? ((completed / total) * 100).toFixed(1) : "0.0";

  res.json({
    success: true,
    data: {
      total,
      detected,
      pending,
      in_progress:    inProgress,
      submitted,
      completed,
      rejected,
      todayCount,
      avgSeverity:    parseFloat(avgSeverity.toFixed(3)),
      completionRate: parseFloat(completionRate),
    },
  });
};
