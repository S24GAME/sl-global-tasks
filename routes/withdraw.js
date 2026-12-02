const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/auth");
const {
  createWithdraw
} = require("../controllers/withdrawController");

router.post("/request", verifyToken, createWithdraw);

module.exports = router;
