const express = require("express");
const router = express.Router();
const { db } = require("../firebase");
const verifyToken = require("../middleware/auth");

router.get("/profile", verifyToken, async (req, res) => {
  try {
    const telegramId = req.user.telegramId;

    const doc = await db.collection("users").doc(String(telegramId)).get();

    if (!doc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    res.json({
      success: true,
      user: doc.data()
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
});

module.exports = router;
