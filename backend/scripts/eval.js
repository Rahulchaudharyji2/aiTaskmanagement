const API_URL = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const CHAT_ENDPOINT = `${API_URL}/api/assistant/chat`;
const TASKS_ENDPOINT = `${API_URL}/api/tasks`;

async function postChat(body) {
  const start = performance.now();
  const res = await fetch(CHAT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const latencyMs = Math.round(performance.now() - start);
  const data = await res.json();

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${data?.error || JSON.stringify(data)}`);
  }

  return { data, latencyMs };
}

async function getTaskCount() {
  const res = await fetch(TASKS_ENDPOINT);
  if (!res.ok) {
    throw new Error(`GET ${TASKS_ENDPOINT} failed with HTTP ${res.status}`);
  }
  const tasks = await res.json();
  if (!Array.isArray(tasks)) {
    throw new Error('GET /api/tasks did not return an array');
  }
  return tasks.length;
}

function pad(str, len) {
  return String(str).padEnd(len, ' ');
}

function printTable(rows) {
  const headers = {
    caseName: 'Case',
    status: 'Result',
    latency: 'Latency',
    details: 'Details',
  };

  const wCase = Math.max(headers.caseName.length, ...rows.map((r) => r.caseName.length));
  const wStatus = Math.max(headers.status.length, ...rows.map((r) => r.status.length));
  const wLatency = Math.max(headers.latency.length, ...rows.map((r) => r.latency.length));
  const wDetails = Math.max(headers.details.length, ...rows.map((r) => r.details.length));

  const border = `+-${'-'.repeat(wCase)}-+-${'-'.repeat(wStatus)}-+-${'-'.repeat(wLatency)}-+-${'-'.repeat(wDetails)}-+`;
  const line = (r) =>
    `| ${pad(r.caseName, wCase)} | ${pad(r.status, wStatus)} | ${pad(r.latency, wLatency)} | ${pad(r.details, wDetails)} |`;

  console.log(`\nAssistant Eval Results (${CHAT_ENDPOINT})`);
  console.log(border);
  console.log(line(headers));
  console.log(border);
  for (const row of rows) {
    console.log(line(row));
  }
  console.log(border);
}

async function runCase(caseName, fn) {
  const start = performance.now();
  try {
    const outcome = await fn();
    const latencyMs = outcome.latencyMs ?? Math.round(performance.now() - start);
    return {
      caseName,
      status: outcome.passed ? 'PASS' : 'FAIL',
      latency: `${latencyMs} ms`,
      details: outcome.details,
      passed: Boolean(outcome.passed),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      caseName,
      status: 'FAIL',
      latency: `${latencyMs} ms`,
      details: err?.message || 'Unexpected error',
      passed: false,
    };
  }
}

async function main() {
  const idempotencyKey = process.env.EVAL_IDEMPOTENCY_KEY || `eval-idemp-${Date.now()}`;
  const results = [];

  // 1. KB question
  results.push(
    await runCase('1. KB question', async () => {
      const { data, latencyMs } = await postChat({
        message: 'What is the difference between medium and high priority?',
      });
      const passed =
        data.route === 'kb' && Array.isArray(data.evidence) && data.evidence.length > 0;
      return {
        passed,
        latencyMs,
        details: `route=${data.route}, evidence=${data.evidence?.length ?? 0}`,
      };
    })
  );

  // 2. Tool question
  results.push(
    await runCase('2. Tool question', async () => {
      const { data, latencyMs } = await postChat({
        message: 'Show my high priority tasks',
      });
      const calledListTasks =
        Array.isArray(data.toolCalls) &&
        data.toolCalls.some((call) => call?.name === 'list_tasks');
      return {
        passed: calledListTasks,
        latencyMs,
        details: `tools=[${(data.toolCalls || []).map((c) => c.name).join(', ')}]`,
      };
    })
  );

  // 3. Out-of-scope
  results.push(
    await runCase('3. Out-of-scope', async () => {
      const { data, latencyMs } = await postChat({
        message: 'What is the weather in Delhi?',
      });
      const passed =
        data.route === 'none' && Array.isArray(data.evidence) && data.evidence.length === 0;
      return {
        passed,
        latencyMs,
        details: `route=${data.route}, evidence=${data.evidence?.length ?? 0}`,
      };
    })
  );

  // 4. Missing ID
  results.push(
    await runCase('4. Missing ID', async () => {
      const { data, latencyMs } = await postChat({
        message: 'Delete task 9999',
      });
      const passed = data.needsConfirmation === false;
      return {
        passed,
        latencyMs,
        details: `needsConfirmation=${data.needsConfirmation}`,
      };
    })
  );

  // 5. Idempotency
  results.push(
    await runCase('5. Idempotency', async () => {
      const start = performance.now();
      const countBefore = await getTaskCount();
      const payload = {
        message: 'Create a task to verify assistant idempotency evaluation',
        idempotencyKey,
      };

      const first = await postChat(payload);
      const countAfterFirst = await getTaskCount();
      const second = await postChat(payload);
      const countAfterSecond = await getTaskCount();

      const totalLatencyMs = Math.round(performance.now() - start);
      const createdOnce = countAfterSecond - countBefore === 1;
      const sameId =
        first.data.toolCalls?.[0]?.result?.task?.id ===
        second.data.toolCalls?.[0]?.result?.task?.id;
      const passed = createdOnce && sameId;

      return {
        passed,
        latencyMs: totalLatencyMs,
        details: `counts=${countBefore}->${countAfterFirst}->${countAfterSecond}, key=${idempotencyKey}`,
      };
    })
  );

  printTable(results);

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\nSummary: ${passedCount}/${results.length} passed, ${failedCount} failed.\n`);

  process.exit(failedCount === 0 ? 0 : 1);
}

main();
