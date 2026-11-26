const express = require("express");
const router = express.Router();
const { db } = require("../firebase");
const verifyToken = require("../middleware/auth");

router.get("/", verifyToken, async (req, res) => {
  try {
    const snapshot = await db.collection("tasks")
      .where("status", "==", "active")
      .get();

    const tasks = [];

    snapshot.forEach(doc => {
      tasks.push({
        id: doc.id,
        ...doc.data()
      });
    });

    res.json({
      success: true,
      tasks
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
