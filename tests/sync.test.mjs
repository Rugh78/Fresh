import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function assignQueueSequences(');
const end = html.indexOf('\nasync function enqueueItemOp', start);
assert.notEqual(start, -1, 'queue sequencing helper must exist');
assert.ok(end > start, 'queue sequencing helper must be extractable');
const context = vm.createContext({ Date, Number, String, Math, crypto: { randomUUID: () => 'generated-id' } });
vm.runInContext(html.slice(start, end), context);

test('queue assigns a strict increasing sequence even when timestamps match', () => {
  const result = context.assignQueueSequences([], [
    { id: 'a', listId: 'L', createdAt: 100 },
    { id: 'b', listId: 'L', createdAt: 100 },
    { id: 'c', listId: 'L', createdAt: 100 }
  ]);
  assert.deepEqual(Array.from(result.additions, op => op.sequence), [1, 2, 3]);
  assert.deepEqual(Array.from(result.additions, op => op.id), ['a', 'b', 'c']);
});

test('legacy timestamp-only operations are migrated before newly enqueued work', () => {
  const existing = [
    { id: 'later', listId: 'L', createdAt: 20 },
    { id: 'earlier', listId: 'L', createdAt: 10 }
  ];
  const result = context.assignQueueSequences(existing, [
    { id: 'new-1', listId: 'L', createdAt: 10 },
    { id: 'new-2', listId: 'L', createdAt: 10 }
  ]);
  assert.deepEqual(Array.from(result.existing, op => op.id), ['earlier', 'later']);
  assert.deepEqual(Array.from(result.existing, op => op.sequence), [1, 2]);
  assert.deepEqual(Array.from(result.additions, op => op.sequence), [3, 4]);
});

test('existing sequence numbers remain stable and additions always follow them', () => {
  const result = context.assignQueueSequences([
    { id: 'one', sequence: 4, createdAt: 1 },
    { id: 'two', sequence: 7, createdAt: 2 }
  ], [{ id: 'three', createdAt: 3 }]);
  assert.deepEqual(Array.from(result.existing, op => op.sequence), [4, 7]);
  assert.equal(result.additions[0].sequence, 8);
});

test('board creation, rename, delete, reorder, templates and AI recategorization use the durable queue', () => {
  const required = [
    "type: 'path-set'",
    "type: 'path-update'",
    "type: 'path-remove'",
    'await enqueueItemOps(ops)',
    'await enqueueItemOps(Object.entries(additions)',
    "type: 'update', itemId: matchedId"
  ];
  for (const fragment of required) assert.ok(html.includes(fragment), fragment);
});
