const crypto = require('crypto');
const config = require('../config');

const MAX_AUTH_AGE_SECONDS = Number.parseInt(process.env.TELEGRAM_AUTH_MAX_AGE_SECONDS || '86400', 10);
const FUTURE_CLOCK_SKEW_SECONDS = 30;

function failure(error) {
  return { valid: false, error };
}

function getBotToken() {
  return config.telegram.botToken;
}

function isFreshAuthDate(value) {
  if (!/^\d+$/.test(String(value || ''))) return false;
  const authDate = Number(value);
  if (!Number.isSafeInteger(authDate)) return false;
  const now = Math.floor(Date.now() / 1000);
  return authDate <= now + FUTURE_CLOCK_SKEW_SECONDS && now - authDate <= MAX_AUTH_AGE_SECONDS;
}

function safeHashEqual(expectedHex, receivedHex) {
  if (typeof receivedHex !== 'string' || !/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const received = Buffer.from(receivedHex, 'hex');
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

/** Verify Telegram Login Widget data according to its official HMAC scheme. */
function verifyTelegramAuth(authData) {
  if (!authData || typeof authData !== 'object' || Array.isArray(authData)) {
    return failure('Missing or invalid authData');
  }

  const { hash, ...data } = authData;
  if (!hash) return failure('Missing Telegram hash');
  if (!data.id) return failure('Missing Telegram user ID');
  if (!isFreshAuthDate(data.auth_date)) return failure('Telegram auth data is expired or has an invalid auth_date');

  const botToken = getBotToken();
  if (!botToken) return failure('Telegram bot token is not configured');

  const fields = Object.keys(data).sort();
  if (fields.some(key => data[key] == null || typeof data[key] === 'object')) {
    return failure('Invalid Telegram auth fields');
  }
  const dataCheckString = fields.map(key => `${key}=${data[key]}`).join('\n');
  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  if (!safeHashEqual(expectedHash, hash)) return failure('Invalid Telegram signature');

  const user = normalizeTelegramUser(data);
  if (!user) return failure('Invalid Telegram user data');
  return { valid: true, user };
}

/** Verify Telegram Mini App initData. Never trust initDataUnsafe for authentication. */
function verifyTelegramWebApp(initData) {
  if (typeof initData !== 'string' || !initData.trim()) return failure('Missing Telegram initData');

  const botToken = getBotToken();
  if (!botToken) return failure('Telegram bot token is not configured');

  let params;
  try {
    params = new URLSearchParams(initData);
  } catch (error) {
    return failure('Malformed Telegram initData');
  }

  const allEntries = [...params.entries()];
  const hashes = params.getAll('hash');
  if (hashes.length !== 1 || !hashes[0]) return failure('Missing or duplicate Telegram hash');
  if (new Set(allEntries.map(([key]) => key)).size !== allEntries.length) {
    return failure('Duplicate Telegram initData fields');
  }

  const receivedHash = hashes[0];
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  if (!safeHashEqual(expectedHash, receivedHash)) return failure('Invalid Telegram initData signature');

  const authDate = params.get('auth_date');
  if (!isFreshAuthDate(authDate)) return failure('Telegram initData is expired or has an invalid auth_date');

  const userValue = params.get('user');
  if (!userValue) return failure('Telegram initData does not contain a user');

  let rawUser;
  try {
    rawUser = JSON.parse(userValue);
  } catch (error) {
    return failure('Telegram initData contains invalid user data');
  }
  const user = normalizeTelegramUser(rawUser);
  if (!user) return failure('Telegram initData contains invalid user data');
  return { valid: true, user };
}

function normalizeTelegramUser(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const id = String(data.id ?? '');
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) return null;

  return {
    telegramId: id,
    firstName: typeof data.first_name === 'string' ? data.first_name : '',
    lastName: typeof data.last_name === 'string' ? data.last_name : '',
    username: typeof data.username === 'string' ? data.username : '',
    photoUrl: typeof (data.photo_url || data.photoUrl) === 'string' ? (data.photo_url || data.photoUrl) : '',
    languageCode: typeof (data.language_code || data.languageCode) === 'string' ? (data.language_code || data.languageCode) : 'en',
    isPremium: Boolean(data.is_premium ?? data.isPremium),
    allowsWriteToPm: Boolean(data.allows_write_to_pm ?? data.allowsWriteToPm)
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
