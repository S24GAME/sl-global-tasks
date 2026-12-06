const config = require('../config');

/**
 * Gemini AI integration for proof verification, fraud detection, etc.
 * Uses Google Generative Language API (REST).
 */

async function callGemini(prompt, options = {}) {
  const apiKey = config.gemini.apiKey;
  if (!apiKey) {
    return {
      success: false,
      text: '',
      error: 'Gemini API key not configured',
      mock: true
    };
  }

  const model = options.model || 'gemini-1.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  try {
    const body = {
      contents: [{
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxTokens || 1024
      }
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, text: '', error: `Gemini API error: ${res.status} ${errText}` };
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { success: true, text, raw: data };
  } catch (err) {
    return { success: false, text: '', error: err.message };
  }
}

async function analyzeImageWithGemini(imageBase64, mimeType, prompt) {
  const apiKey = config.gemini.apiKey;
  if (!apiKey) {
    return {
      success: false,
      text: '',
      error: 'Gemini API key not configured',
      mock: true
    };
  }

  const model = 'gemini-1.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  try {
    const body = {
      contents: [{
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: imageBase64
            }
          }
        ]
      }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024
      }
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, text: '', error: `Gemini API error: ${res.status}` };
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { success: true, text, raw: data };
  } catch (err) {
    return { success: false, text: '', error: err.message };
  }
}

module.exports = {
  callGemini,
  analyzeImageWithGemini
};
