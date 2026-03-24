/**
 * auditLogger.js
 * Logs every enforcement decision made by SENTRA to an in-memory store.
 * Entries include timestamp, session context, action, and decision rationale.
 *
 * In production: swap the in-memory array for PostgreSQL, MongoDB, or a SIEM.
 */

const { v4: uuidv4 } = require('uuid');

/** In-memory log — persists for the life of the process */
const auditLog = [];

/**
 * LogEntry shape:
 * {
 *   id:        string (uuid),
 *   sessionId: string,
 *   agentId:   string,
 *   intent:    string,
 *   action:    string,
 *   status:    'allowed' | 'blocked' | 'pending_approval',
 *   decision:  'ALLOW' | 'BLOCK' | 'REQUIRE_APPROVAL',
 *   reason:    string,
 *   drifted:   boolean,
 *   highRisk:  boolean,
 *   timestamp: number (unix ms),
 * }
 */

/**
 * log(entry) → LogEntry
 * Appends a new audit record and returns it.
 */
function log({ sessionId, agentId, intent, action, decision, reason, drifted, highRisk }) {
  const statusMap = {
    ALLOW:            'allowed',
    BLOCK:            'blocked',
    REQUIRE_APPROVAL: 'pending_approval',
  };

  const entry = {
    id:        uuidv4(),
    sessionId,
    agentId:   agentId || 'unknown-agent',
    intent:    intent  || 'unknown',
    action,
    status:    statusMap[decision] || 'unknown',
    decision,
    reason,
    drifted:   Boolean(drifted),
    highRisk:  Boolean(highRisk),
    timestamp: Date.now(),
  };

  auditLog.push(entry);
  console.log(`[AUDIT] ${entry.status.toUpperCase()} | ${entry.intent} → ${entry.action} | ${entry.reason}`);
  return entry;
}

/**
 * getLogs(filter?) → LogEntry[]
 * Returns all logs, optionally filtered by sessionId or intent.
 */
function getLogs(filter = {}) {
  return auditLog.filter((entry) => {
    if (filter.sessionId && entry.sessionId !== filter.sessionId) return false;
    if (filter.intent    && entry.intent    !== filter.intent)    return false;
    if (filter.status    && entry.status    !== filter.status)    return false;
    return true;
  });
}

/**
 * clearLogs() — useful for tests
 */
function clearLogs() {
  auditLog.length = 0;
}

module.exports = { log, getLogs, clearLogs };
