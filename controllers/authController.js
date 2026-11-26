const { db } = require("../firebase");

exports.login = async (req, res) => {
  try {
    const { telegramId, firstName, username } = req.body;

    if (!telegramId) {
      return res.status(400).json({
        success: false,
        message: "telegramId is required"
      });
    }

    const userRef = db.collection("users").doc(String(telegramId));
    const doc = await userRef.get();

    if (!doc.exists) {
      await userRef.set({
        telegramId,
        firstName: firstName || "",
        username: username || "",
        balance: 0,
        referralCount: 0,
        createdAt: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      message: "Login successful",
      telegramId
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Internal Server Error"
    });
  }
};
