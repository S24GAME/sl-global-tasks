try { require('dotenv').config(); } catch (e) { /* optional in some hosts */ }
const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');

const config = require('./config');
const { initializeFirebase } = require('./firebase');
const { generalLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { LOCAL_UPLOAD_DIR } = require('./services/storage');
const { startBot } = require('./bot/bot');

// Routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const adminRoutes = require('./routes/admin');
const taskRoutes = require('./routes/tasks');
const withdrawRoutes = require('./routes/withdraw');
const uploadRoutes = require('./routes/upload');
const leaderboardRoutes = require('./routes/leaderboard');
const notificationRoutes = require('./routes/notification');
const superadminRoutes = require('./routes/superadmin');
const supportRoutes = require('./routes/support');
const disputeRoutes = require('./routes/dispute');

const app = express();

// Initialize Firebase early
initializeFirebase();

// Security & middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(compression());
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(generalLimiter);

// Static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(LOCAL_UPLOAD_DIR));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/withdraw', withdrawRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/dispute', disputeRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'SL Global Tasks API is running',
    timestamp: new Date().toISOString(),
    env: config.nodeEnv
  });
});

// SPA fallback - serve index.html for all non-API routes
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return notFound(req, res);
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use(notFound);
app.use(errorHandler);

const PORT = config.port;

try {
  startBot();
} catch (err) {
  console.error('Bot failed to start (server continues):', err.message);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════╗
║     SL Global Tasks Server                   ║
║     Running on port ${PORT}                      ║
║     Environment: ${config.nodeEnv.padEnd(28)}║
╚══════════════════════════════════════════════╝
  `);
});

module.exports = app;
