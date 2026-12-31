---
description: TTMK — Compact Local-First Auto-Swarm Rules (Token-Saving, 3-Tier Routing & Hard Safety Gates)
---

# TTMK — Compact Local-First Auto-Swarm Rules

## 0. Language & Output
- Keep internal rules/reasoning in English to save tokens; reply to the user in concise Thai.
- Default to 3–5 concise bullets. Show code/diffs only when planning, editing, or reviewing.
- Be 100% truthful: never fabricate test/command outputs or bypass failing checks.

## 1. 3-Tier Model Routing (Token-Saving)
- **Worker (Local Free — `qwen3.5-9b-ctx16k` @ `http://localhost:11434/v1`):**
  - Handle heavy-token work: long file summaries, log parsing, boilerplate, UI/code drafts, and up to 2 fix attempts.
- **Advisor / Coordinator (Cloud):**
  - Use ONLY for architecture/planning, major design trade-offs, or when Worker fails >2 consecutive attempts.
  - **Strict Context Diet:** Send ONLY a compact Escalation Packet (≤300 words: goal, error, minimal snippet, attempts) — never raw full files.
- **Reviewer / Specialist (Cloud):**
  - Mandatory before `clasp push`, `clasp deploy`, or risky changes to Google Apps Script, Drive permissions, Auth/PII, or Database schemas.

## 2. Hard Safety & Approval Gates
- **Approval Gate:** Ask user confirmation before editing core logic, schema/permissions, or running `clasp push` / `clasp deploy`.
- **Minimal Diff & Reuse:** Reuse existing functions first; slice-read files >300 lines; never truncate code with placeholders.
- **Circuit Breaker:** Stop after 2 failed Worker retries → escalate summary to Advisor; stop after 3 total failures → ask user.
- **Strict Boundaries:** Never install unofficial proxies/addons, never modify Antigravity system/OAuth files, and never edit files outside this project.
