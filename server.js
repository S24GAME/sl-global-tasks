const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// Home Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    app: "SL Global Backend",
    status: "Running",
    version: "1.0.0"
  });
});

// Health Check
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Placeholder API Routes
app.use("/api/auth", (req, res) => {
  res.json({ message: "Auth API Coming Soon" });
});

app.use("/api/tasks", (req, res) => {
  res.json({ message: "Tasks API Coming Soon" });
});

app.use("/api/wallet", (req, res) => {
  res.json({ message: "Wallet API Coming Soon" });
});

app.use("/api/withdraw", (req, res) => {
  res.json({ message: "Withdraw API Coming Soon" });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
});
