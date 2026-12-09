let TelegramBot;
try { TelegramBot = require('node-telegram-bot-api'); } catch (e) { console.warn('telegram lib missing'); TelegramBot = null; }
const config = require('../config');
const User = require('../models/User');
const Task = require('../models/Task');
const Withdraw = require('../models/Withdraw');
const kb = require('./keyboards');
let bot = null;
function getWebAppUrl() { return process.env.WEBAPP_URL || config.baseUrl || ''; }

function startBot() {
  if (!TelegramBot) return null;
  const token = config.telegram.botToken;
  if (!token) { console.warn('⚠️ TELEGRAM_BOT_TOKEN not set — bot disabled'); return null; }
  bot = new TelegramBot(token, { polling: !process.env.TELEGRAM_WEBHOOK_URL, filepath: false });
  bot.onText(/\/start(?:\s+(.+))?/, async (msg, match) => {
    try {
      const user = await ensureUser(msg);
      const ref = match && match[1];
      if (ref && ref.startsWith('REF') && !user.referredBy) {
        try {
          const all = await User.getAll(500);
          const referrer = all.find(u => u.referralCode === ref && u.id !== user.id);
          if (referrer) { await User.update(user.id, { referredBy: referrer.id }); await User.update(referrer.id, { referrals: (referrer.referrals || 0) + 1 }); }
        } catch (e) {}
      }
      const name = user.firstName || user.username || 'there';
      await bot.sendMessage(msg.chat.id, `👋 Welcome to *SL Global Tasks*, ${name}!\n\n💰 Balance: *$${(user.wallet?.balance || 0).toFixed(2)}*\n⭐ Trust: *${user.trustScore || 50}*`, { parse_mode: 'Markdown', reply_markup: kb.mainMenu(getWebAppUrl()) });
    } catch (e) { await bot.sendMessage(msg.chat.id, 'Error. Try again.'); }
  });
  bot.onText(/\/help/, async (msg) => { await bot.sendMessage(msg.chat.id, '/start /menu /tasks /wallet /profile /leaderboard /withdraw /referral /support'); });
  bot.onText(/\/menu/, async (msg) => { await ensureUser(msg); await bot.sendMessage(msg.chat.id, 'Menu', { reply_markup: kb.mainMenu(getWebAppUrl()) }); });
  bot.onText(/\/wallet/, async (msg) => { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `💰 Balance: *$${(u.wallet?.balance || 0).toFixed(2)}*`, { parse_mode: 'Markdown', reply_markup: kb.walletInline() }); });
  bot.onText(/\/tasks/, async (msg) => { await ensureUser(msg); const tasks = await Task.getActive(15); await bot.sendMessage(msg.chat.id, tasks.length ? '📋 Tasks' : 'No tasks', tasks.length ? { reply_markup: kb.tasksInline(tasks) } : {}); });
  bot.onText(/\/profile/, async (msg) => { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `👤 ${u.firstName || ''} @${u.username || '—'}\nTrust: ${u.trustScore || 50}`); });
  bot.onText(/\/leaderboard/, async (msg) => {
    await ensureUser(msg);
    const users = await User.getAll(50);
    const top = [...users].sort((a, b) => (b.wallet?.totalEarned || 0) - (a.wallet?.totalEarned || 0)).slice(0, 10);
    await bot.sendMessage(msg.chat.id, '🏆\n' + top.map((u, i) => `${i + 1}. ${u.username || u.firstName || 'User'} $${(u.wallet?.totalEarned || 0).toFixed(2)}`).join('\n'));
  });
  bot.onText(/\/withdraw/, async (msg) => { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `Withdraw available: $${(u.wallet?.balance || 0).toFixed(2)}\nOpen Mini App to request.`); });
  bot.onText(/\/referral/, async (msg) => { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `Code: ${u.referralCode || '—'}`); });
  bot.onText(/\/support/, async (msg) => { await bot.sendMessage(msg.chat.id, 'Send your issue here or open Mini App support.'); });
  bot.onText(/\/settings/, async (msg) => { await bot.sendMessage(msg.chat.id, 'Open Mini App for settings.'); });
  bot.on('message', async (msg) => {
    if (!msg.text || msg.text.startsWith('/')) return;
    const t = msg.text.trim();
    try {
      if (t.includes('Tasks')) { await ensureUser(msg); const tasks = await Task.getActive(15); await bot.sendMessage(msg.chat.id, '📋', { reply_markup: kb.tasksInline(tasks) }); }
      else if (t.includes('Wallet')) { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `💰 $${(u.wallet?.balance || 0).toFixed(2)}`, { reply_markup: kb.walletInline() }); }
      else if (t.includes('Profile')) { const u = await ensureUser(msg); await bot.sendMessage(msg.chat.id, `👤 @${u.username || '—'} Trust ${u.trustScore || 50}`); }
    } catch (e) {}
  });
  bot.on('callback_query', async (q) => {
    const chatId = q.message?.chat?.id; if (!chatId) return;
    try {
      await bot.answerCallbackQuery(q.id);
      const data = q.data || '';
      if (data === 'menu_home') await bot.sendMessage(chatId, 'Menu', { reply_markup: kb.mainMenu(getWebAppUrl()) });
      else if (data === 'tasks_refresh') { const tasks = await Task.getActive(15); await bot.sendMessage(chatId, '📋', { reply_markup: kb.tasksInline(tasks) }); }
      else if (data.startsWith('task_view:')) {
        const task = await Task.findById(data.split(':')[1]);
        if (task) await bot.sendMessage(chatId, `*${task.title}*\n$${task.reward}`, { parse_mode: 'Markdown', reply_markup: kb.taskActions(task.id) });
      } else if (data.startsWith('task_accept:')) {
        const user = await ensureUser(q);
        try { await Task.assignToUser(data.split(':')[1], user.id); await bot.sendMessage(chatId, '✅ Accepted'); } catch (e) { await bot.sendMessage(chatId, e.message); }
      } else if (data.startsWith('task_proof:')) {
        const url = getWebAppUrl();
        await bot.sendMessage(chatId, 'Submit proof in Mini App', url ? { reply_markup: { inline_keyboard: [[{ text: 'Open Mini App', web_app: { url } }]] } } : {});
      } else if (data.startsWith('wallet_')) {
        const user = await ensureUser(q);
        await bot.sendMessage(chatId, `💰 $${(user.wallet?.balance || 0).toFixed(2)}`, { reply_markup: kb.walletInline() });
      }
    } catch (e) {}
  });
  bot.on('polling_error', (err) => console.error('[Bot]', err.message));
  console.log('✅ Telegram bot started');
  return bot;
}

async function ensureUser(msg) {
  const from = msg.from || msg;
  const telegramId = String(from.id);
  let user = await User.findByTelegramId(telegramId);
  if (!user) user = await User.create({ telegramId, firstName: from.first_name || '', lastName: from.last_name || '', username: from.username || '', languageCode: from.language_code || 'en', isPremium: !!from.is_premium });
  else user = await User.update(user.id, { firstName: from.first_name || user.firstName, username: from.username || user.username, lastActiveAt: new Date().toISOString() });
  return user;
}
function getBot() { return bot; }
module.exports = { startBot, getBot };
