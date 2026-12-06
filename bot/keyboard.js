/**
 * Telegram Bot Keyboards - Reply & Inline
 */

function mainMenu(webAppUrl) {
  const rows = [
    [{ text: '📋 Tasks' }, { text: '💰 Wallet' }],
    [{ text: '🏆 Leaderboard' }, { text: '👥 Referral' }],
    [{ text: '👤 Profile' }, { text: '⚙️ Settings' }],
    [{ text: '🆘 Support' }]
  ];
  if (webAppUrl) {
    rows.unshift([{ text: '🚀 Open Mini App', web_app: { url: webAppUrl } }]);
  }
  return { keyboard: rows, resize_keyboard: true, one_time_keyboard: false };
}

function persistentMenu(webAppUrl) {
  return {
    keyboard: [
      webAppUrl
        ? [{ text: '🏠 Home', web_app: { url: webAppUrl } }, { text: '💰 Wallet' }]
        : [{ text: '🏠 Home' }, { text: '💰 Wallet' }],
      [{ text: '📋 Tasks' }, { text: '👤 Profile' }],
      [{ text: '⚙️ Settings' }]
    ],
    resize_keyboard: true
  };
}

function tasksInline(tasks = []) {
  const buttons = tasks.slice(0, 8).map(t => ([
    { text: `✅ ${t.title?.slice(0, 28) || 'Task'} · $${t.reward || 0}`, callback_data: `task_view:${t.id}` }
  ]));
  buttons.push([
    { text: '🔄 Refresh', callback_data: 'tasks_refresh' },
    { text: '« Back', callback_data: 'menu_home' }
  ]);
  return { inline_keyboard: buttons };
}

function taskActions(taskId) {
  return {
    inline_keyboard: [
      [{ text: '✅ Accept Task', callback_data: `task_accept:${taskId}` }],
      [
        { text: '📤 Submit Proof', callback_data: `task_proof:${taskId}` },
        { text: '🖼 Upload Image', callback_data: `task_img:${taskId}` }
      ],
      [
        { text: '🎥 Upload Video', callback_data: `task_vid:${taskId}` },
        { text: '❌ Cancel', callback_data: `task_cancel:${taskId}` }
      ],
      [{ text: '« Back', callback_data: 'tasks_refresh' }]
    ]
  };
}

function walletInline() {
  return {
    inline_keyboard: [
      [{ text: '💸 Withdraw', callback_data: 'wallet_withdraw' }],
      [{ text: '📜 History', callback_data: 'wallet_history' }],
      [{ text: '🔄 Refresh', callback_data: 'wallet_refresh' }, { text: '« Back', callback_data: 'menu_home' }]
    ]
  };
}

function profileInline() {
  return {
    inline_keyboard: [
      [{ text: '🏆 Leaderboard', callback_data: 'menu_leaderboard' }],
      [{ text: '👥 Referral', callback_data: 'menu_referral' }],
      [{ text: '« Back', callback_data: 'menu_home' }]
    ]
  };
}

function confirmInline(action, id) {
  return {
    inline_keyboard: [
      [
        { text: '✅ Confirm', callback_data: `confirm:${action}:${id}` },
        { text: '❌ Cancel', callback_data: 'menu_home' }
      ]
    ]
  };
}

function adminInline() {
  return {
    inline_keyboard: [
      [{ text: '📊 Dashboard', callback_data: 'admin_dash' }],
      [{ text: '🔍 Pending Proofs', callback_data: 'admin_proofs' }],
      [{ text: '💸 Pending Withdraws', callback_data: 'admin_withdraws' }],
      [{ text: '« Back', callback_data: 'menu_home' }]
    ]
  };
}

module.exports = {
  mainMenu,
  persistentMenu,
  tasksInline,
  taskActions,
  walletInline,
  profileInline,
  confirmInline,
  adminInline
};
