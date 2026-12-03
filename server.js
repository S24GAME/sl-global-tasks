require('dotenv').config();

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is missing.');
}

const path = require('path');
const express = require('express');
const cors = require('cors');

// ── Routes ─────────────────────────────────────────────
const authRoutes       = require('./routes/auth');
const taskRoutes       = require('./routes/tasks');
const userRoutes       = require('./routes/user');
const leaderboardRoutes = require('./routes/leaderboard');
const withdrawRoutes   = require('./routes/withdraw');
const adminRoutes      = require('./routes/admin');

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy

app.use((req, res, next) => {
  console.log('REQUEST:', req.method, req.url);
  next();
});

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length ? allowedOrigins : true,
  credentials: true,
}));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

// ── API ────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/user', userRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/withdraw', withdrawRoutes);
app.use('/api/admin', adminRoutes);

app.get('/health', (req, res) => {
  res.json({ success: true, message: 'SL Global Tasks Server Running' });
});

// ── Mini App static files ──────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// SPA fallback: every non-API route returns index.html
app.get(/^\/(?!api\/|health$).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

// ── 404 for unknown /api/* routes ──────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ── Central error handler ──────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.type === 'entity.parse.failed' ? 400 : 500;
  if (status === 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status === 400 ? 'Invalid request body' : 'Internal Server Error',
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));
