/**
 * SL Global Tasks - Single Frontend App
 * User + Admin panels with role-based switching
 */

const API = '/api';
const state = {
  token: localStorage.getItem('slt_token') || null,
  user: null,
  role: 'user',
  viewMode: localStorage.getItem('slt_view') || 'user', // user | admin
  theme: localStorage.getItem('slt_theme') || 'dark',
  currentPage: 'dashboard',
  notifications: []
};

// Telegram WebApp
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor('#0f172a');
    tg.setBackgroundColor('#0f172a');
  } catch (e) {}
}

// ========== API Helper ==========
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    logout();
    throw new Error(data.message || 'Unauthorized');
  }
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

// ========== Toast ==========
function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ========== Modal ==========
function openModal(title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

// ========== Theme ==========
function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('slt_theme', theme);
  document.getElementById('btn-theme').textContent = theme === 'dark' ? '☀' : '☾';
}

// ========== Auth ==========
function logout() {
  state.token = null;
  state.user = null;
  state.role = 'user';
  localStorage.removeItem('slt_token');
  showScreen('login');
}

async function loginWithTelegramData(authData) {
  const res = await api('/auth/telegram', {
    method: 'POST',
    body: JSON.stringify({ authData })
  });
  afterLogin(res.data);
}

function isAdminRole() { return state.role === 'admin' || state.role === 'superadmin'; }

async function loginWithInitData(initData) {
  const res = await api('/auth/telegram', {
    method: 'POST',
    body: JSON.stringify({ initData })
  });
  afterLogin(res.data);
}

function afterLogin(data) {
  state.token = data.token;
  state.user = data.user;
  state.role = data.user.role || 'user';
  localStorage.setItem('slt_token', data.token);

  if (isAdminRole()) {
    state.viewMode = localStorage.getItem('slt_view') || 'admin';
  } else {
    state.viewMode = 'user';
  }

  showScreen('main');
  updateUIForRole();
  navigate(state.viewMode === 'admin' ? 'admin-dashboard' : 'dashboard');
  loadNotifications();
}

async function tryAutoLogin() {
  if (!state.token) return false;
  try {
    const res = await api('/auth/me');
    state.user = res.data;
    state.role = res.data.role || 'user';
    if (isAdminRole()) {
      state.viewMode = localStorage.getItem('slt_view') || 'admin';
    } else {
      state.viewMode = 'user';
    }
    showScreen('main');
    updateUIForRole();
    navigate(state.viewMode === 'admin' ? 'admin-dashboard' : 'dashboard');
    loadNotifications();
    return true;
  } catch (e) {
    logout();
    return false;
  }
}

async function tryTelegramWebAppLogin() {
  if (!tg || !tg.initData) return false;
  try {
    await loginWithInitData(tg.initData);
    return true;
  } catch (e) {
    console.warn('WebApp login failed:', e.message);
    return false;
  }
}

// ========== UI Shell ==========
function showScreen(name) {
  document.getElementById('loading-screen').classList.add('hidden');
  document.getElementById('login-screen').classList.toggle('hidden', name !== 'login');
  document.getElementById('main-app').classList.toggle('hidden', name !== 'main');
}

function updateUIForRole() {
  const isAdmin = isAdminRole();
  const viewAdmin = isAdmin && state.viewMode === 'admin';

  const navUser = document.getElementById('bottom-nav');
  const navAdmin = document.getElementById('bottom-nav-admin');
  if (navUser) navUser.classList.toggle('hidden', viewAdmin);
  if (navAdmin) navAdmin.classList.toggle('hidden', !viewAdmin);

  const switcher = document.getElementById('role-switcher');
  if (switcher) switcher.classList.toggle('hidden', !isAdmin);
  const btn = document.getElementById('btn-switch-view');
  if (btn) btn.textContent = viewAdmin ? 'User View' : 'Admin';

  if (state.user) {
    const welcome = document.getElementById('welcome-text');
    if (welcome) welcome.textContent = 'Welcome back' + (state.user.firstName ? ', ' + state.user.firstName : '');
  }
}

function switchView() {
  if (state.role !== 'admin') return;
  state.viewMode = state.viewMode === 'admin' ? 'user' : 'admin';
  localStorage.setItem('slt_view', state.viewMode);
  updateUIForRole();
  navigate(state.viewMode === 'admin' ? 'admin-dashboard' : 'dashboard');
  toast(`Switched to ${state.viewMode} view`, 'info');
}

// ========== Navigation ==========
function navigate(page) {
  state.currentPage = page;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  const content = document.getElementById('content');
  content.innerHTML = '<div class="loading-screen" style="height:40vh"><div class="spinner"></div></div>';

  const pages = {
    dashboard: renderUserDashboard,
    wallet: renderWallet,
    tasks: renderTasks,
    uploads: renderUploads,
    leaderboard: renderLeaderboard,
    team: renderTeam,
    profile: renderProfile,
    settings: renderSettings,
    'admin-dashboard': renderAdminDashboard,
    'admin-users': renderAdminUsers,
    'admin-tasks': renderAdminTasks,
    'admin-proofs': renderAdminProofs,
    'admin-withdraws': renderAdminWithdraws,
    'admin-files': renderAdminFiles,
    'admin-analytics': renderAdminAnalytics,
    'admin-broadcast': renderAdminBroadcast,
    'admin-logs': renderAdminLogs
  };

  const fn = pages[page] || renderUserDashboard;
  fn().catch(err => {
    content.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><p>${err.message}</p></div>`;
  });
}

// ========== Notifications ==========
async function loadNotifications() {
  try {
    const res = await api('/notifications');
    state.notifications = res.data || [];
    const unread = state.notifications.filter(n => !n.read).length;
    const badge = document.getElementById('notif-badge');
    if (unread > 0) {
      badge.textContent = unread > 9 ? '9+' : unread;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  } catch (e) {}
}

// Honor & Trust level badge (mirrors backend services/scoreService.js)
function levelBadge(trust) {
  const t = Number(trust ?? 50);
  if (t >= 90) return '👑 Diamond';
  if (t >= 75) return '💎 Platinum';
  if (t >= 50) return '🥇 Gold';
  if (t >= 25) return '🥈 Silver';
  return '🥉 Bronze';
}

// ========== PAGE RENDERERS ==========

async function renderUserDashboard() {
  let user = state.user || {};
  let stats = { balance: 0, trustScore: 50, activeTasks: 0, completedTasks: 0 };
  try {
    const res = await api('/user/dashboard');
    user = { ...user, ...res.data.user };
    state.user = user;
    stats = res.data.stats || stats;
  } catch (e) {}

  const bal = Number(stats.balance || user.wallet?.balance || 0);
  const totalEarned = Number(user.wallet?.totalEarned || 0);
  const trust = stats.trustScore || user.trustScore || 50;
  const name = user.username || user.firstName || 'User';

  const welcome = document.getElementById('welcome-text');
  if (welcome) welcome.textContent = 'Welcome back, ' + name;

  document.getElementById('content').innerHTML = `
    <div class="balance-card">
      <div class="premium-badge">✦ PREMIUM</div>
      <div class="balance-label">Balance</div>
      <div class="balance-amount">$${bal.toFixed(2)}</div>
      <div class="balance-meta">
        <span class="chip">${levelBadge(trust)}</span>
        <span class="chip">Honor ${stats.honorScore ?? user.honorScore ?? 100}</span>
        <span class="chip">Trust score ${trust}</span>
        <span class="chip">Total $${totalEarned.toFixed(2)}</span>
      </div>
    </div>

    <div class="section-label">ACTIONS</div>
    <div class="actions-grid actions-2x2">
      <a class="action-tile purple" data-go="tasks">
        <div class="tile-icon">☰</div>
        <span>Tasks</span>
      </a>
      <a class="action-tile cyan" data-go="team">
        <div class="tile-icon">👥</div>
        <span>Team</span>
      </a>
      <a class="action-tile purple" data-go="wallet">
        <div class="tile-icon">💳</div>
        <span>Wallet</span>
      </a>
      <a class="action-tile cyan" data-go="leaderboard">
        <div class="tile-icon">🏆</div>
        <span>Leaderboard</span>
      </a>
    </div>

    <div class="empty-tasks">
      <div class="empty-icon">📋</div>
      <h3>No tasks available right now</h3>
      <p>Check back later or complete actions to earn rewards</p>
    </div>
  `;

  document.querySelectorAll('[data-go]').forEach(el => {
    el.onclick = (e) => { e.preventDefault(); navigate(el.dataset.go); };
  });
}

async function renderWallet() {
  let wallet = { balance: 0, totalEarned: 0, totalWithdrawn: 0 };
  let withdraws = [];
  try {
    const profile = await api('/user/profile');
    wallet = profile.data.wallet || wallet;
  } catch (e) {}
  try {
    const w = await api('/withdraw/my');
    withdraws = w.data || [];
  } catch (e) {}

  document.getElementById('content').innerHTML = `
    <div class="page-title">Wallet</div>
    <div class="balance-card compact">
      <div class="balance-label">Available balance</div>
      <div class="balance-amount">$${(wallet.balance||0).toFixed(2)}</div>
    </div>
    <div class="card">
      <div class="card-title">Recent activity</div>
      ${!withdraws.length ? '<p class="muted">No activity yet</p>' : `
        <div class="activity-list">
          ${withdraws.slice(0,10).map(w => `
            <div class="activity-row">
              <div>
                <div class="activity-title">Withdraw · ${esc(w.method||'manual')}</div>
                <div class="muted small">${formatDate(w.createdAt)}</div>
              </div>
              <div class="activity-right">
                <div>-$${(w.amount||0).toFixed(2)}</div>
                <span class="status-badge status-${w.status}">${w.status}</span>
              </div>
            </div>`).join('')}
        </div>`}
    </div>
    <button class="btn btn-outline-cyan btn-block" id="btn-withdraw" style="margin-top:0.75rem">Request Withdraw</button>
  `;

  document.getElementById('btn-withdraw').onclick = () => {
    openModal('Request Withdraw', `
      <div class="form-group"><label>Amount (USD)</label>
        <input type="number" id="wd-amount" class="form-control" min="1" step="0.01" /></div>
      <div class="form-group"><label>Method</label>
        <select id="wd-method" class="form-control">
          <option value="manual">Manual / Bank</option>
          <option value="binance">Binance</option>
          <option value="bkash">bKash</option>
          <option value="nagad">Nagad</option>
          <option value="usdt">USDT</option>
        </select></div>
      <div class="form-group"><label>Account Details</label>
        <textarea id="wd-details" class="form-control"></textarea></div>
      <button class="btn btn-primary btn-block" id="wd-submit">Submit</button>
    `);
    document.getElementById('wd-submit').onclick = async () => {
      try {
        await api('/withdraw', {
          method: 'POST',
          body: JSON.stringify({
            amount: parseFloat(document.getElementById('wd-amount').value),
            method: document.getElementById('wd-method').value,
            accountDetails: { info: document.getElementById('wd-details').value }
          })
        });
        closeModal();
        toast('Withdraw request submitted', 'success');
        renderWallet();
      } catch (e) { toast(e.message, 'error'); }
    };
  };
}

async function renderTasks() {
  let available = [];
  let myTasks = [];
  try {
    const a = await api('/tasks/available');
    available = a.data || [];
  } catch (e) {}
  try {
    const m = await api('/tasks/my');
    myTasks = m.data || [];
  } catch (e) {}

  const completed = myTasks.filter(t => t.status === 'completed').length;
  const totalReward = myTasks.filter(t => t.status === 'completed').reduce((s, t) => s + (t.reward || t.task?.reward || 0), 0);

  const categories = [
    { id: 'all', ico: '✨', name: 'All' },
    { id: 'telegram', ico: '✈️', name: 'Telegram' },
    { id: 'youtube', ico: '▶️', name: 'YouTube' },
    { id: 'instagram', ico: '📷', name: 'Instagram' },
    { id: 'tiktok', ico: '🎵', name: 'TikTok' },
    { id: 'facebook', ico: '📘', name: 'Facebook' },
    { id: 'x', ico: '𝕏', name: 'X' },
    { id: 'website', ico: '🌐', name: 'Website' },
    { id: 'micro', ico: '🧠', name: 'Micro' }
  ];

  document.getElementById('content').innerHTML = `
    <div class="page-title">Tasks</div>
    <div class="stats-row">
      <div class="stat-pill"><div class="value">${available.length + myTasks.length}</div><div class="label">Total tasks</div></div>
      <div class="stat-pill"><div class="value">${completed}/${myTasks.length||0}</div><div class="label">Completed</div></div>
      <div class="stat-pill"><div class="value">$${totalReward.toFixed(2)}</div><div class="label">Total reward</div></div>
    </div>
    <div class="category-grid" id="cat-grid">
      ${categories.map(c => `<div class="cat-tile" data-cat="${c.id}"><span class="ico">${c.ico}</span>${c.name}</div>`).join('')}
    </div>
    <div class="section-label left">QUICK TASKS</div>
    ${!available.length ? `
      <div class="empty-inline">No tasks available right now</div>
    ` : `
      <div class="task-list">
        ${available.map(t => `
          <div class="task-card" data-platform="${esc((t.platform||t.category||t.type||'').toLowerCase())}">
            <div style="display:flex;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem">
              <span class="platform-tag">${esc(t.platform||t.category||t.type||'Task')}</span>
              <span class="reward-badge">$${t.reward}</span>
            </div>
            <h3>${esc(t.title)}</h3>
            <p>${esc((t.description||'').slice(0,100))}</p>
            <div class="task-meta">
              <span class="muted small">${esc(t.taskType||t.type||'')}</span>
              <button class="btn btn-sm btn-primary" data-start="${t.id}">Accept</button>
            </div>
          </div>`).join('')}
      </div>`}
    ${myTasks.filter(t => t.status === 'active' || t.status === 'pending_review' || t.status === 'rejected').length ? `
      <div class="section-label left">YOUR TASKS</div>
      <div class="task-list">
        ${myTasks.filter(t => t.status === 'active' || t.status === 'pending_review' || t.status === 'rejected').map(ut => `
          <div class="task-card">
            <h3>${esc(ut.task?.title || 'Task')}</h3>
            <div class="task-meta">
              <span class="status-badge status-${ut.status}">${ut.status}</span>
              ${ut.status === 'active' ? `<button class="btn btn-sm btn-primary" data-proof="${ut.id}" data-title="${esc(ut.task?.title || 'Task')}" data-reward="${ut.task?.reward || ut.reward || 0}">Submit Proof</button>` : ''}
              ${ut.status === 'rejected' ? `<button class="btn btn-sm btn-outline-gold" data-appeal="${ut.id}">Appeal Refund</button>` : ''}
            </div>
          </div>`).join('')}
      </div>` : ''}
  `;

  
  document.querySelectorAll('[data-cat]').forEach(tile => {
    tile.onclick = () => {
      document.querySelectorAll('[data-cat]').forEach(t => t.classList.remove('active'));
      tile.classList.add('active');
      const cat = tile.dataset.cat;
      document.querySelectorAll('.task-card[data-platform]').forEach(card => {
        const p = (card.dataset.platform || '').toLowerCase();
        card.style.display = (cat === 'all' || p.includes(cat) || (cat === 'micro' && (p.includes('micro') || p.includes('survey') || p.includes('label')))) ? '' : 'none';
      });
    };
  });

  document.querySelectorAll('[data-start]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await api(`/tasks/${btn.dataset.start}/start`, { method: 'POST' });
        toast('Task started!', 'success');
        renderTasks();
      } catch (e) { toast(e.message, 'error'); }
    };
  });
  document.querySelectorAll('[data-proof]').forEach(btn => {
    btn.onclick = () => openProofModal(btn.dataset.proof, {
      title: btn.dataset.title || 'Task',
      reward: parseFloat(btn.dataset.reward) || 0
    });
  });
}

async function renderTeam() {
  let d = {};
  try {
    const res = await api('/user/referral');
    d = res.data || {};
  } catch (e) {}

  const code = d.referralCode || state.user?.referralCode || '—';
  const link = d.referralLink || '';

  document.getElementById('content').innerHTML = `
    <div class="page-title">Team</div>
    <div class="card glow-card">
      <div class="muted small">Your referral code</div>
      <div class="ref-code">${esc(code)}</div>
      <div class="muted small" style="margin-top:0.75rem">Referral link</div>
      <div class="ref-link-box">${link ? esc(link) : 'Referral link is not set up yet'}</div>
      <div class="btn-row">
        <button class="btn btn-outline-cyan" id="btn-copy-link">Copy link</button>
        <button class="btn btn-outline-purple" id="btn-share">Share</button>
      </div>
    </div>
    <div class="stats-row three">
      <div class="stat-pill"><div class="value">${d.referrals || 0}</div><div class="label">Invited</div></div>
      <div class="stat-pill"><div class="value">$0.00</div><div class="label">Earned</div></div>
      <div class="stat-pill"><div class="value">$0.00</div><div class="label">Per friend</div></div>
    </div>
    <div class="card">
      <div class="card-title">How it works</div>
      <ol class="how-list">
        <li>Share your link with friends</li>
        <li>They open the app from your link</li>
        <li>You get a bonus for every friend who joins</li>
      </ol>
    </div>
  `;

  document.getElementById('btn-copy-link').onclick = async () => {
    const text = link || code;
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied!', 'success');
    } catch (e) {
      toast(text, 'info');
    }
  };
  document.getElementById('btn-share').onclick = () => {
    const shareText = link || ('Join SL Global with code: ' + code);
    if (navigator.share) {
      navigator.share({ title: 'SL Global', text: shareText }).catch(() => {});
    } else if (window.Telegram?.WebApp?.openTelegramLink) {
      toast('Share: ' + shareText, 'info');
    } else {
      toast(shareText, 'info');
    }
  };
}

async function renderLeaderboard() {
  document.getElementById('content').innerHTML = `
    <div class="page-title backable"><button class="back-btn" id="lb-back">‹</button> Leaderboard</div>
    <div class="section-label left">TOP EARNERS</div>
    <div id="lb-list"><div class="empty-inline">Loading...</div></div>
  `;
  document.getElementById('lb-back').onclick = () => navigate('dashboard');

  try {
    const res = await api('/leaderboard?type=earnings');
    const list = res.data || [];
    const me = state.user;
    const myRank = list.find(u => u.id === me?.id || u.username === me?.username);

    const top = list.slice(0, 3);
    const medals = ['🥈', '🥇', '🥉'];
    // reorder display: 2nd, 1st, 3rd visually
    const order = top.length >= 3 ? [top[1], top[0], top[2]] : top;

    document.getElementById('lb-list').innerHTML = !list.length
      ? '<div class="empty-inline">No data yet</div>'
      : `
      <div class="podium">
        ${order.map((u, i) => {
          const realRank = list.indexOf(u) + 1;
          const medal = realRank === 1 ? '🥇' : realRank === 2 ? '🥈' : '🥉';
          const isMe = me && (u.id === me.id || u.username === me.username);
          return `
            <div class="podium-card ${realRank === 1 ? 'gold' : realRank === 2 ? 'silver' : 'bronze'}">
              <div class="medal">${medal}</div>
              <div class="podium-avatar">${(u.username||'U')[0].toUpperCase()}</div>
              <div class="podium-name">${esc(u.username)}${isMe ? ' (you)' : ''}</div>
              <div class="podium-amount">$${(u.totalEarned||0).toFixed(2)}</div>
            </div>`;
        }).join('')}
      </div>
      <div class="muted center small" style="margin-top:0.75rem">
        Your rank: #${myRank ? myRank.rank : '—'} | Balance $${(me?.wallet?.balance||0).toFixed(2)}
      </div>
      <div class="lb-rest">
        ${list.slice(3, 20).map(u => `
          <div class="lb-item">
            <div class="lb-rank">#${u.rank}</div>
            <div class="lb-info">
              <div class="lb-name">${esc(u.username)}</div>
              <div class="lb-stats">$${((u.totalEarned)||0).toFixed(2)} · ${u.levelBadge || levelBadge(u.trustScore)} · Honor ${u.honorScore ?? 100} · Trust ${u.trustScore ?? 50}</div>
            </div>
          </div>`).join('')}
      </div>`;
  } catch (e) {
    document.getElementById('lb-list').innerHTML = `<div class="empty-inline">${esc(e.message)}</div>`;
  }
}

async function renderProfile() {
  let u = state.user || {};
  try {
    const res = await api('/user/profile');
    u = res.data;
    state.user = { ...state.user, ...u };
  } catch (e) {}

  document.getElementById('content').innerHTML = `
    <div class="page-title">Profile</div>
    <div class="card glow-card">
      <div class="muted small">Telegram username</div>
      <div class="profile-name">${esc(u.username || u.firstName || '—')}</div>
      <div class="muted small" style="margin-top:0.5rem">Telegram ID</div>
      <div class="profile-id">${esc(u.telegramId || '—')}</div>
      <div class="stats-row three" style="margin-top:1rem;margin-bottom:0">
        <div class="stat-pill flat"><div class="value">$${(u.wallet?.totalEarned||0).toFixed(2)}</div><div class="label">Earned</div></div>
        <div class="stat-pill flat"><div class="value">${u.honorScore ?? 100}</div><div class="label">Honor score</div></div>
        <div class="stat-pill flat"><div class="value">${u.trustScore ?? 50}</div><div class="label">Trust score</div></div>
        <div class="stat-pill flat"><div class="value" style="font-size:1rem;white-space:nowrap">${levelBadge(u.trustScore)}</div><div class="label">Level</div></div>
        <div class="stat-pill flat"><div class="value">${u.completedTasks||0}</div><div class="label">Tasks done</div></div>
        <div class="stat-pill flat"><div class="value" style="font-size:1rem">${(u.honorScore ?? 100) >= 90 ? '⭐ VIP' : (u.suspensionStatus === 'suspended' ? '⛔ Suspended' : '✅ Active')}</div><div class="label">Status</div></div>
      </div>
      <div style="margin-top:0.9rem">
        <div class="muted small" style="display:flex;justify-content:space-between"><span>⭐ Honor</span><span>${u.honorScore ?? 100}/100</span></div>
        <div class="score-bar"><i style="width:${Math.max(0, Math.min(100, u.honorScore ?? 100))}%"></i></div>
        <div class="muted small" style="display:flex;justify-content:space-between;margin-top:0.5rem"><span>🤝 Trust</span><span>${u.trustScore ?? 50}/100</span></div>
        <div class="score-bar"><i style="width:${Math.max(0, Math.min(100, u.trustScore ?? 50))}%"></i></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title">Settings</div>
      <div class="setting-row">
        <span>Vibration</span>
        <label class="toggle">
          <input type="checkbox" id="set-vibrate" checked />
          <span class="toggle-slider"></span>
        </label>
      </div>
      ${isAdminRole() ? '<button class="btn btn-primary btn-block" id="btn-admin-panel" style="margin-top:1rem">🛡️ Admin Panel</button>' : ''}
      <button class="btn btn-danger btn-block" id="btn-logout" style="margin-top:1rem">Log out</button>
    </div>
  `;
  document.getElementById('btn-logout').onclick = logout;
  const adminBtn = document.getElementById('btn-admin-panel');
  if (adminBtn) adminBtn.onclick = () => { state.viewMode = 'admin'; localStorage.setItem('slt_view','admin'); updateUIForRole(); navigate('admin-dashboard'); };
}

async function renderSettings() {
  return renderProfile();
}

function showVerifyingPopup(taskTitle, reward) {
  openModal('Verification', `
    <div class="result-popup">
      <div class="rp-icon verifying"><div class="spin-ring"></div></div>
      <h3>Verifying your task... ⏳</h3>
      <p class="rp-sub">Please wait while we verify your submission.</p>
      <div class="rp-meta">
        <div class="rp-row"><span class="rp-label">Task</span><span class="rp-value">${esc(taskTitle || 'Task')}</span></div>
        <div class="rp-row"><span class="rp-label">Reward</span><span class="rp-value reward">+$${(Number(reward)||0).toFixed(2)}</span></div>
      </div>
    </div>
  `);
}

function showVerificationResult(opts) {
  const {
    status = 'needs_review',
    taskTitle = 'Task',
    reward = 0,
    message = ''
  } = opts || {};

  const map = {
    auto_approved: {
      iconClass: 'success',
      emoji: '✅',
      title: 'Task Verified Successfully!',
      sub: message || 'The reward has been added to your wallet.',
      showActions: true
    },
    completed: {
      iconClass: 'success',
      emoji: '✅',
      title: 'Task Verified Successfully!',
      sub: message || 'The reward has been added to your wallet.',
      showActions: true
    },
    needs_review: {
      iconClass: 'review',
      emoji: '🔍',
      title: 'Sent for Manual Review',
      sub: message || 'AI confidence was moderate. An admin will review your proof shortly.',
      showActions: true
    },
    pending_review: {
      iconClass: 'review',
      emoji: '🔍',
      title: 'Sent for Manual Review',
      sub: message || 'Your proof is in the review queue.',
      showActions: true
    },
    rejected: {
      iconClass: 'fail',
      emoji: '❌',
      title: 'Proof Rejected',
      sub: message || 'Please follow the task instructions and try again.',
      showActions: true
    },
    fraud: {
      iconClass: 'fail',
      emoji: '⚠️',
      title: 'Fraud Detected',
      sub: message || 'This submission was flagged. Contact support if this is a mistake.',
      showActions: false
    },
    duplicate: {
      iconClass: 'fail',
      emoji: '📋',
      title: 'Duplicate Detected',
      sub: message || 'Similar proof was already submitted.',
      showActions: true
    }
  };

  const ui = map[status] || map.needs_review;
  const rewardLine = (status === 'auto_approved' || status === 'completed')
    ? `<div class="rp-row"><span class="rp-label">Reward</span><span class="rp-value reward">+$${(Number(reward)||0).toFixed(2)}</span></div>`
    : `<div class="rp-row"><span class="rp-label">Potential</span><span class="rp-value reward">+$${(Number(reward)||0).toFixed(2)}</span></div>`;

  openModal(ui.title, `
    <div class="result-popup">
      <div class="rp-icon ${ui.iconClass}">${ui.emoji}</div>
      <h3>${ui.title}</h3>
      <p class="rp-sub">${esc(ui.sub)}</p>
      <div class="rp-meta">
        <div class="rp-row"><span class="rp-label">Task</span><span class="rp-value">${esc(taskTitle)}</span></div>
        ${rewardLine}
      </div>
      ${ui.showActions ? `
      <div class="rp-actions">
        <button class="btn btn-primary" id="rp-next">Next Task</button>
        <button class="btn btn-outline-gold" id="rp-wallet">View Wallet</button>
        <button class="btn btn-ghost" id="rp-home">Dashboard</button>
      </div>` : `
      <div class="rp-actions">
        <button class="btn btn-ghost" id="rp-home">Dashboard</button>
      </div>`}
    </div>
  `);

  document.getElementById('rp-next')?.addEventListener('click', () => { closeModal(); navigate('tasks'); });
  document.getElementById('rp-wallet')?.addEventListener('click', () => { closeModal(); navigate('wallet'); });
  document.getElementById('rp-home')?.addEventListener('click', () => { closeModal(); navigate('dashboard'); });
}

function openProofModal(userTaskId, taskMeta = {}) {
  const taskTitle = taskMeta.title || 'Task';
  const reward = taskMeta.reward || 0;

  openModal('Submit Proof', `
    <div class="form-group"><label>Proof Type</label>
      <select id="proof-type" class="form-control">
        <option value="image">Image / Screenshot</option>
        <option value="video">Video</option>
        <option value="text">Text / Link</option>
      </select></div>
    <div class="form-group"><label>Proof URL</label>
      <input type="text" id="proof-url" class="form-control" placeholder="https://... or /uploads/..." /></div>
    <div class="form-group"><label>Notes / Description</label>
      <textarea id="proof-text" class="form-control" placeholder="Optional notes or profile link"></textarea></div>
    <button class="btn btn-primary btn-block" id="proof-submit">Submit for Verification</button>
  `);

  document.getElementById('proof-submit').onclick = async () => {
    const proofUrl = document.getElementById('proof-url').value;
    const proofType = document.getElementById('proof-type').value;
    const proofText = document.getElementById('proof-text').value;
    if (!proofUrl && !proofText) {
      toast('Add a proof URL or notes', 'error');
      return;
    }

    showVerifyingPopup(taskTitle, reward);

    try {
      const res = await api(`/tasks/user-tasks/${userTaskId}/proof`, {
        method: 'POST',
        body: JSON.stringify({ proofUrl, proofType, proofText })
      });

      const data = res.data || {};
      const verification = data.verification || {};
      const status = verification.status || data.status || 'needs_review';
      const credited = data.rewardCredited != null ? data.rewardCredited : reward;

      // Brief delay so user sees verifying state
      await new Promise(r => setTimeout(r, 600));

      showVerificationResult({
        status,
        taskTitle,
        reward: credited,
        message: verification.result || res.message || ''
      });

      // Refresh user balance if approved
      if (status === 'auto_approved' || status === 'completed') {
        try {
          const me = await api('/user/profile');
          state.user = { ...state.user, ...me.data };
        } catch (e) {}
      }
    } catch (e) {
      showVerificationResult({
        status: 'rejected',
        taskTitle,
        reward,
        message: e.message || 'Verification failed'
      });
    }
  };
}

async function renderAdminDashboard() {
  const res = await api('/admin/dashboard');
  const { stats } = res.data;
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Admin Dashboard</h2></div>
    <div class="stats-grid">
      <div class="stat-card"><div class="label">Total Users</div><div class="value">${stats.totalUsers}</div></div>
      <div class="stat-card"><div class="label">Online</div><div class="value">${stats.onlineUsers}</div></div>
      <div class="stat-card"><div class="label">Active (7d)</div><div class="value">${stats.activeUsers}</div></div>
      <div class="stat-card"><div class="label">Super Active</div><div class="value">${stats.superActiveUsers}</div></div>
      <div class="stat-card"><div class="label">Pending Proofs</div><div class="value">${stats.pendingProofs}</div></div>
      <div class="stat-card"><div class="label">Pending Withdraws</div><div class="value">${stats.pendingWithdrawals}</div>
        <div class="sub">$${stats.pendingWithdrawAmount?.toFixed(2)||0}</div></div>
      <div class="stat-card"><div class="label">Total Revenue</div><div class="value">$${stats.totalRevenue?.toFixed(2)||0}</div></div>
      <div class="stat-card"><div class="label">Platform Balance</div><div class="value">$${stats.platformBalance?.toFixed(2)||0}</div></div>
    </div>
  `;
}

async function renderAdminUsers() {
  const res = await api('/admin/users');
  const users = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>User Management</h2></div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>User</th><th>Role</th><th>Trust</th><th>Balance</th><th>Tasks</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${users.map(u => `<tr>
            <td>${esc(u.username || u.firstName || u.telegramId)}</td>
            <td>${u.role}</td>
            <td>${u.trustScore||0}</td>
            <td>$${(u.wallet?.balance||0).toFixed(2)}</td>
            <td>${u.completedTasks||0}</td>
            <td><span class="status-badge status-${u.status==='active'?'active':'rejected'}">${u.status||'active'}</span></td>
            <td><button class="btn btn-sm btn-outline" data-uid="${u.id}">Edit</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
  document.querySelectorAll('[data-uid]').forEach(btn => {
    btn.onclick = () => {
      const u = users.find(x => x.id === btn.dataset.uid);
      openModal('Edit User', `
        <div class="form-group"><label>Status</label>
          <select id="eu-status" class="form-control">
            <option value="active" ${u.status==='active'?'selected':''}>Active</option>
            <option value="suspended" ${u.status==='suspended'?'selected':''}>Suspended</option>
            <option value="banned" ${u.status==='banned'?'selected':''}>Banned</option>
          </select></div>
        <div class="form-group"><label>Trust Score</label>
          <input type="number" id="eu-trust" class="form-control" value="${u.trustScore||50}" min="0" max="100" /></div>
        <button class="btn btn-primary btn-block" id="eu-save">Save</button>
      `);
      document.getElementById('eu-save').onclick = async () => {
        try {
          await api(`/admin/users/${u.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              status: document.getElementById('eu-status').value,
              trustScore: parseInt(document.getElementById('eu-trust').value, 10)
            })
          });
          closeModal();
          toast('User updated', 'success');
          renderAdminUsers();
        } catch (e) { toast(e.message, 'error'); }
      };
    };
  });
}

async function renderAdminTasks() {
  const res = await api('/admin/tasks');
  const tasks = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header">
      <h2>Task Management</h2>
      <button class="btn btn-primary" id="btn-new-task">+ New Task</button>
    </div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>Title</th><th>Reward</th><th>Status</th><th>Type</th><th></th></tr></thead>
        <tbody>
          ${tasks.map(t => `<tr>
            <td>${esc(t.title)}</td>
            <td>$${t.reward}</td>
            <td><span class="status-badge status-${t.status}">${t.status}</span></td>
            <td>${t.type||'general'}</td>
            <td><button class="btn btn-sm btn-outline" data-tid="${t.id}">Edit</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-new-task').onclick = () => {
    openModal('Create Task', `
      <div class="form-group"><label>Title</label><input id="nt-title" class="form-control" /></div>
      <div class="form-group"><label>Description</label><textarea id="nt-desc" class="form-control"></textarea></div>
      <div class="form-group"><label>Reward (USD)</label><input type="number" id="nt-reward" class="form-control" step="0.01" min="0" /></div>
      <div class="form-group"><label>Proof Type</label>
        <select id="nt-proof" class="form-control">
          <option value="image">Image</option>
          <option value="video">Video</option>
          <option value="text">Text</option>
        </select></div>
      <button class="btn btn-primary btn-block" id="nt-save">Create</button>
    `);
    document.getElementById('nt-save').onclick = async () => {
      try {
        await api('/admin/tasks', {
          method: 'POST',
          body: JSON.stringify({
            title: document.getElementById('nt-title').value,
            description: document.getElementById('nt-desc').value,
            reward: parseFloat(document.getElementById('nt-reward').value),
            proofType: document.getElementById('nt-proof').value
          })
        });
        closeModal();
        toast('Task created', 'success');
        renderAdminTasks();
      } catch (e) { toast(e.message, 'error'); }
    };
  };
}

async function renderAdminProofs() {
  const res = await api('/admin/proofs/pending');
  const proofs = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Proof Review</h2></div>
    ${!proofs.length ? '<div class="empty-state"><div class="icon">🔍</div><p>No pending proofs</p></div>' :
      proofs.map(p => `
        <div class="card">
          <h3>${esc(p.task?.title || 'Task')}</h3>
          <p style="color:var(--text-muted);font-size:0.85rem">User: ${p.userId} · Reward: $${p.reward||0}</p>
          ${p.proofUrl ? `<p><a href="${esc(p.proofUrl)}" target="_blank" style="color:var(--primary)">View Proof</a></p>` : ''}
          ${p.proofText ? `<p>${esc(p.proofText)}</p>` : ''}
          <div style="display:flex;gap:0.5rem;margin-top:0.75rem">
            <button class="btn btn-success btn-sm" data-approve="${p.id}">Approve</button>
            <button class="btn btn-danger btn-sm" data-reject="${p.id}">Reject</button>
          </div>
        </div>`).join('')}
  `;
  document.querySelectorAll('[data-approve]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await api(`/admin/proofs/${btn.dataset.approve}/review`, {
          method: 'POST',
          body: JSON.stringify({ decision: 'approve' })
        });
        toast('Approved', 'success');
        renderAdminProofs();
      } catch (e) { toast(e.message, 'error'); }
    };
  });
  document.querySelectorAll('[data-reject]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await api(`/admin/proofs/${btn.dataset.reject}/review`, {
          method: 'POST',
          body: JSON.stringify({ decision: 'reject', notes: 'Rejected by admin' })
        });
        toast('Rejected', 'info');
        renderAdminProofs();
      } catch (e) { toast(e.message, 'error'); }
    };
  });
}

async function renderAdminWithdraws() {
  const res = await api('/admin/withdrawals/pending');
  const list = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Withdraw Management</h2></div>
    ${!list.length ? '<div class="empty-state"><p>No pending withdrawals</p></div>' :
      `<div class="card table-wrap"><table>
        <thead><tr><th>User</th><th>Amount</th><th>Method</th><th>Date</th><th></th></tr></thead>
        <tbody>
          ${list.map(w => `<tr>
            <td>${esc(w.user?.username || w.userId)}</td>
            <td>$${w.amount}</td>
            <td>${esc(w.method)}</td>
            <td>${formatDate(w.createdAt)}</td>
            <td>
              <button class="btn btn-sm btn-success" data-wa="${w.id}">Approve</button>
              <button class="btn btn-sm btn-danger" data-wr="${w.id}">Reject</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`}
  `;
  document.querySelectorAll('[data-wa]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await api(`/admin/withdrawals/${btn.dataset.wa}/process`, {
          method: 'POST',
          body: JSON.stringify({ decision: 'approve' })
        });
        toast('Approved', 'success');
        renderAdminWithdraws();
      } catch (e) { toast(e.message, 'error'); }
    };
  });
  document.querySelectorAll('[data-wr]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await api(`/admin/withdrawals/${btn.dataset.wr}/process`, {
          method: 'POST',
          body: JSON.stringify({ decision: 'reject', notes: 'Rejected' })
        });
        toast('Rejected & refunded', 'info');
        renderAdminWithdraws();
      } catch (e) { toast(e.message, 'error'); }
    };
  });
}

async function renderAdminFiles() {
  const res = await api('/admin/files');
  const files = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>File Manager</h2></div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>Name</th><th>User</th><th>Type</th><th>Size</th><th>Downloads</th><th>Date</th></tr></thead>
        <tbody>
          ${files.map(f => `<tr>
            <td>${esc(f.originalName)}</td>
            <td>${f.userId}</td>
            <td>${f.type}</td>
            <td>${formatSize(f.size)}</td>
            <td>${f.downloads||0}</td>
            <td>${formatDate(f.createdAt)}</td>
          </tr>`).join('') || '<tr><td colspan="6">No files</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

async function renderAdminAnalytics() {
  const res = await api('/admin/analytics');
  const { daily, totals } = res.data;
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Analytics</h2></div>
    <div class="stats-grid">
      <div class="stat-card"><div class="label">Total Users</div><div class="value">${totals.users}</div></div>
      <div class="stat-card"><div class="label">Total Tasks</div><div class="value">${totals.tasks}</div></div>
      <div class="stat-card"><div class="label">Withdrawals</div><div class="value">${totals.withdrawals}</div></div>
      <div class="stat-card"><div class="label">Approved</div><div class="value">${totals.approvedWithdrawals}</div></div>
    </div>
    <div class="card">
      <div class="card-title">Last 7 Days</div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>New Users</th><th>Withdrawals</th><th>Amount</th></tr></thead>
        <tbody>
          ${(daily||[]).map(d => `<tr>
            <td>${d.date}</td>
            <td>${d.newUsers}</td>
            <td>${d.withdrawals}</td>
            <td>$${(d.withdrawAmount||0).toFixed(2)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </div>
  `;
}

async function renderAdminBroadcast() {
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Broadcast Notification</h2></div>
    <div class="card">
      <div class="form-group"><label>Title</label><input id="bc-title" class="form-control" /></div>
      <div class="form-group"><label>Message</label><textarea id="bc-msg" class="form-control"></textarea></div>
      <div class="form-group"><label>Type</label>
        <select id="bc-type" class="form-control">
          <option value="info">Info</option>
          <option value="success">Success</option>
          <option value="warning">Warning</option>
          <option value="system">System</option>
        </select></div>
      <button class="btn btn-primary" id="bc-send">Send Broadcast</button>
    </div>
  `;
  document.getElementById('bc-send').onclick = async () => {
    try {
      await api('/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('bc-title').value,
          message: document.getElementById('bc-msg').value,
          type: document.getElementById('bc-type').value
        })
      });
      toast('Broadcast sent', 'success');
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function renderAdminLogs() {
  const res = await api('/admin/audit-logs');
  const logs = res.data || [];
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Audit Logs</h2></div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Date</th></tr></thead>
        <tbody>
          ${logs.map(l => `<tr>
            <td>${esc(l.action)}</td>
            <td>${l.actorId || 'system'}</td>
            <td>${l.targetType}/${l.targetId || '—'}</td>
            <td>${formatDate(l.createdAt)}</td>
          </tr>`).join('') || '<tr><td colspan="4">No logs</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

// ========== Helpers ==========
function esc(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
function formatDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString(); } catch { return iso; }
}
function formatSize(bytes) {
  if (!bytes) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return n.toFixed(i ? 1 : 0) + ' ' + u[i];
}

// ========== Init ==========
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(state.theme);

  // Event listeners
  document.getElementById('btn-theme').onclick = () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  };
  document.getElementById('btn-switch-view').onclick = switchView;
  document.getElementById('modal-close').onclick = closeModal;
  document.querySelector('.modal-backdrop')?.addEventListener('click', closeModal);

  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      if (item.dataset.page) navigate(item.dataset.page);
    });
  });

  document.getElementById('btn-notifications').onclick = async () => {
    await loadNotifications();
    openModal('Notifications', state.notifications.length
      ? state.notifications.map(n => `
          <div style="padding:0.6rem 0;border-bottom:1px solid var(--border)">
            <strong>${esc(n.title)}</strong>
            <p style="font-size:0.85rem;color:var(--text-muted)">${esc(n.message)}</p>
          </div>`).join('')
      : '<p style="color:var(--text-muted)">No notifications</p>');
  };

  // Login buttons
  document.getElementById('btn-telegram-login').onclick = async () => {
    if (tg && tg.initData) {
      try {
        await loginWithInitData(tg.initData);
      } catch (e) {
        toast(e.message, 'error');
      }
    } else {
      // Open Telegram Login Widget style - for web use bot username
      toast('Open this app from Telegram, or use Dev Login', 'info');
      document.getElementById('dev-login').classList.remove('hidden');
    }
  };

  // Dev login when not opened as Telegram Mini App (localhost + Render web testing)
  const inTelegram = !!(tg && tg.initData);
  if (!inTelegram) {
    const dl = document.getElementById('dev-login');
    if (dl) dl.classList.remove('hidden');
  }

  document.getElementById('btn-dev-login').onclick = async () => {
    try {
      await loginWithTelegramData({
        id: 100001,
        first_name: 'Demo',
        last_name: 'User',
        username: 'demo_user',
        auth_date: Math.floor(Date.now() / 1000),
        hash: 'dev'
      });
    } catch (e) { toast(e.message, 'error'); }
  };
  document.getElementById('btn-dev-admin').onclick = async () => {
    try {
      await loginWithTelegramData({
        id: 999999,
        first_name: 'Admin',
        last_name: 'User',
        username: 'admin',
        auth_date: Math.floor(Date.now() / 1000),
        hash: 'dev'
      });
    } catch (e) { toast(e.message, 'error'); }
  };

  // Boot with timeout safety (prevent infinite loading screen)
  try {
    const boot = (async () => {
      const loggedIn = await tryAutoLogin();
      if (!loggedIn) {
        const tgOk = await tryTelegramWebAppLogin();
        if (!tgOk) showScreen('login');
      }
    })();
    await Promise.race([
      boot,
      new Promise((_, rej) => setTimeout(() => rej(new Error('boot timeout')), 8000))
    ]);
  } catch (e) {
    console.warn('Boot:', e.message);
    showScreen('login');
  }
});
