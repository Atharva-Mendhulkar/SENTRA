<div align="center">

<h1>SENTRA</h1>
<h3>Secure Enforcement of Task Reasoning for Agents</h3>

<p>
  <strong>Runtime intent-aware enforcement layer for AI agents — powered by Auth0 Token Vault</strong>
</p>

<p>
  <a href="#-architecture">Architecture</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-api-reference">API Reference</a> ·
  <a href="#-how-it-works">How It Works</a> ·
  <a href="#-demo">Demo</a>
</p>

<br/>

> **Built for the Auth0 "Authorized to Act" Hackathon.**  
> SENTRA sits between AI agents and external APIs, ensuring every action is aligned with the user's original intent — not just their OAuth permissions.

</div>

---

## The Problem

Modern identity platforms like Auth0 ensure *who* an agent is and *what* it can access. But no system ensures *how* that access is used.

```
OAuth scope: gmail.modify
            ↓
Allows: read, delete, send, forward — all equally "permitted"
```

An agent with `gmail.modify` could **send emails to strangers**, **delete your inbox**, or **forward data externally** — all while being technically "authorized."

**Permission ≠ Intent.**

---

## The Solution

SENTRA intercepts every agent action at runtime and validates it against the user's **original intent**, not just their OAuth scopes.

```
User: "Summarize my emails"

Step 1 — read_email     ✅ ALLOWED   (in intent graph)
Step 2 — summarize      ✅ ALLOWED   (in intent graph)
Step 3 — upload_external ❌ BLOCKED  (intent drift detected)
```

---

## Architecture

```
User
 │
 ▼
AI Agent (Python / LLM)
 │  generates actions
 ▼
┌─────────────────────────────────────────────────────┐
│               SENTRA  (Node.js / Express)            │
│                                                      │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────┐  │
│  │ IntentEngine│  │DriftDetector │  │PolicyEngine│  │
│  └──────┬──────┘  └──────┬───────┘  └─────┬──────┘  │
│         └────────────────┴────────────────┘          │
│                          │                           │
│               ┌──────────▼──────────┐                │
│               │   Execution Gateway  │                │
│               └──────────┬──────────┘                │
│                          │                           │
│               ┌──────────▼──────────┐                │
│               │    Audit Logger      │                │
│               └─────────────────────┘                │
└─────────────────────────┬───────────────────────────┘
                          │ scoped token
                          ▼
               Auth0 Token Vault
                          │
                          ▼
          External APIs (Gmail / GitHub / Slack)
```

### Components

| Module | File | Responsibility |
|---|---|---|
| **Intent Engine** | `src/intentEngine.js` | Parses task → structured intent + allowed action graph |
| **Drift Detector** | `src/driftDetector.js` | Tracks action sequence, detects deviation from intent |
| **Policy Engine** | `src/policyEngine.js` | ALLOW / BLOCK / REQUIRE_APPROVAL decision |
| **Auth0 Service** | `src/auth0Service.js` | M2M tokens + Token Vault retrieval |
| **Audit Logger** | `src/auditLogger.js` | Immutable log of every decision |
| **Agent Routes** | `src/routes/agentRoutes.js` | REST API for agent ↔ SENTRA communication |

---

## Quick Start

### Prerequisites

- Node.js ≥ 18
- Python ≥ 3.10
- An [Auth0](https://auth0.com) account with a **Machine-to-Machine application** and **Token Vault** enabled

### 1. Clone the repo

```bash
git clone https://github.com/your-username/sentra.git
cd sentra
```

### 2. Configure environment

```bash
cp .env.example backend/.env
```

Open `backend/.env` and fill in your Auth0 credentials:

```env
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_CLIENT_ID=your-client-id
AUTH0_CLIENT_SECRET=your-client-secret
AUTH0_AUDIENCE=https://your-api-audience
AUTH0_TOKEN_VAULT_BASE_URL=https://your-tenant.auth0.com/api/v2/token-vault
```

### 3. Start the backend

```bash
cd backend
npm install
npm run dev          # uses nodemon for hot-reload
```

Server starts at **http://localhost:3000**

```
✅  SENTRA backend running on http://localhost:3000
```

### 4. Run the demo agent

```bash
cd agent
pip install -r requirements.txt

# Default demo: "summarize my emails" — includes a drift action to show blocking
python agent.py --task "summarize my emails" --agent-id demo-agent-01

# Other demos
python agent.py --task "send email"  --agent-id email-agent
python agent.py --task "push code"   --agent-id github-agent

# With Auth0 Token Vault (requires a real Auth0 user with a vaulted token)
python agent.py --task "summarize my emails" \
                --agent-id demo-agent-01     \
                --user-id auth0|abc123
```

### Expected output

```
============================================================
  SENTRA Demo Agent
  Task   : summarize my emails
  Agent  : demo-agent-01
============================================================

[1/3] Starting SENTRA session...
  ✅ Session: f47ac10b-...
  Intent  : summarize_emails
  Allowed : ['list_emails', 'read_email', 'extract_text', 'summarize']

[2/3] Executing actions through SENTRA enforcement layer...
  ✅ [ALLOW] list_emails
       → Action "list_emails" is within the allowed intent graph
  ✅ [ALLOW] read_email
       → Action "read_email" is within the allowed intent graph
  ✅ [ALLOW] extract_text
       → Action "extract_text" is within the allowed intent graph
  ✅ [ALLOW] summarize
       → Action "summarize" is within the allowed intent graph
  ❌ [BLOCK] upload_external
       → Action "upload_external" is not part of the allowed action graph for intent "summarize_emails"

  ⛔ Agent halted — intent drift detected. Remaining actions cancelled.

[3/3] Closing session and retrieving audit log...
```

---

## 📡 API Reference

### `POST /api/session/start`
Register a task and open an enforcement session.

**Request**
```json
{
  "taskDescription": "summarize my emails",
  "agentId": "email-agent-01",
  "userId": "auth0|abc123"
}
```

**Response `201`**
```json
{
  "sessionId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "intent": "summarize_emails",
  "description": "Read and summarise emails — no mutations allowed.",
  "allowedActions": ["list_emails", "read_email", "extract_text", "summarize"],
  "highRiskActions": []
}
```

---

### `POST /api/action/request`
Evaluate an agent action against the policy engine.

**Request**
```json
{
  "sessionId": "f47ac10b-...",
  "agentId": "email-agent-01",
  "action": "upload_external",
  "userId": "auth0|abc123",
  "connection": "google-oauth2"
}
```

**Response `403` (BLOCK)**
```json
{
  "decision": "BLOCK",
  "reason": "Action \"upload_external\" is not part of the allowed action graph for intent \"summarize_emails\"",
  "drifted": true,
  "highRisk": false,
  "auditId": "3e4a..."
}
```

**Response `200` (ALLOW)**
```json
{
  "decision": "ALLOW",
  "reason": "Action \"read_email\" is within the allowed intent graph",
  "highRisk": false,
  "auditId": "1a2b...",
  "token": "<vaulted-access-token>"
}
```

**Response `202` (REQUIRE_APPROVAL)**
```json
{
  "decision": "REQUIRE_APPROVAL",
  "reason": "Action \"send_email\" is classified as high-risk and requires explicit user approval",
  "highRisk": true,
  "auditId": "5f6c..."
}
```

---

### `GET /api/audit`
Retrieve the enforcement audit log.

**Query params:** `sessionId`, `intent`, `status`

**Response**
```json
{
  "count": 5,
  "logs": [
    {
      "id": "...",
      "sessionId": "f47ac10b-...",
      "agentId": "email-agent-01",
      "intent": "summarize_emails",
      "action": "upload_external",
      "status": "blocked",
      "decision": "BLOCK",
      "reason": "...",
      "drifted": true,
      "highRisk": false,
      "timestamp": 1711234567890
    }
  ]
}
```

---

### `POST /api/session/end`
Close a session and get the full execution trace.

**Request:** `{ "sessionId": "..." }`

---

## How It Works

### 1. Intent Capture
When an agent starts a task, SENTRA parses the natural-language description (`"summarize my emails"`) into a structured **intent context** — including an explicit list of allowed actions and blocked actions — loaded from `config/policies.json`.

### 2. Drift Detection
Every proposed action is checked against the allowed action graph for the session's intent. If the action is not on the list — regardless of OAuth permissions — it is flagged as **intent drift**.

### 3. Token Vault Integration
For allowed actions, SENTRA calls Auth0 Token Vault to retrieve the user's pre-vaulted access token for the target service (e.g., Gmail). The token is used for one operation and never stored. The agent never sees raw credentials.

```
Agent → SENTRA → Auth0 Token Vault → scoped token → Gmail API
```

### 4. Audit Trail
Every decision (ALLOW / BLOCK / REQUIRE_APPROVAL) is logged with full context: session, intent, action, reason, and timestamp.

---

## Policy Configuration

Edit `backend/config/policies.json` to define what each intent is allowed to do:

```json
{
  "summarize_emails": {
    "description": "Read and summarise emails — no mutations allowed.",
    "allowedActions": ["read_email", "list_emails", "extract_text", "summarize"],
    "highRiskActions": [],
    "blockedActions": ["send_email", "delete_email", "upload_external"]
  }
}
```

---

## Project Structure

```
sentra/
├── backend/                    # Node.js enforcement server
│   ├── server.js               # Express entry point
│   ├── package.json
│   ├── .env.example
│   ├── config/
│   │   └── policies.json       # Intent → allowed actions map
│   └── src/
│       ├── intentEngine.js     # Natural language → structured intent
│       ├── driftDetector.js    # Session tracking + drift detection
│       ├── policyEngine.js     # ALLOW / BLOCK / REQUIRE_APPROVAL
│       ├── auth0Service.js     # M2M token + Token Vault
│       ├── auditLogger.js      # Immutable decision log
│       └── routes/
│           └── agentRoutes.js  # REST API
├── agent/                      # Python demo agent
│   ├── agent.py
│   └── requirements.txt
├── .gitignore
└── README.md
```

---

## Auth0 Setup

1. Create a **Machine-to-Machine application** in Auth0
2. Authorize it against your API audience
3. Enable **Token Vault** for the social connections you want (Gmail / GitHub)
4. Have users authenticate once to grant consent — tokens are then stored in the vault
5. Fill in `backend/.env` with your credentials

---

## Roadmap

- [ ] React audit dashboard (live log viewer)
- [ ] Persistent audit log (PostgreSQL / MongoDB)
- [ ] Step-up authentication for high-risk actions
- [ ] Webhook support for external approval flows
- [ ] LLM-powered intent extraction (replace keyword matching)
- [ ] Docker Compose setup for one-command local dev

---

## Built With

- [Auth0 Token Vault](https://auth0.com/docs/secure/tokens/token-vault) — secure, vaulted token management
- [Express.js](https://expressjs.com) — lightweight Node.js backend
- [Python](https://python.org) — demo agent layer

---

## License

MIT
