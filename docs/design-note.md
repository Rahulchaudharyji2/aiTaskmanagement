# Design Note — Grounded AI Task Manager Assistant

This document answers the 7 architecture and reliability questions for the AI-assisted Full Stack Task Manager.

---

## 1. Five Problems in a Naive AI Workflow

A naive workflow simply sends the user prompt and top-$k$ keyword search results directly to an LLM with unrestricted write access to the store. That breaks down in five critical ways:

1. **Unconfirmed Destructive Actions:** Allowing the LLM to invoke `delete_task` immediately on a natural-language prompt risks irreversible data loss from ambiguous references (e.g., *"clean up the old task"*) or prompt injection.
2. **Duplicate Side Effects on Retries:** Without idempotency handling, double-clicks, client timeouts, or network retries replay `POST /api/assistant/chat` and silently create duplicate tasks.
3. **Unfiltered / Irrelevant Context Injection (Context Pollution):** Always passing the top-$k$ documents regardless of similarity score feeds irrelevant policies into the prompt on off-topic queries, nudging the model into hallucinated citations or incorrect advice.
4. **Ungrounded Answers & Silent Failure Masking:** Without strict grounding instructions and explicit `{ error }` handling from tools, an LLM may fabricate task IDs, invent company policy rules, or claim *"Done! I updated the task"* even when a backend tool call failed.
5. **Tight Coupling & Direct Store Mutation:** Letting tools or prompt handlers mutate `tasksStore.js` directly bypasses service-layer invariants, validation, and auditability, making it impossible to swap in a real database or enforce centralized failure/auth policies later.

---

## 2. Redesigned Architecture

The redesigned workflow separates UI transport, REST API validation, pure-JS TF-IDF retrieval, tool execution (going strictly through `taskService.js`), confirmation gating, and idempotent state management.

```text
+-------------------------------------------------------------------+
|                        React + Vite Frontend                      |
|   Dashboard (TaskCard/Modal/Form)   |   AssistantPanel (Chat UI)  |
|   src/api/taskApi.js                |   src/api/assistantApi.js   |
+------------------+------------------+--------------+--------------+
                   | REST (JSON)                     | POST /api/assistant/chat
                   v                                 | { message, confirm,
+------------------+------------------+              |   pendingActionId,
|            Express API              |              |   idempotencyKey }
|  /api/tasks        /api/assistant   |<-------------+
|  taskRoutes.js     assistantRoutes  |
|  validate.js       assistantCtrl    |
+--------+------------------+---------+
         |                  |
         |                  v
         |      +-----------+----------------------------------+
         |      |              assistantService.js             |
         |      |  1. Idempotency check (idempotencyStore Map) |
         |      |  2. Pending confirmation gate (pendingActions)|
         |      |  3. KB retrieval (threshold >= 0.25)         |
         |      |  4. Gemini @google/genai tool-calling loop   |
         |      |     (strict grounding systemInstruction)     |
         |      |  5. Route label: kb | tool | both | none     |
         |      +---+-------------------------------+----------+
         |          |                               |
         |          v                               v
         |   +------+-------------+      +----------+----------+
         |   | retrievalService.js|      |      tools.js       |
         |   | TF-IDF + Cosine    |      | list/get/create/    |
         |   | (>= 0.25, topK=3)  |      | update/delete_task  |
         |   +------+-------------+      | FORCE_TOOL_FAILURE  |
         |          |                    +----------+----------+
         |          v                               |
         |   +------+-------------+                 | calls ONLY
         |   | knowledgeBase.js   |                 | service layer
         |   | (6 policy docs)    |                 v
         +-->+--------------------+------>+---------+----------+
                                          |   taskService.js   |
                                          | CRUD + filter      |
                                          +---------+----------+
                                                    |
                                                    v
                                          +---------+----------+
                                          |   tasksStore.js    |
                                          | tasks[]            |
                                          | idempotencyStore   |
                                          | pendingActions     |
                                          +--------------------+
```

**Key architectural guarantees:**
- Every tool in `backend/src/services/tools.js` calls `taskService.js` and never imports `tasksStore.js`.
- Every assistant response returns the uniform contract `{ answer, route, evidence, toolCalls, needsConfirmation, pendingActionId }`.
- `AssistantPanel.jsx` inspects `toolCalls` after each turn and automatically triggers a fresh `GET /api/tasks` whenever a non-error, non-pending `create_task`, `update_task`, or `delete_task` completes.

---

## 3. Idempotency Keys & Pending Action State

Two in-memory `Map` structures in `backend/src/data/tasksStore.js` protect write operations:

- **`idempotencyStore` (`Map<string, Response>`):**
  - The frontend generates a unique `idempotencyKey` (`crypto.randomUUID()`) for each user submission and confirmation click.
  - At the start of `handleChat()`, if `idempotencyStore.has(idempotencyKey)` is true, the backend immediately returns a `structuredClone` of the cached response **without** calling Gemini or executing any tool again.
  - Once a chat turn completes, `cacheIfIdempotent()` saves the response under that key. Duplicate requests (retries, double-clicks, proxy replays) never create duplicate tasks or double-fire writes.
  - *Note on deletion confirmation:* The initial delete request (which returns `needsConfirmation: true` and a `pendingActionId`) should use its own `idempotencyKey`, and the follow-up confirmation request (`confirm: true`) should use a new `idempotencyKey` (or none), matching what `AssistantPanel.jsx` sends.

- **`pendingActions` (`Map<string, PendingAction>`):**
  - When Gemini requests `delete_task`, `assistantService.js` intercepts the call **before** touching `taskService.deleteTask`.
  - It stores `{ toolName: 'delete_task', args, evidence, createdAt }` under a new UUID `pendingActionId` and returns `needsConfirmation: true` with that ID.
  - Only a subsequent request with `confirm: true` and the matching `pendingActionId` pops the entry (`pendingActions.delete(pendingActionId)`) and executes `delete_task`.
  - `confirm: false` cancels and removes the pending entry without deleting anything; omitting `confirm` leaves the entry intact and reminds the caller to explicitly confirm or cancel.
  - Replaying an already-consumed `pendingActionId` safely reports that no matching pending action exists.

In production, both Maps would move to a shared store (e.g., Redis or Postgres unique constraints) with TTL expiration (e.g., 24h for idempotency keys, 5–15m for pending confirmations) and user/tenant scoping.

---

## 4. Filtering Irrelevant Retrieved Docs with Thresholds

The knowledge base has only 6 short policy documents. Passing the top 3 documents unconditionally would attach unrelated policies to queries like *"List all tasks"* or *"What's the weather in Tokyo?"*, wasting tokens and encouraging spurious citations.

`searchKnowledgeBase(query, topK = 3, threshold = 0.25)` solves this with two gates:
1. **Cosine Similarity Threshold (`>= 0.25`):** Out-of-vocabulary query terms are retained in the query vector norm using a default smooth IDF (`Math.log((N + 1) / 1) + 1`), so off-topic queries score `0.00` and broad single-keyword overlaps stay below `0.25` (e.g., `"task sprint"` scores `0.22`, `"how to manage work"` scores `0.06`). Genuine policy queries clear `0.25` comfortably (`0.43–0.73`).
2. **Explicit `route` Classification & Grounded Prompting:** When zero docs clear `0.25`, `evidence` is `[]`, the prompt explicitly states `Retrieved Knowledge Base snippets: None matched above threshold.`, and `route` is labeled `tool` (if a tool ran) or `none` (if neither KB nor tools matched). The UI surfaces both the `route` badge and per-doc similarity scores so users can inspect why each snippet was included.

---

## 5. Timeouts, Retries, Backoff, and Non-Retrying Writes

**Currently implemented:**
- The Axios client (`frontend/src/api/client.js`) enforces a `30000 ms` request timeout.
- The Gemini tool-calling loop caps iterations at `MAX_TOOL_ITERATIONS = 5` to prevent runaway loops.
- `FORCE_TOOL_FAILURE=true` returns `{ error: 'Simulated tool failure' }` deterministically without mutating state or falsely reporting success.
- Idempotency keys protect write requests (`create_task`, confirmed `delete_task`) from accidental duplicate execution.

**Production policy (recommended hardening):**
- **Timeouts:** Set explicit per-hop budgets (e.g., `5s` DB/tool calls, `15s` LLM inference, `20s` end-to-end API gateway timeout) using `AbortController` so hung upstreams release worker threads promptly.
- **Retries with Exponential Backoff + Jitter:** Retry **only** transient errors (`429`, `502`, `503`, `504`, network resets) on **idempotent reads** (`GET /api/tasks`, `list_tasks`, `get_task`, KB lookups) and LLM calls—e.g., up to 3 attempts with `base * 2^attempt + random_jitter` (respecting `Retry-After` headers).
- **Non-Retrying Writes by Default:** Never blindly auto-retry non-idempotent mutations (`POST`, `DELETE`) on timeout, because the upstream may have already committed before the response dropped. Only retry a write when the caller attaches an `idempotencyKey` verified against a durable store with atomic compare-and-set. For user-facing failures (`FORCE_TOOL_FAILURE` or real `5xx`), surface the error transparently and let the user retry safely with the same idempotency key.

---

## 6. Production Logging & Monitoring

To operate this assistant safely in production, instrument structured JSON logs (e.g., Pino/OpenTelemetry) with a per-request `traceId` spanning the API route, retrieval call, Gemini turn, and tool calls:

- **Key Telemetry Fields:** `traceId`, `userId`, `route` (`kb|tool|both|none`), `idempotencyHit` (`true|false`), `kbDocIds` + `kbScores`, `toolName`, `toolLatencyMs`, `toolError`, `needsConfirmation`, `modelName`, `promptTokens`/`outputTokens`, and `totalLatencyMs`.
- **PII & Secret Redaction:** Never log `GEMINI_API_KEY`, auth headers, or raw sensitive task descriptions in plaintext; hash or redact PII and truncate prompts when retaining audit samples.
- **Alerts & Dashboards:**
  - *Error & Tool Reliability:* Alert on sustained tool error rates (>1%), Gemini `429`/`5xx` spikes, or timeout breaches.
  - *Retrieval Quality:* Track `% of queries returning route = 'none'` and mean top-1 cosine score over time to detect vocabulary drift or missing policy docs.
  - *Safety Signals:* Track `delete_task` confirmation-to-cancellation ratio, expired/replayed `pendingActionId` attempts, and `idempotencyStore` hit rate (sudden spikes indicate client retry storms).
  - *Cost & Latency:* Monitor p50/p95/p99 end-to-end latency and token usage per turn.

---

## 7. Exact System Instruction Used

The following string is copied verbatim from `backend/src/services/assistantService.js`:

```text
You are the Task Manager AI Assistant.

STRICT GROUNDING RULES:
1. Answer ONLY using the retrieved Knowledge Base (KB) documents provided in the conversation and the actual outputs returned by task tools in this turn.
2. NEVER invent, assume, or extrapolate task details, IDs, policies, dates, owners, or external facts.
3. If the provided KB documents and tool results do not contain enough information to answer or verify a claim, state clearly that you cannot verify it from the available knowledge base and task tools.
4. When the user asks to view, search, create, update, or delete tasks, call the appropriate tool (list_tasks, get_task, create_task, update_task, delete_task). If the user refers to a task by shorthand number or title (e.g., "task 1") and you do not know its exact ID, call list_tasks first to confirm the exact id before calling get_task, update_task, or delete_task. Calling delete_task does NOT delete immediately—it triggers the system's explicit confirmation prompt, so invoke delete_task whenever the user requests deleting a specific existing task.
5. If any tool returns an { error } object, report the error clearly and NEVER claim the operation succeeded.
6. When creating tasks with create_task, set createdBy to "ai-assistant" and follow any relevant policy from the KB documents.
7. Be concise, accurate, and cite policy titles when answering from KB documents.
```
