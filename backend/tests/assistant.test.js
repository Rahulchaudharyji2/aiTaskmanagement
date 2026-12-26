import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { tasks, idempotencyStore, pendingActions } from '../src/data/tasksStore.js';
import { searchKnowledgeBase } from '../src/services/retrievalService.js';
import { handleChat } from '../src/services/assistantService.js';

const initialTasksSnapshot = structuredClone(tasks);

function resetStore() {
  tasks.splice(0, tasks.length, ...structuredClone(initialTasksSnapshot));
  idempotencyStore.clear();
  pendingActions.clear();
  delete process.env.FORCE_TOOL_FAILURE;
}

describe('TF-IDF relevance threshold', () => {
  it('clears the 0.25 threshold for an on-topic policy query', () => {
    const results = searchKnowledgeBase('What is the difference between medium and high priority?');

    assert.ok(results.length >= 1, 'Expected at least one matching policy document');
    assert.equal(results[0].docId, 'policy-01');
    assert.ok(results[0].score >= 0.25, `Expected score >= 0.25, got ${results[0].score}`);
  });

  it('scores 0.00 and filters out an off-topic query', () => {
    const rawResults = searchKnowledgeBase('What is the weather in Delhi?', 3, 0);
    assert.ok(rawResults.every((doc) => doc.score === 0), 'Expected all off-topic scores to be 0');

    const filteredResults = searchKnowledgeBase('What is the weather in Delhi?');
    assert.deepEqual(filteredResults, []);
  });
});

describe('Assistant idempotency and confirmation safety', () => {
  beforeEach(() => {
    resetStore();
  });

  it('returns the identical cached task on duplicate idempotencyKey without duplicating', async () => {
    let modelCalls = 0;
    const mockAiClient = {
      models: {
        generateContent: async () => {
          modelCalls += 1;
          if (modelCalls === 1) {
            return {
              candidates: [
                {
                  content: {
                    role: 'model',
                    parts: [
                      {
                        functionCall: {
                          name: 'create_task',
                          args: {
                            title: 'Write unit tests for checkout',
                            description: 'Verify idempotent creation via assistant tool.',
                            priority: 'medium',
                            createdBy: 'ai-assistant',
                          },
                        },
                      },
                    ],
                  },
                },
              ],
              functionCalls: [
                {
                  name: 'create_task',
                  args: {
                    title: 'Write unit tests for checkout',
                    description: 'Verify idempotent creation via assistant tool.',
                    priority: 'medium',
                    createdBy: 'ai-assistant',
                  },
                },
              ],
            };
          }

          return {
            text: 'Created task Write unit tests for checkout.',
            functionCalls: undefined,
          };
        },
      },
    };

    const countBefore = tasks.length;
    const payload = {
      message: 'Create a task to write unit tests for checkout',
      idempotencyKey: 'test-idemp-key-001',
    };

    const first = await handleChat(payload, { aiClient: mockAiClient });
    const countAfterFirst = tasks.length;
    const second = await handleChat(payload, { aiClient: mockAiClient });
    const countAfterSecond = tasks.length;

    assert.equal(countAfterFirst, countBefore + 1);
    assert.equal(countAfterSecond, countBefore + 1, 'Duplicate request must not create a second task');
    assert.deepEqual(second, first);
    assert.equal(
      second.toolCalls[0].result.task.id,
      first.toolCalls[0].result.task.id,
      'Expected identical task ID on cache hit'
    );
    assert.equal(modelCalls, 2, 'Model must not be called again on idempotency cache hit');
  });

  it('requires confirmation before deleting a task and executes only after confirm: true', async () => {
    const mockDeleteClient = {
      models: {
        generateContent: async () => ({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  {
                    functionCall: {
                      name: 'delete_task',
                      args: { id: 'task-1' },
                    },
                  },
                ],
              },
            },
          ],
          functionCalls: [
            {
              name: 'delete_task',
              args: { id: 'task-1' },
            },
          ],
        }),
      },
    };

    const initialCount = tasks.length;
    const step1 = await handleChat({ message: 'Delete task 1' }, { aiClient: mockDeleteClient });

    assert.equal(step1.needsConfirmation, true);
    assert.ok(step1.pendingActionId, 'Expected a pendingActionId');
    assert.ok(pendingActions.has(step1.pendingActionId));
    assert.equal(tasks.length, initialCount, 'Task must NOT be deleted before confirmation');
    assert.ok(tasks.some((t) => t.id === 'task-1'));

    const step2 = await handleChat({
      confirm: true,
      pendingActionId: step1.pendingActionId,
    });

    assert.equal(step2.needsConfirmation, false);
    assert.equal(step2.pendingActionId, null);
    assert.ok(!pendingActions.has(step1.pendingActionId));
    assert.equal(tasks.length, initialCount - 1, 'Task should be deleted after confirm: true');
    assert.ok(!tasks.some((t) => t.id === 'task-1'));
  });
});
