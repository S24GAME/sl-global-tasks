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

module.exports = router;// Duplicate check
if ((user.completedTasks || []).includes(taskId)) {
  return res.status(400).json({
    success: false,
    message: "Task already completed"
  });
}

// AI Verification
const aiRaw = await verifyTask(
  task.title || "",
  proofText,
  req.file ? req.file.path : null
);

let aiResult;

try {
  aiResult = JSON.parse(aiRaw);
} catch {
  aiResult = {
    approved: false,
    score: 0,
    reason: "Invalid AI response"
  };
}

if (req.file && fs.existsSync(req.file.path)) {
  fs.unlinkSync(req.file.path);
}

let trustScore = user.trustScore ?? 100;

if (!aiResult.approved) {
  trustScore = Math.max(0, trustScore - 5);

  await userRef.update({
    trustScore,
    updatedAt: new Date().toISOString()
  });

  return res.status(400).json({
    success: false,
    trustScore,
    ai: aiResult
  });
}

trustScore = Math.min(100, trustScore + 1);

await userRef.update({
  balance: (user.balance || 0) + (task.reward || 0),
  trustScore,
  completedTasks: [
    ...(user.completedTasks || []),
    taskId
  ],
  updatedAt: new Date().toISOString()
});

return res.json({
  success: true,
  reward: task.reward,
  trustScore,
  ai: aiResult
});
