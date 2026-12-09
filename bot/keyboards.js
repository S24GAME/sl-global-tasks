function mainMenu(webAppUrl) {
  const rows = [[{ text: '📋 Tasks' }, { text: '💰 Wallet' }], [{ text: '🏆 Leaderboard' }, { text: '👥 Referral' }], [{ text: '👤 Profile' }, { text: '⚙️ Settings' }], [{ text: '🆘 Support' }]];
  if (webAppUrl) rows.unshift([{ text: '🚀 Open Mini App', web_app: { url: webAppUrl } }]);
  return { keyboard: rows, resize_keyboard: true };
}
function tasksInline(tasks = []) {
  const buttons = tasks.slice(0, 8).map(t => ([{ text: `✅ ${(t.title || 'Task').slice(0, 28)} · $${t.reward || 0}`, callback_data: `task_view:${t.id}` }]));
  buttons.push([{ text: '🔄 Refresh', callback_data: 'tasks_refresh' }, { text: '« Back', callback_data: 'menu_home' }]);
  return { inline_keyboard: buttons };
}
function taskActions(taskId) {
  return { inline_keyboard: [[{ text: '✅ Accept Task', callback_data: `task_accept:${taskId}` }], [{ text: '📤 Submit Proof', callback_data: `task_proof:${taskId}` }], [{ text: '« Back', callback_data: 'tasks_refresh' }]] };
}
function walletInline() {
  return { inline_keyboard: [[{ text: '💸 Withdraw', callback_data: 'wallet_withdraw' }], [{ text: '🔄 Refresh', callback_data: 'wallet_refresh' }, { text: '« Back', callback_data: 'menu_home' }]] };
}
module.exports = { mainMenu, tasksInline, taskActions, walletInline };
