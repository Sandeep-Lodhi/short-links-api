import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';
import { api, closeDb, registerUser, resetDb, User } from './helpers.js';

beforeEach(resetDb);
after(closeDb);

describe('register', () => {
  test('creates a user and returns tokens, without the password', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Asha', email: 'Asha@Example.com', password: 'password123' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'asha@example.com');
    assert.equal(res.body.user.role, 'user');
    assert.equal(res.body.user.passwordHash, undefined);
    assert.ok(res.body.accessToken && res.body.refreshToken);
  });

  test('ignores a role sent by the client', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Eve', email: 'eve@example.com', password: 'password123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'user');
    assert.equal((await User.findOne({ email: 'eve@example.com' })).role, 'user');
  });

  test('stores a hash, not the password', async () => {
    await registerUser({ email: 'hash@example.com', password: 'password123' });
    const user = await User.findOne({ email: 'hash@example.com' }).select('+passwordHash');
    assert.notEqual(user.passwordHash, 'password123');
    assert.match(user.passwordHash, /^\$2[aby]\$/);
  });

  test('rejects a duplicate email with 409', async () => {
    await registerUser({ email: 'dup@example.com' });
    const res = await api().post('/api/auth/register').send({ name: 'Two', email: 'DUP@example.com', password: 'password123' });
    assert.equal(res.status, 409);
  });

  test('rejects bad input with 400 and field errors', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: 'short' });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.errors.map((e) => e.field).sort(), ['email', 'name', 'password']);
  });
});

describe('login', () => {
  test('returns tokens for the right password', async () => {
    const user = await registerUser();
    const res = await api().post('/api/auth/login').send({ email: user.user.email, password: user.password });
    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken);
  });

  test('gives the same 401 for a wrong password and an unknown email', async () => {
    const user = await registerUser();
    const wrong = await api().post('/api/auth/login').send({ email: user.user.email, password: 'wrong-password' });
    const unknown = await api().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'password123' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, unknown.body.message);
  });
});

describe('access token', () => {
  test('GET /me works with a token and fails without one', async () => {
    const user = await registerUser();
    assert.equal((await api().get('/api/auth/me').set(user.auth)).body.user.email, user.user.email);
    assert.equal((await api().get('/api/auth/me')).status, 401);
    assert.equal((await api().get('/api/auth/me').set('Authorization', 'Bearer not.a.token')).status, 401);
  });
});

describe('refresh token', () => {
  test('returns a new pair and the old refresh token stops working', async () => {
    const user = await registerUser();
    const first = await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken });
    assert.equal(first.status, 200);
    assert.notEqual(first.body.refreshToken, user.refreshToken);
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${first.body.accessToken}`)).status, 200);

    const reuse = await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken });
    assert.equal(reuse.status, 401);
  });

  test('logout makes the refresh token useless', async () => {
    const user = await registerUser();
    assert.equal((await api().post('/api/auth/logout').send({ refreshToken: user.refreshToken })).status, 204);
    assert.equal((await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken })).status, 401);
  });
});
