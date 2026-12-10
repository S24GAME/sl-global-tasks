try { require('dotenv').config(); } catch (e) {}

const isProduction = process.env.NODE_ENV === 'production';

module.exports = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  baseUrl: process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
  jwt: {
    // Never use a predictable fallback in production. Set JWT_SECRET in Render.
    secret: process.env.JWT_SECRET || (isProduction ? '' : 'dev_secret_change_me_in_production_sl_global_tasks'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  telegram: {
    // BOT_TOKEN is retained as an alias for deployments using that variable name.
    botToken: process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '',
    botUsername: process.env.TELEGRAM_BOT_USERNAME || ''
  },
  webAppUrl: process.env.WEBAPP_URL || process.env.BASE_URL || '',
  superAdminTelegramIds: (process.env.SUPER_ADMIN_TELEGRAM_IDS || '').split(',').map(id => id.trim()).filter(Boolean),
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    privateKey: process.env.FIREBASE_PRIVATE_KEY || '',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || ''
  },
  gemini: { apiKey: process.env.GEMINI_API_KEY || '' },
  adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS || '').split(',').map(id => id.trim()).filter(Boolean).map(String),
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10)
  },
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '52428800', 10),
    allowedImageTypes: (process.env.ALLOWED_IMAGE_TYPES || 'image/jpeg,image/png,image/webp,image/gif').split(','),
    allowedVideoTypes: (process.env.ALLOWED_VIDEO_TYPES || 'video/mp4,video/webm,video/quicktime').split(',')
  }
};
