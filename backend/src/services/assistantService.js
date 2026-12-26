import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { idempotencyStore, pendingActions } from '../data/tasksStore.js';
import { knowledgeBase } from '../data/knowledgeBase.js';
import { searchKnowledgeBase } from './retrievalService.js';
import { executeTool, toolDeclarations } from './tools.js';

const SYSTEM_INSTRUCTION = `You are the Task Manager AI Assistant.

STRICT GROUNDING RULES:
1. Answer ONLY using the retrieved Knowledge Base (KB) documents provided in the conversation and the actual outputs returned by task tools in this turn.
2. NEVER invent, assume, or extrapolate task details, IDs, policies, dates, owners, or external facts.
3. If the provided KB documents and tool results do not contain enough information to answer or verify a claim, state clearly that you cannot verify it from the available knowledge base and task tools.
4. When the user asks to view, search, create, update, or delete tasks, call the appropriate tool (list_tasks, get_task, create_task, update_task, delete_task). If the user refers to a task by shorthand number or title (e.g., "task 1") and you do not know its exact ID, call list_tasks first to confirm the exact id before calling get_task, update_task, or delete_task. Calling delete_task does NOT delete immediately—it triggers the system's explicit confirmation prompt, so invoke delete_task whenever the user requests deleting a specific existing task.
5. If any tool returns an { error } object, report the error clearly and NEVER claim the operation succeeded.
6. When creating tasks with create_task, set createdBy to "ai-assistant" and follow any relevant policy from the KB documents.
7. Be concise, accurate, and cite policy titles when answering from KB documents.`;

const MAX_TOOL_ITERATIONS = 5;

function getGeminiClient(overrideClient) {
  if (overrideClient) {
    return overrideClient;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  return new GoogleGenAI({ apiKey });
}

function determineRoute(hasKbEvidence, hasToolCalls) {
  if (hasKbEvidence && hasToolCalls) return 'both';
  if (hasToolCalls) return 'tool';
  if (hasKbEvidence) return 'kb';
  return 'none';
}

const kbById = new Map(knowledgeBase.map((doc) => [doc.docId, doc]));

function formatKbContext(evidence) {
  if (evidence.length === 0) {
    return 'Retrieved Knowledge Base documents: None matched above threshold.';
  }

  const lines = evidence.map((doc) => {
    const fullDoc = kbById.get(doc.docId);
    const body = fullDoc ? fullDoc.content : doc.snippet;
    return `- [${doc.docId}] ${doc.title} (score: ${doc.score}): ${body}`;
  });
  return `Retrieved Knowledge Base documents:\n${lines.join('\n')}`;
}

function buildResponse({
  answer,
  route,
  evidence = [],
  toolCalls = [],
  needsConfirmation = false,
  pendingActionId = null,
}) {
  return {
    answer,
    route,
    evidence,
    toolCalls,
    needsConfirmation,
    pendingActionId,
  };
}

function cacheIfIdempotent(idempotencyKey, response) {
  if (idempotencyKey) {
    idempotencyStore.set(idempotencyKey, structuredClone(response));
  }
  return response;
}

export async function handleChat(
  { message, confirm = undefined, pendingActionId = null, idempotencyKey = null } = {},
  { aiClient = null } = {}
) {
  // 1. Idempotency check
  if (idempotencyKey && idempotencyStore.has(idempotencyKey)) {
    return structuredClone(idempotencyStore.get(idempotencyKey));
  }

  // 2. Pending confirmation handling for delete_task
  if (pendingActionId) {
    const pending = pendingActions.get(pendingActionId);

    if (confirm === true) {
      if (!pending) {
        return buildResponse({
          answer:
            'No matching pending action was found. It may have already been completed or cancelled.',
          route: 'none',
        });
      }

      pendingActions.delete(pendingActionId);
      const result = executeTool(pending.toolName, pending.args);
      const toolCalls = [{ name: pending.toolName, args: pending.args, result }];
      const evidence = pending.evidence || [];
      const route = determineRoute(evidence.length > 0, true);

      if (result.error) {
        return cacheIfIdempotent(
          idempotencyKey,
          buildResponse({
            answer: `Unable to complete deletion: ${result.error}.`,
            route,
            evidence,
            toolCalls,
          })
        );
      }

      const deletedTask = result.task;
      const answer = deletedTask
        ? `Confirmed and deleted task "${deletedTask.title}" (ID: ${deletedTask.id}).`
        : 'Confirmed and completed deletion.';

      return cacheIfIdempotent(
        idempotencyKey,
        buildResponse({
          answer,
          route,
          evidence,
          toolCalls,
        })
      );
    }

    if (confirm === false) {
      if (pending) {
        pendingActions.delete(pendingActionId);
        return buildResponse({
          answer: 'Deletion cancelled. The task was not deleted.',
          route: 'none',
        });
      }

      return buildResponse({
        answer: 'No matching pending action was found to cancel.',
        route: 'none',
      });
    }

    return buildResponse({
      answer:
        'Pending action requires an explicit confirm value (true to execute or false to cancel).',
      route: 'none',
      needsConfirmation: Boolean(pending),
      pendingActionId: pending ? pendingActionId : null,
    });
  }

  if (confirm === true && !pendingActionId) {
    return buildResponse({
      answer: 'Cannot confirm action because pendingActionId was not provided.',
      route: 'none',
    });
  }

  // 3. Retrieve grounded KB snippets
  const evidence = searchKnowledgeBase(message, 3, 0.25);
  const client = getGeminiClient(aiClient);

  if (!client) {
    const route = determineRoute(evidence.length > 0, false);
    const answer =
      evidence.length > 0
        ? `GEMINI_API_KEY is not configured, so I cannot generate a full assistant response or execute tools. Relevant policy snippet: ${evidence[0].title} — ${evidence[0].snippet}`
        : 'GEMINI_API_KEY is not configured, and no relevant knowledge base snippets were found, so I cannot verify an answer.';

    return buildResponse({
      answer,
      route,
      evidence,
    });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const contents = [
    {
      role: 'user',
      parts: [
        {
          text: `${formatKbContext(evidence)}\n\nUser request: ${message}`,
        },
      ],
    },
  ];

  const toolCalls = [];
  let response;

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i += 1) {
    response = await client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: toolDeclarations }],
        temperature: 0,
      },
    });

    const functionCalls = response.functionCalls;
    if (!functionCalls || functionCalls.length === 0) {
      break;
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const functionResponseParts = [];

    for (const call of functionCalls) {
      const args = call.args || {};

      // Intercept delete_task and require explicit confirmation
      if (call.name === 'delete_task') {
        let taskLabel = args.id || 'unknown';
        if (process.env.FORCE_TOOL_FAILURE !== 'true') {
          const lookup = executeTool('get_task', { id: args.id });
          if (lookup.error) {
            const missingResult = {
              error: `${lookup.error}. Verify the exact task id with list_tasks before calling delete_task.`,
            };
            toolCalls.push({ name: 'delete_task', args, result: missingResult });
            functionResponseParts.push({
              functionResponse: {
                name: 'delete_task',
                response: { result: missingResult },
              },
            });
            continue;
          }
          if (lookup.task) {
            taskLabel = `${lookup.task.title} (ID: ${lookup.task.id})`;
          }
        }

        const newPendingActionId = randomUUID();
        pendingActions.set(newPendingActionId, {
          toolName: 'delete_task',
          args,
          evidence,
          createdAt: new Date().toISOString(),
        });

        toolCalls.push({
          name: 'delete_task',
          args,
          result: {
            needsConfirmation: true,
            pendingActionId: newPendingActionId,
          },
        });

        const confirmResponse = buildResponse({
          answer: `Deleting task "${taskLabel}" is permanent and requires explicit confirmation. Please confirm to proceed.`,
          route: determineRoute(evidence.length > 0, true),
          evidence,
          toolCalls,
          needsConfirmation: true,
          pendingActionId: newPendingActionId,
        });

        return cacheIfIdempotent(idempotencyKey, confirmResponse);
      }

      const result = executeTool(call.name, args);
      toolCalls.push({ name: call.name, args, result });
      functionResponseParts.push({
        functionResponse: {
          name: call.name,
          response: { result },
        },
      });
    }

    contents.push({
      role: 'user',
      parts: functionResponseParts,
    });
  }

  const route = determineRoute(evidence.length > 0, toolCalls.length > 0);
  const answer =
    response?.text?.trim() ||
    'I cannot verify an answer from the available knowledge base and task tools.';

  return cacheIfIdempotent(
    idempotencyKey,
    buildResponse({
      answer,
      route,
      evidence,
      toolCalls,
    })
  );
}
