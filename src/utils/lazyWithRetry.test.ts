import test from 'node:test';
import assert from 'node:assert/strict';
import { importWithRetry, isRetryableDynamicImportError } from './lazyWithRetry.ts';

test('isRetryableDynamicImportError matches dynamic import and chunk fetch failures only', () => {
  assert.equal(
    isRetryableDynamicImportError(
      new TypeError('Failed to fetch dynamically imported module: https://example.com/src/components/CountryDrawer.tsx')
    ),
    true
  );
  assert.equal(isRetryableDynamicImportError(new Error('ChunkLoadError: Loading chunk 12 failed')), true);
  assert.equal(isRetryableDynamicImportError(new SyntaxError('Unexpected token')), false);
});

test('importWithRetry recovers cleanly after transient dynamic import fetch errors', async () => {
  let calls = 0;
  const delays: number[] = [];

  const result = await importWithRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        throw new TypeError('Failed to fetch dynamically imported module: /src/components/CountryDrawer.tsx');
      }
      return { default: 'CountryDrawerOk' };
    },
    {
      retries: 3,
      baseDelayMs: 100,
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.deepEqual(result, { default: 'CountryDrawerOk' });
  assert.equal(calls, 3);
  assert.deepEqual(delays, [100, 200]);
});

test('importWithRetry does not retry non-transient syntax or runtime errors', async () => {
  let calls = 0;
  await assert.rejects(
    importWithRetry(
      async () => {
        calls += 1;
        throw new ReferenceError('Some broken symbol');
      },
      {
        retries: 3,
        baseDelayMs: 50,
        sleep: async () => {},
      }
    ),
    /Some broken symbol/
  );
  assert.equal(calls, 1);
});
