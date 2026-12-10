const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const errorHandler = require('../src/middleware/errorHandler');

async function makeRequest(triggerError, body, headers = {}) {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/test', (req, res, next) => {
    if (triggerError) return next(new Error('private database detail')); 
    return res.json({ received: true });
  });
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const address = server.address();
    return await fetch(`http://127.0.0.1:${address.port}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('error handler: malformed JSON returns 400 INVALID_JSON', async () => {
  const response = await makeRequest(false, '{bad json');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'INVALID_JSON');
  assert.equal(body.error.message, 'Request body must contain valid JSON.');
});

test('error handler: oversized JSON returns 413 BODY_TOO_LARGE', async () => {
  const response = await makeRequest(false, JSON.stringify({ data: 'x'.repeat(2048) }));
  const body = await response.json();
  assert.equal(response.status, 413);
  assert.equal(body.error.code, 'BODY_TOO_LARGE');
});

test('error handler: unexpected errors do not expose internal details', async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = await makeRequest(true, '{}');
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.error.code, 'INTERNAL_ERROR');
    assert.equal(JSON.stringify(body).includes('private database detail'), false);
    assert.equal(JSON.stringify(body).includes('stack'), false);
  } finally {
    console.error = originalError;
  }
});
