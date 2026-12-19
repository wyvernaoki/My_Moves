const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createServer, validateLetter } = require('../server');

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
