const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createGracefulShutdown } = require('../src/utils/gracefulShutdown');

function createLogger() {
  return { info() {}, error() {} };
}

test('graceful shutdown: closes HTTP server before disconnecting database', async () => {
  const events = [];
  const server = {
    listening: true,
    close(callback) {
      events.push('http-close');
      this.listening = false;
      callback();
    },
  };
  const shutdown = createGracefulShutdown({
    getServer: () => server,
    disconnectDatabase: async () => events.push('database-disconnect'),
    logger: createLogger(),
  });

  const exitCode = await shutdown('SIGTERM');
  assert.equal(exitCode, 0);
  assert.deepEqual(events, ['http-close', 'database-disconnect']);
});

test('graceful shutdown: repeated signals share one shutdown operation', async () => {
  let disconnectCount = 0;
  const server = {
    listening: true,
    close(callback) {
      this.listening = false;
      callback();
    },
  };
  const shutdown = createGracefulShutdown({
    getServer: () => server,
    disconnectDatabase: async () => { disconnectCount += 1; },
    logger: createLogger(),
  });

  const first = shutdown('SIGINT');
  const second = shutdown('SIGTERM');
  assert.equal(first, second);
  assert.equal(await first, 0);
  assert.equal(disconnectCount, 1);
});
