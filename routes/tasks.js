const express = require("express");
const router = express.Router();

const { db } = require("../firebase");
const verifyToken = require("../middleware/auth");
const { verifyTask } = require("../services/gemini");

// GET /api/tasks
router.get("/", verifyToken, async (req, res) => {
  try {
    const snapshot = await db
      .collection("tasks")
      .where("status", "==", "active")
      .get();

    const tasks = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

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

// POST /api/tasks/complete
router.post("/complete", verifyToken, async (req, res) => {
  try {
    const { taskId, proofText = "" } = req.body;
    const telegramId = String(req.user.telegramId);

    const userRef = db.collection("users").doc(telegramId);
    const taskRef = db.collection("tasks").doc(taskId);

    const userDoc = await userRef.get();
    const taskDoc = await taskRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    if (!taskDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "Task not found"
      });
    }

    const user = userDoc.data();
    const task = taskDoc.data();

    // AI Verification
    const aiResponse = await verifyTask(
      task.title || "",
      proofText
    );

    console.log("Gemini:", aiResponse);

    // বর্তমানে demo হিসেবে approve ধরা হচ্ছে
    let trustScore = user.trustScore ?? 100;

    await userRef.update({
      balance: (user.balance || 0) + (task.reward || 0),
      trustScore,
      completedTasks: [
        ...(user.completedTasks || []),
        taskId
      ],
      updatedAt: new Date().toISOString()
    });

    res.json({
      success: true,
      reward: task.reward,
      trustScore,
      aiResponse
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
