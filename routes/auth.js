const express = require("express");
const router = express.Router();
const { db } = require("../firebase");

// Create or Login User
router.post("/login", async (req, res) => {
  try {
    const { telegramId, firstName, username } = req.body;

    if (!telegramId) {
      return res.status(400).json({
        success: false,
        message: "telegramId is required"
      });
    }

    const userRef = db.collection("users").doc(String(telegramId));
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      await userRef.set({
        telegramId,
        firstName: firstName || "",
        username: username || "",
        balance: 0,
        referralCount: 0,
        createdAt: new Date()
      });
    }

    return res.json({
      success: true,
      message: "Login successful"
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
});

module.exports = router;
