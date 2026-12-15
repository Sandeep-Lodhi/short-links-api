import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';
import { api, closeDb, Link, registerAdmin, registerUser, resetDb } from './helpers.js';

beforeEach(resetDb);
after(closeDb);

describe('admin routes', () => {
  test('a normal user gets 403 and a visitor gets 401', async () => {
    const user = await registerUser();
    assert.equal((await api().get('/api/admin/users').set(user.auth)).status, 403);
    assert.equal((await api().get('/api/admin/users')).status, 401);
  });

  test('an admin can list users, without password hashes', async () => {
    const admin = await registerAdmin();
    await registerUser();
    const res = await api().get('/api/admin/users?limit=1').set(admin.auth);
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 2);
    assert.equal(res.body.users.length, 1);
    assert.equal(res.body.users[0].passwordHash, undefined);
  });

  test('an admin can change a role, and the user must sign in again', async () => {
    const admin = await registerAdmin();
    const user = await registerUser();

    const res = await api().patch(`/api/admin/users/${user.user.id}/role`).set(admin.auth).send({ role: 'admin' });
    assert.equal(res.body.user.role, 'admin');
    assert.equal((await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken })).status, 401);

    const login = await api().post('/api/auth/login').send({ email: user.user.email, password: user.password });
    assert.equal((await api().get('/api/admin/users').set('Authorization', `Bearer ${login.body.accessToken}`)).status, 200);
  });

  test('an admin cannot remove their own admin role, and an unknown role is rejected', async () => {
    const admin = await registerAdmin();
    assert.equal((await api().patch(`/api/admin/users/${admin.user.id}/role`).set(admin.auth).send({ role: 'user' })).status, 400);
    assert.equal((await api().patch(`/api/admin/users/${admin.user.id}/role`).set(admin.auth).send({ role: 'owner' })).status, 400);
  });

  test('an admin can delete any link', async () => {
    const admin = await registerAdmin();
    const user = await registerUser();
    const { link } = (await api().post('/api/links').set(user.auth).send({ url: 'https://example.com' })).body;
    assert.equal((await api().delete(`/api/admin/links/${link.id}`).set(admin.auth)).status, 204);
    assert.equal(await Link.countDocuments(), 0);
  });
});

describe('general', () => {
  test('health check reports the database', async () => {
    const res = await api().get('/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok', database: 'up' });
  });

  test('unknown API routes and broken JSON give clean errors', async () => {
    assert.equal((await api().get('/api/nothing-here')).status, 404);
    const res = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    assert.equal(res.status, 400);
    assert.equal(res.body.stack, undefined);
  });

  test('responses carry security headers and hide the framework', async () => {
    const res = await api().get('/health');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  });
});
