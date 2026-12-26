# TaskFlow AI — Full Stack Task Manager

An in-memory Full Stack Task Manager pairing a React + Vite + Tailwind CSS + Axios dashboard with a Node.js + Express (ES modules) backend, pure-JavaScript TF-IDF policy retrieval, and a grounded `@google/genai` assistant featuring confirmation-gated deletions and idempotency keys.

> **No database required.** All tasks, idempotency records, and pending deletion confirmations live in memory in `backend/src/data/tasksStore.js`.

## Demo Video

Watch the walkthrough demo on YouTube: [https://youtu.be/s0Fx5ooK_AQ](https://youtu.be/s0Fx5ooK_AQ)

---

## Screenshots

### Desktop Split View — Dashboard, KB Evidence & Tool Calls
![Desktop Split View showing Task Dashboard and AI Assistant](docs/screenshots/desktop-split-view.jpg)

### Delete Confirmation Flow & Out-of-Scope Grounding
![Delete confirmation flow and unverified out-of-scope query](docs/screenshots/desktop-delete-and-grounding.jpg)

### Create Task Modal
![Create New Task modal with validation fields](docs/screenshots/create-task-modal.jpg)

### Mobile Responsive Views

| Dashboard | AI Assistant |
| :---: | :---: |
| ![Mobile Dashboard view](docs/screenshots/mobile-dashboard.png) | ![Mobile AI Assistant view](docs/screenshots/mobile-assistant.png) |

---

## Project Structure

```text
.
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── scripts/
│   │   └── eval.js
│   ├── tests/
│   │   └── assistant.test.js
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── controllers/
│       │   ├── assistantController.js
│       │   └── taskController.js
│       ├── data/
│       │   ├── knowledgeBase.js
│       │   └── tasksStore.js
│       ├── docs/
│       │   └── openapi.json
│       ├── middleware/
│       │   ├── errorHandler.js
│       │   └── validate.js
│       ├── routes/
│       │   ├── assistantRoutes.js
│       │   └── taskRoutes.js
│       └── services/
│           ├── assistantService.js
│           ├── retrievalService.js
│           ├── taskService.js
│           └── tools.js
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── api/
│       │   ├── assistantApi.js
│       │   ├── client.js
│       │   └── taskApi.js
│       └── components/
│           ├── AssistantPanel.jsx
│           ├── EmptyState.jsx
│           ├── ErrorBanner.jsx
│           ├── TaskCard.jsx
│           ├── TaskForm.jsx
│           └── TaskModal.jsx
├── docs/
│   ├── design-note.md
│   ├── postman-collection.json
│   ├── sample-requests.md
│   └── screenshots/
└── README.md
```

---

## Setup & Run Locally

### 1. Backend (`http://localhost:5000`)

```bash
cd backend
cp .env.example .env
# Add your GEMINI_API_KEY in backend/.env to enable live Gemini responses
npm install
npm run dev
```

For production-style start without watch mode:

```bash
npm start
```

### 2. Frontend (`http://localhost:5173`)

Open a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

To create a production build:

```bash
npm run build
```

> **macOS note (port `5000`):** AirPlay Receiver (`ControlCenter`) often listens on port `5000` and returns `HTTP 403`. Either disable **System Settings → General → AirDrop & Handoff → AirPlay Receiver**, or set `PORT=5001` in `backend/.env` and `VITE_API_URL=http://localhost:5001` in `frontend/.env`.

---

## Testing & Evaluation

Run unit tests (offline, Node's built-in `node --test` runner):

```bash
cd backend
npm test
```

Run the live end-to-end assistant eval script against a running backend server:

```bash
cd backend
npm run eval
# Or point to another port/URL:
API_URL=http://localhost:5001 npm run eval
```

Additional API docs and samples:
- **Swagger UI:** `http://localhost:5000/api-docs` ([openapi.json](backend/src/docs/openapi.json))
- **Postman Collection:** [docs/postman-collection.json](docs/postman-collection.json)
- **Captured Live Requests/Responses:** [docs/sample-requests.md](docs/sample-requests.md)

---

## Environment Variables

### `backend/.env`

| Variable | Default / Example | Description |
| --- | --- | --- |
| `PORT` | `5000` | HTTP port for the Express server |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin for CORS |
| `FORCE_TOOL_FAILURE` | `false` | When `'true'`, every tool in `tools.js` returns `{ error: "Simulated tool failure" }` |
| `GEMINI_API_KEY` | *(empty)* | Google Gemini API key for `@google/genai` (required for live assistant generation & tool calls) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model name used by `assistantService.js` |

### `frontend/.env`

| Variable | Default / Example | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000` | Base URL for the Axios API client |

---

## API Overview

Interactive Swagger UI documentation (OpenAPI 3.0) is served at **http://localhost:5000/api-docs** (spec: `backend/src/docs/openapi.json`).

### Tasks (`/api/tasks`)

| Method | Endpoint | Description | Status Codes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Health check | `200` |
| `GET` | `/api/tasks` | List tasks (optional filters: `status`, `priority`, `q`) | `200`, `400` |
| `GET` | `/api/tasks/:id` | Get a single task | `200`, `404` |
| `POST` | `/api/tasks` | Create a task (`title`, `description` required) | `201`, `400` |
| `PUT` | `/api/tasks/:id` | Update a task (validates provided fields) | `200`, `400`, `404` |
| `DELETE` | `/api/tasks/:id` | Delete a task | `200`, `404` |

Allowed values: `status` ∈ `pending | in_progress | completed`, `priority` ∈ `low | medium | high`.

### Assistant (`POST /api/assistant/chat`)

Request body:

```json
{
  "message": "string (required unless pendingActionId is supplied)",
  "confirm": false,
  "pendingActionId": "string | null",
  "idempotencyKey": "string | null"
}
```

Response contract:

```json
{
  "answer": "string",
  "route": "kb | tool | both | none",
  "evidence": [{ "docId": "policy-04", "title": "Deletion Policy", "score": 0.43, "snippet": "..." }],
  "toolCalls": [{ "name": "list_tasks", "args": {}, "result": {} }],
  "needsConfirmation": false,
  "pendingActionId": null
}
```

- **Deletion Confirmation:** When the model calls `delete_task`, the backend stores the action in `pendingActions` and returns `needsConfirmation: true` with a `pendingActionId`. Deletion runs only when a follow-up request sends `confirm: true` with the matching `pendingActionId`.
- **Idempotency:** Duplicate `idempotencyKey` requests return the cached response from `idempotencyStore` without re-invoking the model or creating duplicate tasks.

---

## How TF-IDF Retrieval Works

`backend/src/services/retrievalService.js` implements pure-JavaScript TF-IDF + Cosine Similarity (zero external NLP libraries) over the 6 policy documents in `backend/src/data/knowledgeBase.js`:

1. **Tokenization & Normalization:** Lowercases text, splits on non-alphanumeric characters (`[^a-z0-9]+`), drops single-character tokens and common stop words, and applies lightweight suffix normalization (`-ies → -y`, `-ing`, `-ed`, plural `-s`).
2. **Title Weighting:** Indexes `${doc.title} ${doc.title} ${doc.content}` so title keywords carry twice the term weight of body mentions.
3. **Term Frequency (TF):** Normalized count per document (`count / totalTokens`).
4. **Smooth Inverse Document Frequency (IDF):** `Math.log((N + 1) / (df + 1)) + 1`, ensuring strictly positive weights even for terms appearing across all documents. Out-of-vocabulary query terms use `defaultIdf = Math.log((N + 1) / 1) + 1` so unrelated terms properly dilute the query's cosine similarity.
5. **Cosine Similarity & Ranking:** Computes dot product divided by the product of L2 norms (`0` when either norm is `0`). Keeps only documents with raw `score >= threshold`, rounds `score` to 2 decimal places, sorts descending, and returns up to `topK = 3` hits.
6. **Snippet Extraction:** Picks the sentence in `doc.content` with the highest overlap against query tokens (truncated cleanly at a word boundary around 160 characters).

---

## Why `0.25` Was Chosen as the Threshold

Measured cosine similarity scores produced directly by `searchKnowledgeBase(query, 3, 0)` across all 6 policy documents:

| Query | Top Match | Runner-Up | Kept at `>= 0.25`? |
| --- | --- | --- | --- |
| `priority low medium high urgent` | `policy-01`: **0.73** | `policy-06`: 0.06 | Yes (`policy-01`) |
| `ownership ai created tasks createdBy` | `policy-06`: **0.71** | `policy-04`: 0.13 | Yes (`policy-06`) |
| `status lifecycle in_progress completed` | `policy-02`: **0.63** | `policy-03`: 0.12 | Yes (`policy-02`) |
| `writing good task titles` | `policy-05`: **0.62** | `policy-04`: 0.10 | Yes (`policy-05`) |
| `deletion confirmation delete task` | `policy-04`: **0.61** | `policy-06`: 0.08 | Yes (`policy-04`) |
| `overdue due date policy` | `policy-03`: **0.58** | `policy-04`: 0.16 | Yes (`policy-03`) |
| `What is the deletion policy?` | `policy-04`: **0.43** | `policy-03`: 0.12 | Yes (`policy-04`) |
| `task sprint` | `policy-04`: **0.22** | `policy-06`: 0.22 | No (too broad) |
| `how to manage work` | `policy-02`: **0.06** | `policy-03`: 0.03 | No (noise) |
| `quantum physics pizza recipe` | `policy-01`: **0.00** | `policy-02`: 0.00 | No (off-topic) |
| `weather in Tokyo tomorrow` | `policy-01`: **0.00** | `policy-02`: 0.00 | No (off-topic) |

**Takeaway:** Genuine policy questions score **0.43–0.73**, while runner-up noise stays **≤ 0.16**, broad keyword overlaps like `"task sprint"` peak at **0.22**, and off-topic queries score **0.00**. Setting `threshold = 0.25` sits squarely in the margin between broad/incidental hits and relevant policies—eliminating false positives without dropping real natural-language policy queries.

---

## Assumptions & Trade-offs

- **In-Memory Persistence:** Tasks, `idempotencyStore`, and `pendingActions` reset on server restart. Ideal for local development and evaluation without database setup; replace with Postgres + Redis in production.
- **Single-User Scope:** There is no authentication/RBAC layer. `createdBy` is recorded as a plain string (`'ai-assistant'` for assistant-created tasks) and `pendingActions` are not scoped per user session.
- **Pure-JS TF-IDF vs. Embeddings:** Zero-dependency TF-IDF is fast, deterministic, inspectable, and runs offline without embedding API latency or cost. The trade-off is lexical matching—synonym-heavy queries (e.g., *"remove item"* instead of *"delete task"*) can miss without vector embeddings or query expansion.
- **Partial `PUT` Updates:** `PUT /api/tasks/:id` accepts partial fields (e.g., `{ status: 'completed' }`) for ergonomic frontend toggles while still validating any supplied field against allowed rules.
- **Graceful Missing-Key Behavior:** When `GEMINI_API_KEY` is unset, `POST /api/assistant/chat` still returns matched KB evidence with an explicit notice instead of crashing or hallucinating an answer.
- **Architecture Deep Dive:** See [docs/design-note.md](docs/design-note.md) for the full failure analysis, architecture diagram, retry/timeout policy, production observability plan, and exact system instruction.
