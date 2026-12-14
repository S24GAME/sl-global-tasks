const cache = require('../utils/cache');
const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/helpers');
const { levelFor } = require('../services/scoreService');

async function getLeaderboard(req, res) {
  try {
    const { type = 'trust' } = req.query;
    let users = cache.get('lb_users');
    if (!users) { users = await User.getAll(200); cache.set('lb_users', users, 20000); }
    let sorted;
    if (type === 'earnings') sorted = [...users].sort((a, b) => (b.wallet?.totalEarned || 0) - (a.wallet?.totalEarned || 0));
    else if (type === 'tasks') sorted = [...users].sort((a, b) => (b.completedTasks || 0) - (a.completedTasks || 0));
    else sorted = [...users].sort((a, b) => (b.trustScore || 0) - (a.trustScore || 0));
    const board = sorted.slice(0, 50).map((u, i) => ({
      rank: i + 1, id: u.id, username: u.username || u.firstName || 'Anonymous',
      trustScore: u.trustScore ?? 50, honorScore: u.honorScore ?? 100,
      userLevel: levelFor(u.trustScore ?? 50).name, levelBadge: levelFor(u.trustScore ?? 50).badge,
      completedTasks: u.completedTasks || 0, totalEarned: u.wallet?.totalEarned || 0
    }));
    return successResponse(res, board);
  } catch (err) { return errorResponse(res, err.message, 500); }
}
module.exports = { getLeaderboard };
