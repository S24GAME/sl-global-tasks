
require('dotenv').config();

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is missing.');
}

const path = require("path");
const express = require("express");
const cors = require("cors");

const withdrawRoutes = require("./routes/withdraw");
const adminRoutes = require("./routes/admin")

const withdrawRoutes = require('./routes/withdraw');
const adminRoutes = require('./routes/admin');

const app = express();

app.use((req, res, next) => {
  console.log("REQUEST:", req.method, req.url);
  next();
});

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

app.use("/api/auth", require("./routes/auth"));
app.use("/api/tasks", require("./routes/tasks"));
app.use("/api/user", require("./routes/user"));
app.use("/api/leaderboard", require("./routes/leaderboard"));

app.use("/api/withdraw", withdrawRoutes);
app.use("/api/admin", adminRoutes);
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'SL Global Tasks Server Running' });
});

// Mini App frontend (public/index.html), served from the same origin as the API
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.json({ success: true, message: 'SL Global Tasks Server Running' });
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Central error handler (malformed JSON, unexpected failures)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.type === 'entity.parse.failed' ? 400 : 500;
  if (status === 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status === 400 ? 'Invalid request body' : 'Internal Server Error'
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));
