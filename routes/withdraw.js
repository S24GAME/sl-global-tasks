const {
  createWithdraw,
  getWithdrawHistory,
  approveWithdraw,
  rejectWithdraw,
  getPendingWithdraws
} = require("../controllers/withdrawController");
const adminMiddleware = require("../middleware/admin"); express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/auth");

const {
  createWithdraw,
  getWithdrawHistory
} = require("../controllers/withdrawController");
router.post("/request", verifyToken, createWithdraw);
router.get("/history", verifyToken, getWithdrawHistory);

module.exports = router;router.put("/approve/:withdrawId", verifyToken, approveWithdraw);
router.put("/reject/:withdrawId", verifyToken, rejectWithdraw);
router.put(
  "/approve/:withdrawId",
  verifyToken,
  adminMiddleware,
  approveWithdraw
);

router.put(
  "/reject/:withdrawId",
  verifyToken,
  adminMiddleware,
  rejectWithdraw
);
router.get(
  "/pending",
  verifyToken,
  adminMiddleware,
  getPendingWithdraws
);
