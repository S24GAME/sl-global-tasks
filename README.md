# SL Global Tasks v2.0

Enterprise **Telegram Bot + Mini App + Web** microtask platform.

## Highlights
- Dark Green + Gold glass UI (single `index.html` / `app.js` / `style.css`)
- Roles: User · Admin · Super Admin (JWT + Telegram ID enforcement)
- Telegram Bot commands, menus, inline keyboards, Open Mini App
- Social + micro tasks · proof upload · **AI auto-verification** + rewards
- Bulk import (JSON + CSV) · bulk delete
- Wallet · withdraw · referrals · leaderboard · support tickets · FAQ
- Anti-fraud fingerprints · rate limits · audit logs · in-memory cache
- Docker + Render ready

## Quick start
```bash
cp .env.example .env
npm install
npm start
```

## Docker
```bash
docker compose up --build
```

## Render
Build: `npm install` · Start: `npm start` · set env from `.env.example`  
Set `WEBAPP_URL` and BotFather Web App URL to your public URL.

## API health
`GET /api/health`

## License
MIT
