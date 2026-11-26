router.post("/complete", verifyToken, async (req, res) => {
  try {
    const { taskId, verification = "approved" } = req.body;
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

    // Current Trust Score
    let trustScore = user.trustScore ?? 100;

    // AI Verification Result
    switch (verification) {
      case "approved":
        trustScore = Math.min(100, trustScore);
        break;

      case "minor_error":
        trustScore = Math.max(0, trustScore - 2);
        break;

      case "invalid_task":
        trustScore = Math.max(0, trustScore - 10);
        break;

      case "fake_proof":
        trustScore = Math.max(0, trustScore - 20);
        break;
    }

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
      message: "Task completed successfully"
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
});
