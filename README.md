# SL Global Tasks v2

Telegram Bot + Mini App microtask platform.

## Start
```bash
cp .env.example .env
npm install
npm start
```

## Render
Build: `npm install` · Start: `npm start` · NODE_VERSION=`20`

Required env: JWT_SECRET, TELEGRAM_BOT_TOKEN, WEBAPP_URL, BASE_URL, ADMIN_TELEGRAM_IDS

## License
MIT


## Honor Score & Trust Score

Backend-only reputation (`services/scoreService.js`): Honor starts at 100,
Trust at 50 (0–100). Task approve/reject, referrals, fake proof, duplicate,
spam and fraud events adjust scores with milestones (+5 every 10/50 approved
tasks). Levels from Trust: 🥉 Bronze, 🥈 Silver, 🥇 Gold, 💎 Platinum,
👑 Diamond — shown on dashboard/wallet, profile and leaderboard.
Honor < 40 forces manual review, Honor < 20 locks withdrawals, job posting
and premium tasks, Honor 0 auto-suspends into the Admin Review Queue, and
Honor 90+ is VIP. Users read `GET /api/user/scores`; admins use
`/api/admin/users/:id/scores/*`, `/api/admin/scores/review-queue` and
`/api/admin/scores/rules` (adjustments need a reason; all changes are
audit-logged).
