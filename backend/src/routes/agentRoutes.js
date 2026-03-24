/**
 * agentRoutes.js
 * REST API endpoints for agent interaction with SENTRA.
 *
 * POST /api/session/start  — register task intent, open a session
 * POST /api/action/request — evaluate an action against the policy engine
 * GET  /api/audit          — retrieve the audit log
 * POST /api/session/end    — close a session
 */

const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');

const intentEngine  = require('../intentEngine');
const driftDetector = require('../driftDetector');
const policyEngine  = require('../policyEngine');
const auth0Service  = require('../auth0Service');
const auditLogger   = require('../auditLogger');

// ── POST /api/session/start ───────────────────────────────────────────────────
/**
 * Body: { taskDescription: string, agentId: string, userId?: string }
 * Response: { sessionId, intent, allowedActions }
 */
router.post('/session/start', (req, res) => {
  const { taskDescription, agentId, userId } = req.body;

  if (!taskDescription || !agentId) {
    return res.status(400).json({ error: '`taskDescription` and `agentId` are required' });
  }

  const intentContext = intentEngine.extractIntent(taskDescription);
  if (!intentContext) {
    return res.status(422).json({
      error: 'Could not extract a recognised intent from the task description',
      hint:  'Try including keywords like "summarize emails", "send email", or "push code".',
    });
  }

  const sessionId = uuidv4();
  driftDetector.initSession(sessionId, intentContext);

  console.log(`[SENTRA] Session started: ${sessionId} | intent: ${intentContext.intent} | agent: ${agentId}`);

  return res.status(201).json({
    sessionId,
    intent:         intentContext.intent,
    description:    intentContext.description,
    allowedActions: intentContext.allowedActions,
    highRiskActions: intentContext.highRiskActions,
  });
});

// ── POST /api/action/request ──────────────────────────────────────────────────
/**
 * Body: {
 *   sessionId: string,
 *   agentId:   string,
 *   action:    string,
 *   userId?:   string,      // required for Token Vault
 *   connection?: string,    // Auth0 connection name, e.g. "google-oauth2"
 *   payload?:  object,      // action-specific data (for execution)
 * }
 * Response: { decision, reason, drifted, highRisk, auditId }
 */
router.post('/action/request', async (req, res) => {
  const { sessionId, agentId, action, userId, connection, payload } = req.body;

  if (!sessionId || !agentId || !action) {
    return res.status(400).json({ error: '`sessionId`, `agentId`, and `action` are required' });
  }

  const session = driftDetector.getSession(sessionId);
  if (!session) {
    return res.status(404).json({ error: `Session "${sessionId}" not found or expired` });
  }

  // 1. Policy evaluation
  const policyResult = policyEngine.evaluate(sessionId, action);

  // 2. Audit every decision (before execution)
  const auditEntry = auditLogger.log({
    sessionId,
    agentId,
    intent:   session.intent,
    action,
    decision: policyResult.decision,
    reason:   policyResult.reason,
    drifted:  policyResult.drifted,
    highRisk: policyResult.highRisk,
  });

  // 3. BLOCK → return immediately
  if (policyResult.decision === 'BLOCK') {
    return res.status(403).json({
      decision: 'BLOCK',
      reason:   policyResult.reason,
      drifted:  policyResult.drifted,
      highRisk: policyResult.highRisk,
      auditId:  auditEntry.id,
    });
  }

  // 4. REQUIRE_APPROVAL → return without executing
  if (policyResult.decision === 'REQUIRE_APPROVAL') {
    return res.status(202).json({
      decision: 'REQUIRE_APPROVAL',
      reason:   policyResult.reason,
      highRisk: true,
      auditId:  auditEntry.id,
      message:  'Action is pending explicit user approval. Call POST /api/action/approve to proceed.',
    });
  }

  // 5. ALLOW → retrieve token from Auth0 Token Vault and execute
  try {
    let token = null;
    if (userId && connection) {
      token = await auth0Service.getVaultedToken(userId, connection);
    }

    // Record the executed action in the session trace
    driftDetector.recordAction(sessionId, action);

    // Return success — the agent uses the token to make the actual API call
    return res.status(200).json({
      decision:  'ALLOW',
      reason:    policyResult.reason,
      highRisk:  policyResult.highRisk,
      auditId:   auditEntry.id,
      token:     token || null,     // null when no vault token was needed
      payload:   payload || null,
    });
  } catch (err) {
    console.error('[SENTRA] Token Vault error:', err.message);
    return res.status(502).json({
      error:  'Failed to retrieve token from Auth0 Token Vault',
      detail: err.message,
    });
  }
});

// ── GET /api/audit ────────────────────────────────────────────────────────────
/**
 * Query params: sessionId?, intent?, status?
 */
router.get('/audit', (req, res) => {
  const { sessionId, intent, status } = req.query;
  const logs = auditLogger.getLogs({ sessionId, intent, status });
  return res.json({ count: logs.length, logs });
});

// ── POST /api/session/end ─────────────────────────────────────────────────────
router.post('/session/end', (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ error: '`sessionId` is required' });

  const session = driftDetector.getSession(sessionId);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const trace = session.executedActions;
  driftDetector.clearSession(sessionId);

  return res.json({ message: 'Session ended', sessionId, executedActions: trace });
});

module.exports = router;
