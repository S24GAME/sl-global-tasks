// routes/tasks.js
const express = require('express');
const multer = require('multer');
const fs = require('fs');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

// ✅ Firebase এখন firebase.js থেকে আসবে, এখানে আর initialize হবে না
const { db, admin } = require('../firebase');

const router = express.Router();
const upload = multer({ dest: 'uploads/' });

// --- Gemini ---
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

async function verifyTask(taskTitle, proofText, filePath) {
  try {
    const prompt = `
You are a strict task verifier for a money-earning app.
Task Title: "${taskTitle}"
User Proof Text: "${proofText || 'No text proof'}"

Rules:
1. If proof is fake, too short, copy-paste, irrelevant, or does not prove task completion -> approved: false
2. If proof looks real and task is completed -> approved: true
3. Be strict. Don't approve cheating.

Return ONLY valid JSON, no markdown.
Format:
{
  "approved": true/false,
  "score": 0-100,
  "reason": "short reason in simple English"
}
`;
    let parts = [{ text: prompt }];

    if (filePath && fs.existsSync(filePath)) {
      const imageData = fs.readFileSync(filePath);
      parts.push({
        inlineData: {
          data: imageData.toString('base64'),
          mimeType: 'image/jpeg',
        },
      });
    }

    const result = await model.generateContent(parts);
    let text = (await result.response).text();
    text = text.replace(/```json|```/g, '').trim();
    return text;
  } catch (err) {
    console.error('Gemini Error:', err.message);
    return JSON.stringify({ approved: false, score: 0, reason: "AI verification failed, try again" });
  }
}

// ✅ Route আগের মতোই /complete
router.post('/complete', upload.single('proofImage'), async (req, res) => {
  try {
    const { userId, taskId, proofText } = req.body;

    if (!userId || !taskId) {
      return res.status(400).json({ success: false, message: "userId and taskId required" });
    }

    const userRef = db.collection('users').doc(userId);
    const taskRef = db.collection('tasks').doc(taskId);

    const [userSnap, taskSnap] = await Promise.all([
      userRef.get(),
      taskRef.get()
    ]);

    if (!userSnap.exists) return res.status(404).json({ success: false, message: "User not found" });
    if (!taskSnap.exists) return res.status(404).json({ success: false, message: "Task not found" });

    const user = userSnap.data();
    const task = taskSnap.data();

    // Duplicate check
    if ((user.completedTasks || []).includes(taskId)) {
      return res.status(400).json({ success: false, message: "Task already completed" });
    }

    // AI Verification
    const aiRaw = await verifyTask(task.title || "", proofText, req.file ? req.file.path : null);

    let aiResult;
    try {
      aiResult = JSON.parse(aiRaw);
    } catch {
      aiResult = { approved: false, score: 0, reason: "Invalid AI response" };
    }

    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    let trustScore = user.trustScore ?? 100;

    if (!aiResult.approved) {
      trustScore = Math.max(0, trustScore - 5);
      await userRef.update({ trustScore, updatedAt: new Date().toISOString() });
      return res.status(400).json({ success: false, trustScore, ai: aiResult });
    }

    trustScore = Math.min(100, trustScore + 1);

    await userRef.update({
      balance: (user.balance || 0) + (task.reward || 0),
      trustScore,
      completedTasks: [...(user.completedTasks || []), taskId],
      updatedAt: new Date().toISOString()
    });

    await taskRef.update({
      completedCount: admin.firestore.FieldValue.increment(1)
    });

    return res.json({ success: true, reward: task.reward, trustScore, ai: aiResult });

  } catch (err) {
    console.error(err);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
