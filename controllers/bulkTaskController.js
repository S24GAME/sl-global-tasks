const Task = require('../models/Task');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const { parseCsv } = require('../utils/csv');

/**
 * Bulk import tasks from JSON array (CSV/Excel should be parsed client-side or sent as JSON)
 * Body: { tasks: [ { title, description, reward, platform, taskType, category, proofType } ], preview?: boolean }
 */
async function bulkImport(req, res) {
  try {
    const { tasks, preview } = req.body;
    if (!Array.isArray(tasks) || !tasks.length) {
      return errorResponse(res, 'tasks array required', 400);
    }
    if (tasks.length > 500) {
      return errorResponse(res, 'Max 500 tasks per import', 400);
    }

    const validation = [];
    const normalized = [];
    const seen = new Set();

    for (let i = 0; i < tasks.length; i++) {
      const row = tasks[i] || {};
      const errors = [];
      const title = sanitizeString(String(row.title || ''), 200);
      const reward = parseFloat(row.reward);
      if (!title) errors.push('title required');
      if (isNaN(reward) || reward < 0) errors.push('invalid reward');
      const key = title.toLowerCase();
      if (seen.has(key)) errors.push('duplicate title in file');
      seen.add(key);

      const item = {
        title,
        description: sanitizeString(String(row.description || ''), 2000),
        reward: isNaN(reward) ? 0 : reward,
        platform: sanitizeString(String(row.platform || row.category || 'general'), 40),
        taskType: sanitizeString(String(row.taskType || row.type || 'manual'), 40),
        type: sanitizeString(String(row.type || 'social'), 40),
        category: sanitizeString(String(row.category || row.platform || 'general'), 40),
        proofType: sanitizeString(String(row.proofType || 'image'), 20),
        proofRequired: row.proofRequired !== false,
        status: 'active',
        createdBy: req.user.id
      };

      validation.push({ index: i, title, errors, ok: errors.length === 0 });
      if (errors.length === 0) normalized.push(item);
    }

    if (preview) {
      return successResponse(res, {
        total: tasks.length,
        valid: normalized.length,
        invalid: tasks.length - normalized.length,
        validation: validation.slice(0, 100)
      }, 'Preview ready');
    }

    const created = [];
    const failed = [];
    for (const item of normalized) {
      try {
        const task = await Task.create(item);
        created.push(task);
      } catch (e) {
        failed.push({ title: item.title, error: e.message });
      }
    }

    await AuditLog.create({
      action: 'bulk_import_tasks',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'task',
      details: { created: created.length, failed: failed.length },
      ip: req.ip
    });

    return successResponse(res, {
      created: created.length,
      failed: failed.length,
      failedRows: failed,
      validationSummary: {
        total: tasks.length,
        valid: normalized.length,
        invalid: tasks.length - normalized.length
      }
    }, `Imported ${created.length} tasks`);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function bulkDelete(req, res) {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || !ids.length) {
      return errorResponse(res, 'ids array required', 400);
    }
    let count = 0;
    for (const id of ids.slice(0, 200)) {
      try {
        await Task.update(id, { status: 'deleted' });
        count++;
      } catch (e) {}
    }
    await AuditLog.create({
      action: 'bulk_delete_tasks',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'task',
      details: { count },
      ip: req.ip
    });
    return successResponse(res, { deleted: count }, `Deleted ${count} tasks`);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function bulkImportCsv(req, res) {
  try {
    const csv = req.body.csv || req.body.text || '';
    if (!csv) return errorResponse(res, 'csv text required', 400);
    const rows = parseCsv(csv);
    req.body.tasks = rows.map(r => ({
      title: r.title || r.Title || r.NAME || '',
      description: r.description || r.Description || '',
      reward: r.reward || r.Reward || r.amount || 0,
      platform: r.platform || r.Platform || r.category || 'general',
      taskType: r.taskType || r.type || r.Type || 'manual',
      category: r.category || r.Category || r.platform || 'general',
      proofType: r.proofType || 'image'
    }));
    return bulkImport(req, res);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

module.exports = { bulkImport, bulkDelete, bulkImportCsv };
