import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestUpdates, syncDevice } from './src/lib/requestUpdates.ts';

test('duplicate and out-of-order events trigger one reload per request version', () => {
  let calls = 0;
  const onUpdate = requestUpdates(() => calls++);
  onUpdate({ requestId: 2, eventId: 4 });
  onUpdate({ requestId: 2, eventId: 4 });
  onUpdate({ requestId: 2, eventId: 3 });
  onUpdate({ requestId: 3, eventId: 2 });
  assert.equal(calls, 2);
});

test('permission denial removes the binding without retrieving a token', async () => {
  const calls = [];
  await syncDevice(false, async () => assert.fail(), async token => calls.push(token));
  assert.deepEqual(calls, [null]);
});

test('a changed native token is sent to the server', async () => {
  const calls = [];
  await syncDevice(true, async () => 'fcm', async token => calls.push(token));
  assert.deepEqual(calls, ['fcm']);
});
