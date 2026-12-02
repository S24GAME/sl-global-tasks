const { db } = require("../firebase");

module.exports = async (req, res, next) => {
  try {
    const telegramId = req.user.telegramId;

    const doc = await db
      .collection("users")
      .doc(String(telegramId))
      .get();

    if (!doc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const user = doc.data();

    if (user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required"
      });
    }

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
};
