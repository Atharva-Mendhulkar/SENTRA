/**
 * intentEngine.js
 * Parses raw user task strings into a structured intent object,
 * and initializes the allowed-action graph from the policy config.
 */

const policies = require('../config/policies.json');

/**
 * Map of natural-language keywords → policy intent keys.
 * Extend this as you add more intents.
 */
const INTENT_KEYWORD_MAP = {
  summarize_emails: ['summarize', 'summary', 'read email', 'read my email', 'summarise'],
  send_email:       ['send email', 'send an email', 'compose email', 'write email'],
  push_github:      ['push', 'commit', 'push code', 'deploy code', 'git push'],
  read_calendar:    ['calendar', 'events', 'schedule', 'upcoming meetings'],
};

/**
 * extractIntent(taskDescription) → { intent, policy } | null
 *
 * Matches the task description against known intent keywords and returns
 * the policy for that intent. Returns null if no intent is matched.
 */
function extractIntent(taskDescription) {
  if (!taskDescription || typeof taskDescription !== 'string') {
    return null;
  }

  const lower = taskDescription.toLowerCase();

  for (const [intentKey, keywords] of Object.entries(INTENT_KEYWORD_MAP)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      const policy = policies[intentKey];
      if (!policy) {
        console.warn(`[IntentEngine] No policy found for intent "${intentKey}"`);
        return null;
      }
      return {
        intent: intentKey,
        description: policy.description,
        allowedActions: policy.allowedActions,
        highRiskActions: policy.highRiskActions,
        blockedActions: policy.blockedActions,
      };
    }
  }

  return null; // unrecognised intent
}

module.exports = { extractIntent };
