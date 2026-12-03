const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/auth");
const adminMiddleware = require("../middleware/admin");

const {
  getDashboard
} = require("../controllers/adminController");

router.get(
  "/dashboard",
  verifyToken,
  adminMiddleware,
  getDashboard
);

module.exports = router;
