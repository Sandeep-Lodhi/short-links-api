import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';
import { api, closeDb, Link, registerUser, resetDb } from './helpers.js';

beforeEach(resetDb);
after(closeDb);

const create = (user, body) => api().post('/api/links').set(user.auth).send(body);

describe('create link', () => {
  test('needs a token', async () => {
    assert.equal((await api().post('/api/links').send({ url: 'https://example.com' })).status, 401);
  });

  test('creates a link with a 7-character code and a short URL', async () => {
    const user = await registerUser();
    const res = await create(user, { url: 'https://example.com/a/long/path?x=1' });
    assert.equal(res.status, 201);
    assert.match(res.body.link.code, /^[2-9a-zA-Z]{7}$/);
    assert.ok(res.body.link.shortUrl.endsWith(`/${res.body.link.code}`));
    assert.equal(res.body.link.clicks, 0);
  });

  test('rejects URLs that are not http or https', async () => {
    const user = await registerUser();
    for (const url of ['not a url', 'javascript:alert(1)', 'ftp://example.com/file']) {
      assert.equal((await create(user, { url })).status, 400, url);
    }
  });

  test('accepts a free alias, and rejects a taken or reserved one', async () => {
    const user = await registerUser();
    const other = await registerUser();
    assert.equal((await create(user, { url: 'https://example.com', alias: 'my-docs' })).body.link.code, 'my-docs');
    assert.equal((await create(other, { url: 'https://example.org', alias: 'my-docs' })).status, 409);
    assert.equal((await create(user, { url: 'https://example.com', alias: 'api' })).status, 400);
    assert.equal((await create(user, { url: 'https://example.com', alias: 'a b' })).status, 400);
  });
});

describe('redirect', () => {
  test('sends 302 to the long URL and counts every click', async () => {
    const user = await registerUser();
    const { link } = (await create(user, { url: 'https://example.com/target' })).body;

    const res = await api().get(`/${link.code}`);
    assert.equal(res.status, 302);
    assert.equal(res.headers.location, 'https://example.com/target');

    await Promise.all(Array.from({ length: 9 }, () => api().get(`/${link.code}`)));
    const saved = await Link.findById(link.id);
    assert.equal(saved.clicks, 10);
    assert.ok(saved.lastClickedAt);
  });

  test('gives 404 for an unknown code and 410 for an expired link', async () => {
    const user = await registerUser();
    const { link } = (await create(user, { url: 'https://example.com' })).body;
    await Link.updateOne({ _id: link.id }, { expiresAt: new Date(Date.now() - 1000) });

    assert.equal((await api().get('/nope123')).status, 404);
    assert.equal((await api().get(`/${link.code}`)).status, 410);
    assert.equal((await Link.findById(link.id)).clicks, 0);
  });
});

describe('list links', () => {
  test('shows only the caller\'s links, in pages', async () => {
    const user = await registerUser();
    const other = await registerUser();
    for (let i = 1; i <= 5; i += 1) await create(user, { url: `https://example.com/${i}` });
    await create(other, { url: 'https://example.org/other' });

    const page1 = await api().get('/api/links?limit=2&page=1').set(user.auth);
    const page3 = await api().get('/api/links?limit=2&page=3').set(user.auth);
    assert.equal(page1.body.total, 5);
    assert.equal(page1.body.totalPages, 3);
    assert.equal(page1.body.links.length, 2);
    assert.equal(page3.body.links.length, 1);
    assert.equal(page1.body.links[0].url, 'https://example.com/5');
  });

  test('sorts by clicks and searches by text', async () => {
    const user = await registerUser();
    const a = (await create(user, { url: 'https://example.com/alpha' })).body.link;
    const b = (await create(user, { url: 'https://example.com/beta' })).body.link;
    await api().get(`/${b.code}`);

    const sorted = await api().get('/api/links?sort=-clicks').set(user.auth);
    assert.deepEqual(sorted.body.links.map((l) => l.id), [b.id, a.id]);

    const found = await api().get('/api/links?search=ALPHA').set(user.auth);
    assert.deepEqual(found.body.links.map((l) => l.id), [a.id]);

    // A search text is plain text, not a regular expression.
    assert.equal((await api().get('/api/links?search=.*').set(user.auth)).body.total, 0);
  });

  test('rejects a bad page, limit or sort', async () => {
    const user = await registerUser();
    for (const query of ['page=0', 'limit=101', 'limit=abc', 'sort=password']) {
      assert.equal((await api().get(`/api/links?${query}`).set(user.auth)).status, 400, query);
    }
  });
});

describe('one link', () => {
  test('the owner can read, update and delete it', async () => {
    const user = await registerUser();
    const { link } = (await create(user, { url: 'https://example.com/old' })).body;

    assert.equal((await api().get(`/api/links/${link.id}`).set(user.auth)).body.link.url, 'https://example.com/old');
    const updated = await api().patch(`/api/links/${link.id}`).set(user.auth).send({ url: 'https://example.com/new' });
    assert.equal(updated.body.link.url, 'https://example.com/new');
    assert.equal((await api().get(`/${link.code}`)).headers.location, 'https://example.com/new');

    assert.equal((await api().delete(`/api/links/${link.id}`).set(user.auth)).status, 204);
    assert.equal((await api().get(`/${link.code}`)).status, 404);
  });

  test('another user gets 404 and cannot change it', async () => {
    const owner = await registerUser();
    const other = await registerUser();
    const { link } = (await create(owner, { url: 'https://example.com/mine' })).body;

    assert.equal((await api().get(`/api/links/${link.id}`).set(other.auth)).status, 404);
    assert.equal((await api().patch(`/api/links/${link.id}`).set(other.auth).send({ url: 'https://evil.example' })).status, 404);
    assert.equal((await api().delete(`/api/links/${link.id}`).set(other.auth)).status, 404);
    assert.equal((await Link.findById(link.id)).url, 'https://example.com/mine');
  });

  test('a malformed id gives 400, not 500', async () => {
    const user = await registerUser();
    assert.equal((await api().get('/api/links/not-an-id').set(user.auth)).status, 400);
  });
});

describe('CSV import', () => {
  test('saves good rows and reports bad rows with their line number', async () => {
    const user = await registerUser();
    await create(user, { url: 'https://example.com', alias: 'taken' });
    const csv = ['url,alias', 'https://example.com/one,first', 'not-a-url', 'https://example.com/two', 'https://example.com/three,taken'].join('\n');

    const res = await api().post('/api/links/import').set(user.auth).attach('file', Buffer.from(csv), 'links.csv');
    assert.equal(res.status, 201);
    assert.equal(res.body.created, 2);
    assert.deepEqual(res.body.errors.map((e) => e.line), [3, 5]);
    assert.equal(await Link.countDocuments({ owner: user.user.id }), 3);
  });

  test('rejects a request with no file and a file that is too large', async () => {
    const user = await registerUser();
    assert.equal((await api().post('/api/links/import').set(user.auth)).status, 400);
    const big = Buffer.alloc(1024 * 1024 + 10, 'a');
    assert.equal((await api().post('/api/links/import').set(user.auth).attach('file', big, 'big.csv')).status, 400);
  });
});
