const { GoogleGenAI } = require("@google/genai");
const fs = require("fs");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

async function verifyTask(taskTitle, proofText = "", imagePath = null) {
  try {
    const prompt = `
You are an AI task verifier.

Task:
${taskTitle}

User Proof:
${proofText}

If an image is provided, verify whether it matches the task.
Reply ONLY in JSON:

{
  "approved": true,
  "score": 95,
  "reason": "Short explanation"
}
`;

    const parts = [{ text: prompt }];

    if (imagePath && fs.existsSync(imagePath)) {
      const imageBuffer = fs.readFileSync(imagePath);

      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: imageBuffer.toString("base64")
        }
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts
        }
      ]
    });

    return response.text;
  } catch (err) {
    console.error("Gemini Error:", err);
    return JSON.stringify({
      approved: false,
      score: 0,
      reason: "Gemini verification failed"
    });
  }
}

module.exports = {
  verifyTask
};
