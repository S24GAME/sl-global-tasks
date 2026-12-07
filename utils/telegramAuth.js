const crypto = require('crypto');
const config = require('../config');

/**
 * Verify Telegram Login Widget / WebApp data
 * https://core.telegram.org/widgets/login#checking-authorization
 */
function verifyTelegramAuth(authData) {
  if (!authData || typeof authData !== 'object') {
    return { valid: false, error: 'Invalid auth data' };
  }

  const { hash, ...data } = authData;

  // Development bypass
  if (process.env.NODE_ENV !== 'production' && (hash === 'dev' || !process.env.TELEGRAM_BOT_TOKEN) && data.id) {
    return { valid: true, user: normalizeTelegramUser(data), warning: 'Dev mode Telegram verification' };
  }
  if (!hash) {
    return { valid: false, error: 'Missing hash' };
  }

  const botToken = config.telegram.botToken;
  if (!botToken) {
    // In development without token, accept if id is present
    if (process.env.NODE_ENV !== 'production' && data.id) {
      return { valid: true, user: normalizeTelegramUser(data), warning: 'Telegram verification skipped (no bot token)' };
    }
    return { valid: false, error: 'Bot token not configured' };
  }

  // Check auth_date is not too old (24 hours)
  const authDate = parseInt(data.auth_date, 10);
  if (authDate) {
    const now = Math.floor(Date.now() / 1000);
    if (now - authDate > 86400) {
      return { valid: false, error: 'Auth data expired' };
    }
  }

  // Build data-check-string
  const checkArr = Object.keys(data)
    .sort()
    .map(key => `${key}=${data[key]}`);
  const dataCheckString = checkArr.join('\n');

  // secret_key = SHA256(bot_token)
  const secretKey = crypto.createHash('sha256').update(botToken).digest();

  // HMAC-SHA256
  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (calculatedHash !== hash) {
    return { valid: false, error: 'Invalid hash' };
  }

  return { valid: true, user: normalizeTelegramUser(data) };
}

/**
 * Verify Telegram WebApp initData
 */
function verifyTelegramWebApp(initData) {
  if (!initData || typeof initData !== 'string') {
    return { valid: false, error: 'Invalid initData' };
  }

  const botToken = config.telegram.botToken;
  if (!botToken) {
    if (process.env.NODE_ENV !== 'production') {
      try {
        const params = new URLSearchParams(initData);
        const userStr = params.get('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          return { valid: true, user: normalizeTelegramUser(user), warning: 'WebApp verification skipped' };
        }
      } catch (e) {}
    }
    return { valid: false, error: 'Bot token not configured' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) {
    return { valid: false, error: 'Missing hash' };
  }

  params.delete('hash');
  const dataCheckArr = [];
  for (const [key, value] of params.entries()) {
    dataCheckArr.push(`${key}=${value}`);
  }
  dataCheckArr.sort();
  const dataCheckString = dataCheckArr.join('\n');

  // WebApp uses HMAC with secret_key = HMAC_SHA256(bot_token, "WebAppData")
  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (calculatedHash !== hash) {
    return { valid: false, error: 'Invalid WebApp hash' };
  }

  // Check auth_date
  const authDate = parseInt(params.get('auth_date'), 10);
  if (authDate) {
    const now = Math.floor(Date.now() / 1000);
    if (now - authDate > 86400) {
      return { valid: false, error: 'WebApp data expired' };
    }
  }

  let user = null;
  try {
    const userStr = params.get('user');
    if (userStr) user = normalizeTelegramUser(JSON.parse(userStr));
  } catch (e) {
    return { valid: false, error: 'Invalid user data' };
  }

  return { valid: true, user };
}

function normalizeTelegramUser(data) {
  return {
    telegramId: String(data.id),
    firstName: data.first_name || '',
    lastName: data.last_name || '',
    username: data.username || '',
    photoUrl: data.photo_url || '',
    languageCode: data.language_code || 'en',
    isPremium: !!data.is_premium,
    allowsWriteToPm: !!data.allows_write_to_pm
  };
}

function isAdminTelegramId(telegramId) {
  return config.adminTelegramIds.includes(String(telegramId));
}

module.exports = {
  verifyTelegramAuth,
  verifyTelegramWebApp,
  normalizeTelegramUser,
  isAdminTelegramId
};
