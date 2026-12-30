import { expect, test } from 'bun:test';
import { readBoundedText } from './server/util';

function request(...chunks: Uint8Array[]) {
  return new Request('http://localhost', {
    method: 'POST',
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
  });
}

test('request limits count bytes across chunks without splitting Unicode', async () => {
  const bytes = new TextEncoder().encode('🌍');
  const parts = [bytes.slice(0, 2), bytes.slice(2)];
  expect(await readBoundedText(request(...parts), 4)).toBe('🌍');
  expect(await readBoundedText(request(...parts), 3)).toMatchObject({ status: 413 });
  expect(await readBoundedText(request(parts[0]), 4)).toMatchObject({ status: 400 });
});
