const Task = require('../models/Task');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const { parseCsv } = require('../utils/csv');

async function bulkImport(req, res) {
  try {
    const { tasks, preview } = req.body;
    if (!Array.isArray(tasks) || !tasks.length) return errorResponse(res, 'tasks array required', 400);
    if (tasks.length > 500) return errorResponse(res, 'Max 500 tasks', 400);
    const normalized = [];
    const validation = [];
    const seen = new Set();
    for (let i = 0; i < tasks.length; i++) {
      const row = tasks[i] || {};
      const errors = [];
      const title = sanitizeString(String(row.title || ''), 200);
      const reward = parseFloat(row.reward);
      if (!title) errors.push('title required');
      if (isNaN(reward) || reward < 0) errors.push('invalid reward');
      if (seen.has(title.toLowerCase())) errors.push('duplicate');
      seen.add(title.toLowerCase());
      validation.push({ index: i, title, errors, ok: !errors.length });
      if (!errors.length) normalized.push({ title, description: sanitizeString(String(row.description || ''), 2000), reward, platform: sanitizeString(String(row.platform || 'general'), 40), taskType: sanitizeString(String(row.taskType || 'manual'), 40), type: sanitizeString(String(row.type || 'social'), 40), category: sanitizeString(String(row.category || 'general'), 40), proofType: sanitizeString(String(row.proofType || 'image'), 20), createdBy: req.user.id });
    }
    if (preview) return successResponse(res, { total: tasks.length, valid: normalized.length, invalid: tasks.length - normalized.length, validation: validation.slice(0, 100) }, 'Preview');
    const created = []; const failed = [];
    for (const item of normalized) {
      try { created.push(await Task.create(item)); } catch (e) { failed.push({ title: item.title, error: e.message }); }
    }
    await AuditLog.create({ action: 'bulk_import_tasks', actorId: req.user.id, actorRole: 'admin', targetType: 'task', details: { created: created.length, failed: failed.length }, ip: req.ip });
    return successResponse(res, { created: created.length, failed: failed.length, failedRows: failed }, `Imported ${created.length}`);
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function bulkDelete(req, res) {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || !ids.length) return errorResponse(res, 'ids required', 400);
    let count = 0;
    for (const id of ids.slice(0, 200)) { try { await Task.update(id, { status: 'deleted' }); count++; } catch (e) {} }
    return successResponse(res, { deleted: count });
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function bulkImportCsv(req, res) {
  try {
    const csv = req.body.csv || req.body.text || '';
    if (!csv) return errorResponse(res, 'csv text required', 400);
    const rows = parseCsv(csv);
    req.body.tasks = rows.map(r => ({ title: r.title || r.Title || '', description: r.description || '', reward: r.reward || r.Reward || 0, platform: r.platform || r.category || 'general', taskType: r.taskType || r.type || 'manual', category: r.category || 'general', proofType: r.proofType || 'image' }));
    return bulkImport(req, res);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

module.exports = { bulkImport, bulkDelete, bulkImportCsv };
