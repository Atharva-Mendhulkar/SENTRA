/**
 * policyEngine.js
 * Orchestrates intent alignment checks, drift detection, and high-risk gating.
 * This is the central decision engine called by the execution gateway.
 */

const driftDetector = require('./driftDetector');

const HIGH_RISK_ACTIONS = (process.env.HIGH_RISK_ACTIONS || '')
  .split(',')
  .map((a) => a.trim())
  .filter(Boolean);

const REQUIRE_APPROVAL = process.env.REQUIRE_APPROVAL_FOR_HIGH_RISK === 'true';

/**
 * evaluate(sessionId, action) → PolicyDecision
 *
 * PolicyDecision:
 *  {
 *    decision:  'ALLOW' | 'BLOCK' | 'REQUIRE_APPROVAL',
 *    reason:    string,
 *    drifted:   boolean,
 *    highRisk:  boolean,
 *  }
 */
function evaluate(sessionId, action) {
  // 1. Drift detection
  const { drifted, reason } = driftDetector.detectDrift(sessionId, action);

  if (drifted) {
    return {
      decision: 'BLOCK',
      reason: reason || 'Intent drift detected',
      drifted: true,
      highRisk: false,
    };
  }

  // 2. High-risk check
  const isHighRisk =
    driftDetector.isHighRisk(sessionId, action) ||
    HIGH_RISK_ACTIONS.includes(action);

  if (isHighRisk && REQUIRE_APPROVAL) {
    return {
      decision: 'REQUIRE_APPROVAL',
      reason: `Action "${action}" is classified as high-risk and requires explicit user approval`,
      drifted: false,
      highRisk: true,
    };
  }

  // 3. All checks passed
  return {
    decision: 'ALLOW',
    reason: `Action "${action}" is within the allowed intent graph`,
    drifted: false,
    highRisk: isHighRisk,
  };
}

module.exports = { evaluate };
