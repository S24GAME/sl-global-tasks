const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/auth");

const {
  createWithdraw,
  getWithdrawHistory
} = require("../controllers/withdrawController");
router.post("/request", verifyToken, createWithdraw);
router.get("/history", verifyToken, getWithdrawHistory);

module.exports = router;
