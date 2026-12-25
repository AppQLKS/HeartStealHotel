import test from 'node:test';
import assert from 'node:assert/strict';
import { streamReply } from './src/lib/stream.ts';
test('Vietnamese UTF8 across chunks', async () => {
  const bytes = new TextEncoder().encode('Xin chào');
  const chunks = [];
  await streamReply(
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(bytes.slice(0, 7));
          c.enqueue(bytes.slice(7));
          c.close();
        },
      }),
    ),
    (v) => chunks.push(v),
  );
  assert.equal(chunks[0], 'Xin ch');
  assert.equal(chunks.at(-1), 'Xin chào');
});
test('429', () =>
  assert.rejects(
    streamReply(new Response(null, { status: 429 }), () => {}),
    /busy/,
  ));
