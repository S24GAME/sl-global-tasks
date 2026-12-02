const { db } = require("../firebase");

exports.createWithdraw = async (req, res) => {
  try {
    const { amount, method, account } = req.body;
    const telegramId = req.user.telegramId;

    if (!amount || !method || !account) {
      return res.status(400).json({
        success: false,
        message: "All fields are required"
      });
    }

    const userRef = db.collection("users").doc(String(telegramId));
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const user = userDoc.data();

    if ((user.balance || 0) < Number(amount)) {
      return res.status(400).json({
        success: false,
        message: "Insufficient balance"
      });
    }

    const withdrawRef = db.collection("withdraws").doc();

    await withdrawRef.set({
      withdrawId: withdrawRef.id,
      telegramId,
      username: user.username || "",
      amount: Number(amount),
      method,
      account,
      status: "pending",
      requestedAt: new Date(),
      processedAt: null,
      adminNote: ""
    });

    await userRef.update({
      balance: (user.balance || 0) - Number(amount)
    });

    return res.json({
      success: true,
      message: "Withdraw request submitted",
      withdrawId: withdrawRef.id
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
};
exports.getWithdrawHistory = async (req, res) => {
  try {
    const telegramId = req.user.telegramId;

    const snapshot = await db
      .collection("withdraws")
      .where("telegramId", "==", telegramId)
      .orderBy("requestedAt", "desc")
      .get();

    const history = [];

    snapshot.forEach(doc => {
      history.push({
        id: doc.id,
        ...doc.data()
      });
    });

    return res.json({
      success: true,
      history
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Server Error"
    });
  }
};
