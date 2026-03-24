/**
 * auth0Service.js
 * Handles all interactions with Auth0:
 *  - Machine-to-Machine token retrieval (client credentials flow)
 *  - Token Vault: fetching pre-vaulted user tokens for scoped external API access
 *
 * SENTRA never stores raw credentials — tokens are retrieved just-in-time
 * from Auth0 Token Vault and used for a single operation, then discarded.
 */

const axios = require('axios');

const {
  AUTH0_DOMAIN,
  AUTH0_CLIENT_ID,
  AUTH0_CLIENT_SECRET,
  AUTH0_AUDIENCE,
  AUTH0_TOKEN_VAULT_BASE_URL,
} = process.env;

// Cache the M2M token to avoid hammering the Auth0 token endpoint
let _cachedToken = null;
let _tokenExpiresAt = 0;

/**
 * getMachineToken() → string (access_token)
 *
 * Retrieves a machine-to-machine access token using the client credentials flow.
 * Caches the token until it expires.
 */
async function getMachineToken() {
  if (_cachedToken && Date.now() < _tokenExpiresAt) {
    return _cachedToken;
  }

  const response = await axios.post(`https://${AUTH0_DOMAIN}/oauth/token`, {
    grant_type: 'client_credentials',
    client_id: AUTH0_CLIENT_ID,
    client_secret: AUTH0_CLIENT_SECRET,
    audience: AUTH0_AUDIENCE,
  });

  const { access_token, expires_in } = response.data;
  _cachedToken = access_token;
  _tokenExpiresAt = Date.now() + (expires_in - 60) * 1000; // 60s buffer

  return access_token;
}

/**
 * getVaultedToken(userId, connection) → string (access_token)
 *
 * Retrieves a pre-vaulted user token from Auth0 Token Vault.
 * This token is scoped to a specific external service (e.g., Gmail, GitHub)
 * and was stored when the user first granted consent.
 *
 * Auth0 Token Vault ensures:
 *  - The agent never sees the raw refresh token
 *  - Tokens are rotated automatically
 *  - Access can be revoked by the user at any time
 *
 * @param {string} userId      - Auth0 user ID (e.g., "auth0|abc123")
 * @param {string} connection  - Social connection name (e.g., "google-oauth2", "github")
 */
async function getVaultedToken(userId, connection) {
  if (!AUTH0_TOKEN_VAULT_BASE_URL) {
    throw new Error('AUTH0_TOKEN_VAULT_BASE_URL is not configured in .env');
  }

  const machineToken = await getMachineToken();

  const response = await axios.get(
    `${AUTH0_TOKEN_VAULT_BASE_URL}/users/${encodeURIComponent(userId)}/tokens/${connection}`,
    {
      headers: {
        Authorization: `Bearer ${machineToken}`,
        'Content-Type': 'application/json',
      },
    }
  );

  return response.data.access_token;
}

module.exports = { getMachineToken, getVaultedToken };
