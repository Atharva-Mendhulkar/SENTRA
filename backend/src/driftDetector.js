/**
 * driftDetector.js
 * Tracks the sequence of actions executed within a session and detects
 * when the agent deviates from the expected reasoning path.
 */

// In-memory session store: sessionId → { intent, executedActions[] }
// In production, replace with Redis or a persistent store.
const sessions = new Map();

/**
 * initSession(sessionId, intentContext)
 * Called at task start to register the intent for a session.
 */
function initSession(sessionId, intentContext) {
  sessions.set(sessionId, {
    intent: intentContext.intent,
    allowedActions: intentContext.allowedActions,
    highRiskActions: intentContext.highRiskActions,
    blockedActions: intentContext.blockedActions,
    executedActions: [],
    startedAt: Date.now(),
  });
}

/**
 * getSession(sessionId) → session | null
 */
function getSession(sessionId) {
  return sessions.get(sessionId) || null;
}

/**
 * recordAction(sessionId, action)
 * Appends an action to the session history after it has been executed.
 */
function recordAction(sessionId, action) {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.executedActions.push({ action, timestamp: Date.now() });
}

/**
 * detectDrift(sessionId, proposedAction) → { drifted, reason }
 *
 * Returns drifted=true if:
 *  - No session found (unknown context)
 *  - The action is explicitly blocked
 *  - The action is not in the allowedActions list
 */
function detectDrift(sessionId, proposedAction) {
  const session = sessions.get(sessionId);

  if (!session) {
    return { drifted: true, reason: 'No active session — intent context missing' };
  }

  if (session.blockedActions.includes(proposedAction)) {
    return {
      drifted: true,
      reason: `Action "${proposedAction}" is explicitly blocked for intent "${session.intent}"`,
    };
  }

  if (!session.allowedActions.includes(proposedAction)) {
    return {
      drifted: true,
      reason: `Action "${proposedAction}" is not part of the allowed action graph for intent "${session.intent}"`,
    };
  }

  return { drifted: false, reason: null };
}

/**
 * isHighRisk(sessionId, action) → boolean
 */
function isHighRisk(sessionId, action) {
  const session = sessions.get(sessionId);
  return session ? session.highRiskActions.includes(action) : false;
}

/**
 * clearSession(sessionId)
 * Remove session data when the task completes.
 */
function clearSession(sessionId) {
  sessions.delete(sessionId);
}

module.exports = {
  initSession,
  getSession,
  recordAction,
  detectDrift,
  isHighRisk,
  clearSession,
};
