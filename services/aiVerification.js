const { callGemini, analyzeImageWithGemini } = require('./gemini');

/**
 * AI Proof Verification, Duplicate Detection, Fraud & Spam Detection
 */

async function verifyProof({ taskTitle, taskDescription, proofText, proofType, imageBase64, mimeType }) {
  const prompt = `You are a task proof verification AI for a microtask platform.
Task: ${taskTitle}
Description: ${taskDescription}
Proof type: ${proofType}
User proof text: ${proofText || 'N/A'}

Analyze the proof carefully. Respond ONLY with valid JSON in this exact format:
{
  "score": <number 0-100>,
  "approved": <boolean>,
  "confidence": <number 0-1>,
  "notes": "<short explanation>",
  "flags": ["<any issues like spam, incomplete, irrelevant>"],
  "duplicateRisk": <number 0-1>,
  "fraudRisk": <number 0-1>
}`;

  let result;
  if (imageBase64 && mimeType) {
    result = await analyzeImageWithGemini(imageBase64, mimeType, prompt);
  } else {
    result = await callGemini(prompt);
  }

  if (!result.success || result.mock) {
    // Fallback heuristic when AI unavailable
    return {
      score: 60,
      approved: true,
      confidence: 0.5,
      notes: result.mock ? 'AI unavailable - pending manual review' : (result.error || 'AI analysis failed'),
      flags: result.mock ? ['ai_unavailable'] : ['ai_error'],
      duplicateRisk: 0.2,
      fraudRisk: 0.1,
      raw: result.text
    };
  }

  try {
    // Extract JSON from response
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        score: Math.max(0, Math.min(100, Number(parsed.score) || 50)),
        approved: !!parsed.approved,
        confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0.5)),
        notes: String(parsed.notes || ''),
        flags: Array.isArray(parsed.flags) ? parsed.flags : [],
        duplicateRisk: Math.max(0, Math.min(1, Number(parsed.duplicateRisk) || 0)),
        fraudRisk: Math.max(0, Math.min(1, Number(parsed.fraudRisk) || 0)),
        raw: result.text
      };
    }
  } catch (e) {
    // parse failed
  }

  return {
    score: 50,
    approved: false,
    confidence: 0.3,
    notes: 'Could not parse AI response - needs manual review',
    flags: ['parse_error'],
    duplicateRisk: 0.3,
    fraudRisk: 0.2,
    raw: result.text
  };
}

async function detectSpam(text) {
  const prompt = `Analyze this text for spam, promotional content, or abusive language.
Text: "${text}"

Respond ONLY with JSON:
{
  "isSpam": <boolean>,
  "score": <0-1>,
  "reason": "<short reason>"
}`;

  const result = await callGemini(prompt);
  if (!result.success || result.mock) {
    return { isSpam: false, score: 0, reason: 'AI unavailable' };
  }

  try {
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        isSpam: !!parsed.isSpam,
        score: Number(parsed.score) || 0,
        reason: String(parsed.reason || '')
      };
    }
  } catch (e) {}

  return { isSpam: false, score: 0, reason: 'Parse error' };
}

async function detectFraud(userContext) {
  const prompt = `Assess fraud risk for a platform user based on:
- Completed tasks: ${userContext.completedTasks || 0}
- Rejected proofs: ${userContext.rejectedProofs || 0}
- Trust score: ${userContext.trustScore || 50}
- Account age days: ${userContext.accountAgeDays || 0}
- Withdrawals: ${userContext.withdrawalsApproved || 0}
- Fraud flags: ${userContext.fraudFlags || 0}

Respond ONLY with JSON:
{
  "risk": <0-1>,
  "level": "low|medium|high",
  "reasons": ["..."]
}`;

  const result = await callGemini(prompt);
  if (!result.success || result.mock) {
    return { risk: 0.2, level: 'low', reasons: ['AI unavailable'] };
  }

  try {
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        risk: Number(parsed.risk) || 0.2,
        level: parsed.level || 'low',
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons : []
      };
    }
  } catch (e) {}

  return { risk: 0.3, level: 'medium', reasons: ['Parse error'] };
}

module.exports = {
  verifyProof,
  detectSpam,
  detectFraud
};
