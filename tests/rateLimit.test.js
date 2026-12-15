// Runs with a low limit, set before the app is loaded.
process.env.AUTH_RATE_LIMIT = '3';

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

const { api, closeDb } = await import('./helpers.js');
after(closeDb);

test('login is blocked with 429 after the limit is reached', async () => {
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    const res = await api().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'password123' });
    statuses.push(res.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
});
