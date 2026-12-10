const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.NODE_ENV = 'production';
process.env.TELEGRAM_BOT_TOKEN = 'test-telegram-bot-token';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough';

const { verifyTelegramWebApp, verifyTelegramAuth } = require('../utils/telegramAuth');
const { generateToken } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const botToken = process.env.TELEGRAM_BOT_TOKEN;

function signedInitData(overrides = {}) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'test-query',
    user: JSON.stringify({ id: 123456789, first_name: 'Test', username: 'test_user' }),
    ...overrides
  });
  const entries = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex'));
  return params.toString();
}

test('valid WebApp initData verifies and yields normalized user', () => {
  const result = verifyTelegramWebApp(signedInitData());
  assert.equal(result.valid, true);
  assert.equal(result.user.telegramId, '123456789');
  assert.equal(result.user.username, 'test_user');
});

test('missing initData is rejected', () => {
  assert.equal(verifyTelegramWebApp('').valid, false);
});

test('tampered initData signature is rejected', () => {
  const params = new URLSearchParams(signedInitData());
  params.set('user', JSON.stringify({ id: 987654321, first_name: 'Tampered' }));
  assert.equal(verifyTelegramWebApp(params.toString()).valid, false);
});

test('expired WebApp initData is rejected even when signed', () => {
  const result = verifyTelegramWebApp(signedInitData({ auth_date: '1' }));
  assert.equal(result.valid, false);
  assert.match(result.error, /expired/);
});

test('Telegram Login Widget signature verifies', () => {
  const data = { id: '123456789', first_name: 'Test', auth_date: String(Math.floor(Date.now() / 1000)) };
  const checkString = Object.keys(data).sort().map(key => `${key}=${data[key]}`).join('\n');
  const secret = crypto.createHash('sha256').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  const result = verifyTelegramAuth({ ...data, hash });
  assert.equal(result.valid, true);
  assert.equal(result.user.telegramId, '123456789');
});

test('JWT is generated and verified, and expired JWT is rejected', () => {
  const token = generateToken({ id: 'firebase-user-id', telegramId: '123456789', role: 'user' });
  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  assert.equal(payload.id, 'firebase-user-id');
  assert.throws(() => jwt.verify(jwt.sign({ id: 'firebase-user-id' }, process.env.JWT_SECRET, { expiresIn: -1 }), process.env.JWT_SECRET));
});
