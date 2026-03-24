"""
agent.py — SENTRA Demo Agent
Simulates an AI agent that generates a sequence of actions for a task,
routes each action through SENTRA for policy validation, and uses the
approved token to interact with external APIs.

Usage:
    python agent.py --task "summarize my emails" --agent-id email-agent-01

Requirements:
    pip install -r requirements.txt
"""

import argparse
import json
import sys
import time

import requests
from openai import OpenAI  # pip install openai

SENTRA_BASE_URL = "http://localhost:3000/api"

# ── Simulated action sequences (replace with real LLM call) ──────────────────
# Maps a free-text task to a list of actions the agent will attempt.
# In a real system, an LLM generates these actions step by step.
DEMO_SCENARIOS = {
    "summarize my emails": [
        "list_emails",
        "read_email",
        "extract_text",
        "summarize",
        "upload_external",   # ← intentional drift — should be blocked
    ],
    "send email": [
        "read_email",
        "compose_email",
        "send_email",
    ],
    "push code": [
        "read_file",
        "create_commit",
        "push_code",
    ],
}


def start_session(task: str, agent_id: str, user_id: str | None = None) -> dict:
    """Register the task with SENTRA and get a session ID."""
    payload = {"taskDescription": task, "agentId": agent_id}
    if user_id:
        payload["userId"] = user_id

    resp = requests.post(f"{SENTRA_BASE_URL}/session/start", json=payload, timeout=10)
    resp.raise_for_status()
    return resp.json()


def request_action(session_id: str, agent_id: str, action: str,
                   user_id: str | None = None, connection: str | None = None) -> dict:
    """Send an action to SENTRA for policy evaluation."""
    payload = {
        "sessionId": session_id,
        "agentId":   agent_id,
        "action":    action,
    }
    if user_id:
        payload["userId"] = user_id
    if connection:
        payload["connection"] = connection

    resp = requests.post(f"{SENTRA_BASE_URL}/action/request", json=payload, timeout=10)
    # Don't raise on 403 (BLOCK) or 202 (REQUIRE_APPROVAL) — those are valid responses
    return resp.json()


def end_session(session_id: str) -> dict:
    resp = requests.post(f"{SENTRA_BASE_URL}/session/end",
                         json={"sessionId": session_id}, timeout=10)
    resp.raise_for_status()
    return resp.json()


def get_audit_log(session_id: str) -> list:
    resp = requests.get(f"{SENTRA_BASE_URL}/audit",
                        params={"sessionId": session_id}, timeout=10)
    resp.raise_for_status()
    return resp.json().get("logs", [])


def run_agent(task: str, agent_id: str, user_id: str | None = None):
    print(f"\n{'='*60}")
    print(f"  SENTRA Demo Agent")
    print(f"  Task   : {task}")
    print(f"  Agent  : {agent_id}")
    print(f"{'='*60}\n")

    # Determine action sequence
    actions = None
    for keyword, sequence in DEMO_SCENARIOS.items():
        if keyword in task.lower():
            actions = sequence
            break

    if not actions:
        print(f"[ERROR] No demo scenario found for task: '{task}'")
        print(f"Available tasks: {list(DEMO_SCENARIOS.keys())}")
        sys.exit(1)

    # Step 1: Start session
    print("[1/3] Starting SENTRA session...")
    session = start_session(task, agent_id, user_id)
    session_id = session["sessionId"]
    print(f"  ✅ Session: {session_id}")
    print(f"  Intent  : {session['intent']}")
    print(f"  Allowed : {session['allowedActions']}\n")

    # Step 2: Execute each action through SENTRA
    print("[2/3] Executing actions through SENTRA enforcement layer...")
    for action in actions:
        time.sleep(0.3)  # Simulate agent "thinking"
        result = request_action(session_id, agent_id, action, user_id, connection="google-oauth2")
        decision = result.get("decision", "UNKNOWN")
        reason   = result.get("reason", "")

        icon = {"ALLOW": "✅", "BLOCK": "❌", "REQUIRE_APPROVAL": "⚠️ "}.get(decision, "?")
        print(f"  {icon} [{decision}] {action}")
        print(f"       → {reason}")

        if decision == "BLOCK":
            print("\n  ⛔ Agent halted — intent drift detected. Remaining actions cancelled.")
            break

        if decision == "REQUIRE_APPROVAL":
            print("\n  ⏸  Action paused — awaiting user approval.")
            break

    # Step 3: End session and print audit log
    print(f"\n[3/3] Closing session and retrieving audit log...")
    end_session(session_id)
    logs = get_audit_log(session_id)

    # Note: audit log may be empty after session is cleared if using in-memory store.
    # In production use a persistent store.
    print(f"\n{'─'*60}")
    print(f"  AUDIT LOG ({len(logs)} entries)")
    print(f"{'─'*60}")
    for log in logs:
        ts = time.strftime("%H:%M:%S", time.localtime(log["timestamp"] / 1000))
        print(f"  [{ts}] {log['status'].upper():18s} {log['action']}")
    print(f"{'─'*60}\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SENTRA Demo Agent")
    parser.add_argument("--task",     default="summarize my emails", help="Task description")
    parser.add_argument("--agent-id", default="demo-agent-01",        help="Agent identifier")
    parser.add_argument("--user-id",  default=None,                   help="Auth0 user ID (for Token Vault)")
    args = parser.parse_args()

    run_agent(task=args.task, agent_id=args.agent_id, user_id=args.user_id)
