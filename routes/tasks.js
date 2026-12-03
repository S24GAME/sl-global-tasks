const express = require("express");
const fs = require("fs");
const { db, bucket } = require("../firebase");
const verifyToken = require("../middleware/auth");
const upload = require("../middleware/upload");
const rateLimit = require("../middleware/rateLimit");
const { verifyTask } = require("../services/gemini");
const { approveProof, rejectProof } = require("../utils/rewards");
const { storeLocalFile } = require("../utils/storage");
const { wrap, httpError, nowIso, taskState } = require("../utils/helpers");

const router = express.Router();

function handleUpload(req, res, next) {
  upload.single("proofImage")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image is too large (max 5 MB)" : err.message;
    return res.status(400).json({ success: false, message });
  });
}

// GET /api/tasks -> live tasks only (active, already started, not expired)
router.get("/", verifyToken, wrap(async (req, res) => {
  const userId = String(req.user.telegramId);
  const [userSnap, taskSnap] = await Promise.all([
    db.collection("users").doc(userId).get(),
    db.collection("tasks").get()
  ]);
  if (!userSnap.exists) throw httpError(404, "User not found");

  const done = new Set(userSnap.data().completedTasks || []);
  const now = Date.now();
  const live = taskSnap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .filter((task) => taskState(task, now) === "live")
    .sort((a, b) => (Number(b.reward) || 0) - (Number(a.reward) || 0))
    .slice(0, 500);

  // Which tasks are waiting for review, and which timed tasks this user already started.
  const timed = live.filter((t) => Number(t.timeLimitMinutes) > 0);
  const [lockSnaps, sessionSnaps] = await Promise.all([
    live.length ? db.getAll(...live.map((t) => db.collection("completions").doc(`${userId}_${t.id}`))) : [],
    timed.length ? db.getAll(...timed.map((t) => db.collection("taskSessions").doc(`${userId}_${t.id}`))) : []
  ]);
  const locked = new Set(lockSnaps.filter((s) => s.exists).map((s) => s.id));
  const sessions = {};
  sessionSnaps.forEach((s) => { if (s.exists) sessions[s.id] = s.data(); });

  const tasks = live.map((task) => {
    const key = `${userId}_${task.id}`;
    const session = sessions[key] || null;
    return {
      id: task.id,
      title: task.title || "",
      description: task.description || "",
      link: task.link || "",
      videoUrl: task.videoUrl || "",
      reward: Number(task.reward) || 0,
      completedCount: Number(task.completedCount) || 0,
      endAt: task.endAt || null,
      timeLimitMinutes: Number(task.timeLimitMinutes) || 0,
      session: session ? { startedAt: session.startedAt, expiresAt: session.expiresAt } : null,
      completed: done.has(task.id),
      pending: !done.has(task.id) && locked.has(key)
    };
  });

  res.json({ success: true, tasks, serverTime: nowIso() });
}));

// POST /api/tasks/:id/start -> starts the countdown of a time-limited task (only once per user)
router.post("/:id/start",
  rateLimit({ windowMs: 60 * 1000, max: 30, key: (req) => req.headers.authorization || req.ip }),
  verifyToken, wrap(async (req, res) => {
    const userId = String(req.user.telegramId);
    const taskId = String(req.params.id || "");
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(taskId)) throw httpError(400, "Invalid task");

    const [userSnap, taskSnap] = await Promise.all([
      db.collection("users").doc(userId).get(),
      db.collection("tasks").doc(taskId).get()
    ]);
    if (!userSnap.exists) throw httpError(404, "User not found");
    if (!taskSnap.exists || taskState(taskSnap.data()) !== "live") throw httpError(404, "This task is not available");
    if ((userSnap.data().completedTasks || []).includes(taskId)) throw httpError(409, "Task already completed");

    const task = taskSnap.data();
    const limit = Number(task.timeLimitMinutes) || 0;
    if (limit <= 0) throw httpError(400, "This task has no time limit");

    const ref = db.collection("taskSessions").doc(`${userId}_${taskId}`);
    const session = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return snap.data();
      const start = Date.now();
      let end = start + limit * 60 * 1000;
      if (task.endAt) end = Math.min(end, new Date(task.endAt).getTime());
      const data = { userId, taskId, startedAt: new Date(start).toISOString(), expiresAt: new Date(end).toISOString() };
      tx.set(ref, data);
      return data;
    });

    res.json({
      success: true,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      expired: new Date(session.expiresAt).getTime() < Date.now(),
      serverTime: nowIso()
    });
  }));

/**
 * POST /api/tasks/complete
 * Body: taskId, proofText and either uploadId (file already uploaded to Firebase Storage)
 * or a multipart proofImage (older app versions).
 * Images and text are checked by AI at once. Videos wait for admin review.
 */
router.post("/complete",
  rateLimit({ windowMs: 60 * 1000, max: 12, key: (req) => req.headers.authorization || req.ip, message: "Too many attempts. Wait a minute." }),
  verifyToken, handleUpload, wrap(async (req, res) => {
    const userId = String(req.user.telegramId);
    const taskId = String((req.body && req.body.taskId) || "").trim();
    const proofText = String((req.body && req.body.proofText) || "").trim().slice(0, 1000);
    const uploadId = String((req.body && req.body.uploadId) || "").trim();
    const file = req.file || null;
    let lockRef = null;
    let lockHeld = false;
    let proofRef = null;
    let historyRef = null;

    try {
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(taskId)) throw httpError(400, "A valid taskId is required");

      const userRef = db.collection("users").doc(userId);
      const taskRef = db.collection("tasks").doc(taskId);
      const [userSnap, taskSnap] = await Promise.all([userRef.get(), taskRef.get()]);
      if (!userSnap.exists) throw httpError(404, "User not found");
      if (!taskSnap.exists || taskState(taskSnap.data()) !== "live") throw httpError(404, "This task is not available");

      const user = userSnap.data();
      const task = taskSnap.data();
      if ((user.completedTasks || []).includes(taskId)) throw httpError(409, "Task already completed");

      let media = null;
      let uploadRef = null;
      let uploadCreatedAt = null;
      if (uploadId) {
        uploadRef = db.collection("uploads").doc(uploadId);
        const up = await uploadRef.get();
        const d = up.exists ? up.data() : null;
        if (!d || d.owner !== userId || d.purpose !== "proof" || d.status !== "ready" || d.usedBy) {
          throw httpError(400, "The uploaded file is not valid. Please upload it again.");
        }
        media = { url: d.url, kind: d.kind, path: d.path, mime: d.mime };
        uploadCreatedAt = d.createdAt;
      }
      // Time-limited task: the countdown must have been started, and the proof (or its upload) must begin before it ends.
      if (Number(task.timeLimitMinutes) > 0) {
        const sSnap = await db.collection("taskSessions").doc(`${userId}_${taskId}`).get();
        if (!sSnap.exists) throw httpError(403, "Tap Start first: this task has a time limit");
        const sentAt = uploadCreatedAt ? new Date(uploadCreatedAt).getTime() : Date.now();
        if (sentAt > new Date(sSnap.data().expiresAt).getTime()) throw httpError(410, "Time is over for this task");
      }
      if (proofText.length < 5 && !media && !file) throw httpError(400, "Add a proof text (5+ characters), a photo or a video");

      // One lock per user+task: a second request (double tap, retry, two devices) is refused here.
      lockRef = db.collection("completions").doc(`${userId}_${taskId}`);
      try {
        await lockRef.create({ userId, taskId, status: "verifying", createdAt: nowIso() });
        lockHeld = true;
      } catch (err) {
        if (err.code === 6 || /ALREADY_EXISTS/.test(String(err.message))) {
          throw httpError(409, "Task already completed or is being checked");
        }
        throw err;
      }

      if (!media && file) {
        const saved = await storeLocalFile(file.path, file.mimetype, `proofs/${userId}`);
        media = { url: saved.url, kind: "image", path: saved.path, mime: file.mimetype };
      }

      const now = nowIso();
      const reward = Number(task.reward) || 0;
      proofRef = db.collection("proofs").doc();
      historyRef = userRef.collection("history").doc();
      const batch = db.batch();
      batch.set(proofRef, {
        userId, username: user.username || "", taskId, taskTitle: task.title || "Task", reward,
        payout: Number(task.payout) || 0, text: proofText,
        mediaUrl: media ? media.url : "", mediaType: media ? media.kind : "", mediaPath: media ? media.path : "",
        status: "pending", historyId: historyRef.id, createdAt: now
      });
      batch.set(historyRef, { type: "task", title: task.title || "Task", amount: reward, status: "pending", createdAt: now });
      if (uploadRef) batch.update(uploadRef, { usedBy: proofRef.id });
      await batch.commit();

      // Videos cannot be checked automatically: an admin reviews them.
      if (media && media.kind === "video") {
        lockHeld = false;
        return res.json({ success: true, pending: true, message: "Video received. An admin will review it soon.", proofId: proofRef.id });
      }

      let ai;
      try {
        let imageBuffer = null;
        if (media) imageBuffer = file ? fs.readFileSync(file.path) : (await bucket.file(media.path).download())[0];
        ai = await verifyTask({
          title: task.title || "", description: task.description || "", proofText,
          imageBuffer, mimeType: media ? media.mime : null
        });
      } catch (err) {
        console.error("Verification error:", err);
        await Promise.all([proofRef.delete(), historyRef.delete(), lockRef.delete()]).catch(() => {});
        lockHeld = false;
        throw httpError(503, "AI verification is unavailable. Please try again in a moment.");
      }

      await proofRef.update({ ai });
      lockHeld = false;

      if (!ai.approved) {
        const rejected = await rejectProof(proofRef.id, "ai", ai.reason || "Proof was not accepted");
        return res.status(400).json({ success: false, message: ai.reason || "Proof was not accepted", trustScore: rejected.trustScore, ai });
      }
      const paid = await approveProof(proofRef.id, "ai");
      return res.json({ success: true, reward: paid.reward, balance: paid.balance, trustScore: paid.trustScore, ai });
    } catch (err) {
      if (lockHeld && lockRef) await lockRef.delete().catch(() => {});
      throw err;
    } finally {
      if (file) fs.unlink(file.path, () => {});
    }
  }));

module.exports = router;
