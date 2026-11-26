const { db } = require("../firebase");
const { verifyTelegramWebAppData } = require("../utils/telegramAuth");

exports.login = async (req, res) => {
  try {
    const { telegramId, firstName, username, initData } = req.body;

    // Verify Telegram Mini App Login
    if (!verifyTelegramWebAppData(initData, process.env.BOT_TOKEN)) {
      return res.status(401).json({
        success: false,
        message: "Invalid Telegram authentication"
      });
    }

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
        trustScore: 100,
        referralCount: 0,
        completedTasks: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    } else {
      await userRef.update({
        firstName: firstName || "",
        username: username || "",
        updatedAt: new Date().toISOString()
      });
    }

    return res.json({
      success: true,
      message: "Login successful",
      telegramId
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};
