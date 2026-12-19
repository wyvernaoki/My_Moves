const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createServer } = require('../server');
const { validateLetter } = require('../lib/letters');
const lettersHandler = require('../api/letters');

test('letter validation accepts the supported authors and required fields', () => {
  assert.equal(validateLetter({
    author: 'Adrian',
    title: 'Hello',
    body: 'A shared message'
  }), null);
});

test('letter validation rejects unknown authors and missing fields', () => {
  assert.equal(validateLetter({ author: 'Unknown', title: 'Hello', body: 'Message' }),
    'Choose Adrian or Nhamy.');
  assert.equal(validateLetter({ author: 'Nhamy', title: '', body: 'Message' }),
    'A letter title is required.');
  assert.equal(validateLetter({ author: 'Nhamy', title: 'Hello', body: '' }),
    'A letter message is required.');
});

test('server serves the page and handles the letters API', async (t) => {
  const dataFile = path.join(__dirname, '..', 'data', 'letters.json');
  let original;
  try {
    original = await fs.readFile(dataFile, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  await fs.writeFile(dataFile, '[]', 'utf8');

  t.after(async () => {
    if (original === undefined) await fs.unlink(dataFile).catch(() => {});
    else await fs.writeFile(dataFile, original, 'utf8');
  });

  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const pageResponse = await fetch(`${baseUrl}/`);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /My Moves|For You, Jo/);

  const postResponse = await fetch(`${baseUrl}/api/letters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ author: 'Adrian', title: 'Test letter', body: 'Hello!' })
  });
  assert.equal(postResponse.status, 201);
  const posted = await postResponse.json();
  assert.equal(posted.letter.title, 'Test letter');

  const listResponse = await fetch(`${baseUrl}/api/letters`);
  assert.equal(listResponse.status, 200);
  const list = await listResponse.json();
  assert.equal(list.letters.length, 1);
});

test('Vercel API reports missing persistent storage configuration', async () => {
  const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
  const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const response = createMockResponse();
  try {
    await lettersHandler({ method: 'GET' }, response);
    assert.equal(response.statusCode, 503);
    assert.match(JSON.parse(response.body).error, /Upstash Redis/);
  } finally {
    if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
    if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
  }
});

test('Vercel API persists and reads letters through Redis', async (t) => {
  const oldUrl = process.env.UPSTASH_REDIS_REST_URL;
  const oldToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const oldFetch = global.fetch;
  const stored = [];
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  global.fetch = async (url, options) => {
    assert.equal(url, process.env.UPSTASH_REDIS_REST_URL);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    const [command, key, ...args] = JSON.parse(options.body);
    assert.equal(key, 'my-moves:letters');
    if (command === 'RPUSH') stored.push(args[0]);
    return new Response(JSON.stringify({ result: command === 'LRANGE' ? stored : stored.length }));
  };
  t.after(() => {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = oldUrl;
    if (oldToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = oldToken;
  });

  const postResponse = createMockResponse();
  await lettersHandler({
    method: 'POST',
    body: { author: 'Nhamy', title: ' Saved ', body: ' Hello ' }
  }, postResponse);
  assert.equal(postResponse.statusCode, 201);
  assert.equal(JSON.parse(postResponse.body).letter.title, 'Saved');

  const getResponse = createMockResponse();
  await lettersHandler({ method: 'GET' }, getResponse);
  assert.equal(getResponse.statusCode, 200);
  assert.equal(JSON.parse(getResponse.body).letters[0].body, 'Hello');
});

function createMockResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.body = body;
    }
  };
}
