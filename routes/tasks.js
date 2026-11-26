router.post("/complete", verifyToken, async (req, res) => {
  try {
    const { taskId } = req.body;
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

    await userRef.update({
      balance: (user.balance || 0) + (task.reward || 0),
      score: (user.score || 0) + 10
    });

    res.json({
      success: true,
      reward: task.reward,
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
