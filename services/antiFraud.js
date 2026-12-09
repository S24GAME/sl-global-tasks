/**
 * Anti-Fraud signals
 * Production hooks for VPN/proxy/multi-account/device checks
 */

const crypto = require('crypto');

function fingerprintFromRequest(req) {
  const ua = req.get('user-agent') || '';
  const ip = req.ip || req.headers['x-forwarded-for'] || '';
  const lang = req.get('accept-language') || '';
  const raw = `${ip}|${ua}|${lang}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

function isSuspiciousUserAgent(ua = '') {
  const s = ua.toLowerCase();
  const emu = ['emulator', 'sdk_gphone', 'genymotion', 'bluestacks', 'nox'];
  return emu.some((e) => s.includes(e));
}

/**
 * Lightweight risk score 0-1 from request + user history
 */
function assessRequestRisk(req, user = {}) {
  const reasons = [];
  let risk = 0;

  const ua = req.get('user-agent') || '';
  if (isSuspiciousUserAgent(ua)) {
    risk += 0.35;
    reasons.push('emulator_ua');
  }

  if ((user.fraudFlags || 0) > 0) {
    risk += Math.min(0.4, user.fraudFlags * 0.15);
    reasons.push('prior_fraud_flags');
  }

  if ((user.rejectedProofs || 0) > 5 && (user.completedTasks || 0) < 3) {
    risk += 0.25;
    reasons.push('high_reject_low_complete');
  }

  if ((user.trustScore || 50) < 25) {
    risk += 0.2;
    reasons.push('low_trust');
  }

  // Header anomalies
  if (!req.get('accept-language')) {
    risk += 0.05;
    reasons.push('missing_language');
  }

  risk = Math.max(0, Math.min(1, risk));
  return {
    risk,
    level: risk > 0.7 ? 'high' : risk > 0.4 ? 'medium' : 'low',
    reasons,
    fingerprint: fingerprintFromRequest(req),
    shouldFreeze: risk > 0.9
  };
}

/**
 * Multi-account heuristic: same fingerprint used by many users (caller supplies map/count)
 */
function multiAccountRisk(fingerprintCount = 1) {
  if (fingerprintCount >= 5) return { risk: 0.8, reasons: ['shared_fingerprint_many'] };
  if (fingerprintCount >= 3) return { risk: 0.5, reasons: ['shared_fingerprint'] };
  return { risk: 0, reasons: [] };
}

module.exports = {
  fingerprintFromRequest,
  isSuspiciousUserAgent,
  assessRequestRisk,
  multiAccountRisk
};
