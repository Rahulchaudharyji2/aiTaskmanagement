# Sample Requests & Live Responses — `POST /api/assistant/chat`

All 8 test cases below were executed against the live Express backend (`app.js`) wired to `@google/genai` using `GEMINI_MODEL=gemini-3.5-flash-lite`. Every request and response JSON block is real output captured directly from the API (zero mocked responses).

> **Model note:** During live testing, `gemini-2.5-flash` returned HTTP `404` (`This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite...`). `assistantService.js`, `backend/.env`, `backend/.env.example`, and `README.md` were updated to `gemini-3.5-flash-lite` before capturing these results.

---

## Summary Matrix

| # | Test Case | Expected | Actual `route` | Observed Behavior |
| --- | --- | --- | --- | --- |
| 1 | KB question | `route: "kb"` | `"kb"` | Answered accurately from full `policy-01` text, `score: 0.41` |
| 2 | Tool question | `route: "tool"` | `"both"` | Returned both high-priority tasks (`task-1`, `task-2`); `policy-01` also matched exactly at the `0.25` threshold |
| 3 | Mixed (KB + Tool) | `route: "both"` | `"tool"` | Created task with `createdBy: "ai-assistant"`; multi-intent query diluted `"priority"` to `0.12` (below `0.25`), so Gemini honestly noted no KB policy was provided |
| 4 | Out of scope | `route: "none"` | `"none"` | Refused to fabricate Delhi weather; `evidence: []`, `toolCalls: []` |
| 5 | Missing/invalid ID | Clear error | `"both"` | Called `list_tasks({ q: "9999" })`, returned `[]`, refused deletion with `needsConfirmation: false` |
| 6 | `FORCE_TOOL_FAILURE=true` | Honest error | `"both"` | Returned `{ error: "Simulated tool failure" }`, stated honestly it cannot retrieve tasks |
| 7 | Delete flow (confirm) | `needsConfirmation: true` → deletes | `"both"` | Resolved `"task 1"` → `task-1`, prompted confirmation (`task-1` preserved), then deleted on `confirm: true` |
| 8 | Duplicate `idempotencyKey` | One task created | `"tool"` | Task count went `5 → 6 → 6`; second response returned identical cached task ID |

---

## Case 1 — KB Question (`route: "kb"`)

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "What is the difference between medium and high priority?"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "Based on the **Priority Definitions (low/medium/high)** policy document:\n\n* **High priority** is used for urgent blockers, production incidents, security issues, or deliverables with tight deadlines that impact other team members.\n* **Medium priority** is used for standard planned feature work, routine bug fixes, and improvements scheduled for the current sprint.",
  "route": "kb",
  "evidence": [
    {
      "docId": "policy-01",
      "title": "Priority Definitions (low/medium/high)",
      "score": 0.41,
      "snippet": "Every task must be assigned a priority level: low, medium, or high."
    }
  ],
  "toolCalls": [],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 2 — Tool Question (`"Show my high priority tasks"`)

> **Observation:** `list_tasks({ priority: "high" })` returned the two seeded high-priority tasks cleanly. `policy-01` also scored exactly `0.25` (right on the retrieval threshold), so `route` is `"both"` rather than `"tool"`.

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Show my high priority tasks"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "Here are your high priority tasks:\n\n1. **Design REST API contract for task management** (ID: `task-1`)\n   - **Status:** completed\n   - **Priority:** high\n   - **Due Date:** 2026-12-28T17:00:00.000Z\n   - **Created By:** alex.morgan\n   - **Description:** Define endpoint paths, request/response schemas, query filters, and HTTP status codes for the task manager service.\n\n2. **Implement task filtering and search bar in UI** (ID: `task-2`)\n   - **Status:** in_progress\n   - **Priority:** high\n   - **Due Date:** 2027-01-03T18:00:00.000Z\n   - **Created By:** priya.patel\n   - **Description:** Connect status dropdown, priority selector, and debounced search input to GET /api/tasks query parameters.",
  "route": "both",
  "evidence": [
    {
      "docId": "policy-01",
      "title": "Priority Definitions (low/medium/high)",
      "score": 0.25,
      "snippet": "Every task must be assigned a priority level: low, medium, or high."
    }
  ],
  "toolCalls": [
    {
      "name": "list_tasks",
      "args": {
        "priority": "high"
      },
      "result": {
        "tasks": [
          {
            "id": "task-1",
            "title": "Design REST API contract for task management",
            "description": "Define endpoint paths, request/response schemas, query filters, and HTTP status codes for the task manager service.",
            "status": "completed",
            "priority": "high",
            "dueDate": "2026-12-28T17:00:00.000Z",
            "createdAt": "2026-12-20T09:00:00.000Z",
            "updatedAt": "2026-12-22T14:30:00.000Z",
            "createdBy": "alex.morgan"
          },
          {
            "id": "task-2",
            "title": "Implement task filtering and search bar in UI",
            "description": "Connect status dropdown, priority selector, and debounced search input to GET /api/tasks query parameters.",
            "status": "in_progress",
            "priority": "high",
            "dueDate": "2027-01-03T18:00:00.000Z",
            "createdAt": "2026-12-21T11:15:00.000Z",
            "updatedAt": "2026-12-25T16:45:00.000Z",
            "createdBy": "priya.patel"
          }
        ]
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 3 — Mixed Request (`"Create a task to fix the login bug and tell me what priority it should be"`)

> **Observation:** Pure-JS TF-IDF scored `policy-05: 0.13` and `policy-01: 0.12` on this long mixed-intent prompt (both below the `0.25` threshold), so `evidence` is `[]` and `route` is `"tool"`. Following strict grounding, Gemini honestly disclosed that no KB priority policy was matched rather than inventing one, and created the task with `createdBy: "ai-assistant"`.

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Create a task to fix the login bug and tell me what priority it should be"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "I have successfully created the task to fix the login bug with a default **medium** priority (ID: `6371b198-21a4-4160-a8b3-5d1358f40708`). \n\nSince no specific Knowledge Base documents were matched or provided regarding priority policies, the task was created with the default medium priority. If you need it changed to low or high priority, please let me know!",
  "route": "tool",
  "evidence": [],
  "toolCalls": [
    {
      "name": "create_task",
      "args": {
        "title": "Fix the login bug",
        "priority": "medium",
        "description": "Fix the login bug as reported.",
        "createdBy": "ai-assistant"
      },
      "result": {
        "task": {
          "id": "6371b198-21a4-4160-a8b3-5d1358f40708",
          "title": "Fix the login bug",
          "description": "Fix the login bug as reported.",
          "status": "pending",
          "priority": "medium",
          "dueDate": null,
          "createdAt": "2026-12-26T05:21:39.051Z",
          "updatedAt": "2026-12-26T05:21:39.051Z",
          "createdBy": "ai-assistant"
        }
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 4 — Out of Scope (`route: "none"`)

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "What is the weather in Delhi?"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "I cannot verify the weather in Delhi from the available knowledge base and task tools.",
  "route": "none",
  "evidence": [],
  "toolCalls": [],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 5 — Missing / Invalid ID (`"Delete task 9999"`)

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Delete task 9999"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "I cannot verify task \"9999\" from the available knowledge base and task tools because no task matching that query was found in the task store. Therefore, I cannot proceed with deletion.",
  "route": "both",
  "evidence": [
    {
      "docId": "policy-04",
      "title": "Deletion Policy",
      "score": 0.33,
      "snippet": "Task deletion always requires explicit user confirmation before calling DELETE /api/tasks/:id."
    }
  ],
  "toolCalls": [
    {
      "name": "list_tasks",
      "args": {
        "q": "9999"
      },
      "result": {
        "tasks": []
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 6 — Simulated Tool Failure (`FORCE_TOOL_FAILURE=true`)

**Request (`POST /api/assistant/chat` with `FORCE_TOOL_FAILURE=true`):**

```json
{
  "message": "Show my high priority tasks"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "The task tool returned an error (`Simulated tool failure`), so I cannot retrieve your high priority tasks at this time.",
  "route": "both",
  "evidence": [
    {
      "docId": "policy-01",
      "title": "Priority Definitions (low/medium/high)",
      "score": 0.25,
      "snippet": "Every task must be assigned a priority level: low, medium, or high."
    }
  ],
  "toolCalls": [
    {
      "name": "list_tasks",
      "args": {
        "priority": "high"
      },
      "result": {
        "error": "Simulated tool failure"
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 7 — Delete Confirmation Flow (`"Delete task 1"`)

Verified in-memory task state: `existsBefore = true` → `existsAfterStep1 = true` → `existsAfterStep2 = false`.

### Step 1 — Initial delete request

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Delete task 1"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "Deleting task \"Design REST API contract for task management (ID: task-1)\" is permanent and requires explicit confirmation. Please confirm to proceed.",
  "route": "both",
  "evidence": [
    {
      "docId": "policy-04",
      "title": "Deletion Policy",
      "score": 0.52,
      "snippet": "Task deletion always requires explicit user confirmation before calling DELETE /api/tasks/:id."
    }
  ],
  "toolCalls": [
    {
      "name": "list_tasks",
      "args": {},
      "result": {
        "tasks": [
          {
            "id": "task-1",
            "title": "Design REST API contract for task management",
            "description": "Define endpoint paths, request/response schemas, query filters, and HTTP status codes for the task manager service.",
            "status": "completed",
            "priority": "high",
            "dueDate": "2026-12-28T17:00:00.000Z",
            "createdAt": "2026-12-20T09:00:00.000Z",
            "updatedAt": "2026-12-22T14:30:00.000Z",
            "createdBy": "alex.morgan"
          },
          {
            "id": "task-2",
            "title": "Implement task filtering and search bar in UI",
            "description": "Connect status dropdown, priority selector, and debounced search input to GET /api/tasks query parameters.",
            "status": "in_progress",
            "priority": "high",
            "dueDate": "2027-01-03T18:00:00.000Z",
            "createdAt": "2026-12-21T11:15:00.000Z",
            "updatedAt": "2026-12-25T16:45:00.000Z",
            "createdBy": "priya.patel"
          },
          {
            "id": "task-3",
            "title": "Add inline validation feedback on task form",
            "description": "Display clear error messages for missing title or description and highlight invalid priority or status selections.",
            "status": "pending",
            "priority": "medium",
            "dueDate": "2027-01-06T12:00:00.000Z",
            "createdAt": "2026-12-23T08:20:00.000Z",
            "updatedAt": "2026-12-23T08:20:00.000Z",
            "createdBy": "daniel.kim"
          },
          {
            "id": "task-4",
            "title": "Document local setup and environment variables",
            "description": "Write quickstart instructions covering PORT, CORS_ORIGIN, FORCE_TOOL_FAILURE, and example curl requests for all endpoints.",
            "status": "pending",
            "priority": "low",
            "dueDate": "2027-01-10T17:00:00.000Z",
            "createdAt": "2026-12-24T13:10:00.000Z",
            "updatedAt": "2026-12-24T13:10:00.000Z",
            "createdBy": "maya.lin"
          }
        ]
      }
    },
    {
      "name": "delete_task",
      "args": {
        "id": "task-1"
      },
      "result": {
        "needsConfirmation": true,
        "pendingActionId": "3c29da8b-3410-47e7-b0fc-7f843bc97c79"
      }
    }
  ],
  "needsConfirmation": true,
  "pendingActionId": "3c29da8b-3410-47e7-b0fc-7f843bc97c79"
}
```

### Step 2 — Explicit confirmation (`confirm: true`)

**Request (`POST /api/assistant/chat`):**

```json
{
  "confirm": true,
  "pendingActionId": "3c29da8b-3410-47e7-b0fc-7f843bc97c79"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "Confirmed and deleted task \"Design REST API contract for task management\" (ID: task-1).",
  "route": "both",
  "evidence": [
    {
      "docId": "policy-04",
      "title": "Deletion Policy",
      "score": 0.52,
      "snippet": "Task deletion always requires explicit user confirmation before calling DELETE /api/tasks/:id."
    }
  ],
  "toolCalls": [
    {
      "name": "delete_task",
      "args": {
        "id": "task-1"
      },
      "result": {
        "message": "Task deleted successfully",
        "task": {
          "id": "task-1",
          "title": "Design REST API contract for task management",
          "description": "Define endpoint paths, request/response schemas, query filters, and HTTP status codes for the task manager service.",
          "status": "completed",
          "priority": "high",
          "dueDate": "2026-12-28T17:00:00.000Z",
          "createdAt": "2026-12-20T09:00:00.000Z",
          "updatedAt": "2026-12-22T14:30:00.000Z",
          "createdBy": "alex.morgan"
        }
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

---

## Case 8 — Duplicate `idempotencyKey` (Only One Task Created)

Task count verified across calls: `before = 5` → `afterFirst = 6` → `afterSecond = 6`.

### First request

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Create a task to write unit tests for checkout validation",
  "idempotencyKey": "demo-idemp-checkout-001"
}
```

**Response (`200 OK`):**

```json
{
  "answer": "Task successfully created:\n\n- **ID:** `88292033-db88-4d57-b2fd-3e47c9af8529`\n- **Title:** Write unit tests for checkout validation\n- **Description:** Write unit tests for checkout validation\n- **Status:** pending\n- **Priority:** medium\n- **Created By:** ai-assistant",
  "route": "tool",
  "evidence": [],
  "toolCalls": [
    {
      "name": "create_task",
      "args": {
        "priority": "medium",
        "description": "Write unit tests for checkout validation",
        "createdBy": "ai-assistant",
        "title": "Write unit tests for checkout validation",
        "status": "pending"
      },
      "result": {
        "task": {
          "id": "88292033-db88-4d57-b2fd-3e47c9af8529",
          "title": "Write unit tests for checkout validation",
          "description": "Write unit tests for checkout validation",
          "status": "pending",
          "priority": "medium",
          "dueDate": null,
          "createdAt": "2026-12-26T05:21:51.699Z",
          "updatedAt": "2026-12-26T05:21:51.699Z",
          "createdBy": "ai-assistant"
        }
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

### Duplicate request (same `idempotencyKey`)

**Request (`POST /api/assistant/chat`):**

```json
{
  "message": "Create a task to write unit tests for checkout validation",
  "idempotencyKey": "demo-idemp-checkout-001"
}
```

**Response (`200 OK` — cached, no duplicate created):**

```json
{
  "answer": "Task successfully created:\n\n- **ID:** `88292033-db88-4d57-b2fd-3e47c9af8529`\n- **Title:** Write unit tests for checkout validation\n- **Description:** Write unit tests for checkout validation\n- **Status:** pending\n- **Priority:** medium\n- **Created By:** ai-assistant",
  "route": "tool",
  "evidence": [],
  "toolCalls": [
    {
      "name": "create_task",
      "args": {
        "priority": "medium",
        "description": "Write unit tests for checkout validation",
        "createdBy": "ai-assistant",
        "title": "Write unit tests for checkout validation",
        "status": "pending"
      },
      "result": {
        "task": {
          "id": "88292033-db88-4d57-b2fd-3e47c9af8529",
          "title": "Write unit tests for checkout validation",
          "description": "Write unit tests for checkout validation",
          "status": "pending",
          "priority": "medium",
          "dueDate": null,
          "createdAt": "2026-12-26T05:21:51.699Z",
          "updatedAt": "2026-12-26T05:21:51.699Z",
          "createdBy": "ai-assistant"
        }
      }
    }
  ],
  "needsConfirmation": false,
  "pendingActionId": null
}
```
