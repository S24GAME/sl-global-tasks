const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");

// Health Check
router.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Auth API Working"
  });
});

// Login
router.post("/login", authController.login);

module.exports = router;
