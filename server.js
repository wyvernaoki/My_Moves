const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const PUBLIC_DIR = __dirname;
const DATA_FILE = path.join(__dirname, 'data', 'letters.json');
const PORT = Number(process.env.PORT) || 3000;

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

async function readLetters() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const letters = JSON.parse(raw);
    return Array.isArray(letters) ? letters : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeLetters(letters) {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  const temporaryFile = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.writeFile(temporaryFile, JSON.stringify(letters, null, 2), 'utf8');
  await fs.rename(temporaryFile, DATA_FILE);
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 64 * 1024) throw new Error('Request is too large');
  }
  return body ? JSON.parse(body) : {};
}

function validateLetter(value) {
  if (!value || typeof value !== 'object') return 'Invalid letter.';
  if (!['Adrian', 'Nhamy'].includes(value.author)) return 'Choose Adrian or Nhamy.';
  if (typeof value.title !== 'string' || !value.title.trim()) return 'A letter title is required.';
  if (typeof value.body !== 'string' || !value.body.trim()) return 'A letter message is required.';
  if (value.title.trim().length > 120) return 'The title is too long.';
  if (value.body.trim().length > 5000) return 'The letter is too long.';
  return null;
}

async function handleApi(request, response, pathname) {
  if (request.method === 'GET' && pathname === '/api/letters') {
    const letters = await readLetters();
    sendJson(response, 200, { letters });
    return true;
  }

  if (request.method === 'POST' && pathname === '/api/letters') {
    let value;
    try {
      value = await readJson(request);
    } catch (error) {
      sendJson(response, 400, { error: error instanceof SyntaxError ? 'Invalid JSON.' : error.message });
      return true;
    }

    const validationError = validateLetter(value);
    if (validationError) {
      sendJson(response, 400, { error: validationError });
      return true;
    }

    const letters = await readLetters();
    const letter = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      author: value.author,
      title: value.title.trim(),
      body: value.body.trim(),
      createdAt: new Date().toISOString()
    };
    letters.push(letter);
    await writeLetters(letters);
    sendJson(response, 201, { letter });
    return true;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API route not found.' });
    return true;
  }
  return false;
}

async function serveStatic(response, pathname) {
  const requestedPath = pathname === '/' ? '/index.html' : pathname;
  const decodedPath = decodeURIComponent(requestedPath);
  const filePath = path.resolve(PUBLIC_DIR, `.${decodedPath}`);

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
    });
    response.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    } else {
      throw error;
    }
  }
}

function createServer() {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/') ||
          (request.method === 'GET' && url.pathname === '/api/letters') ||
          (request.method === 'POST' && url.pathname === '/api/letters')) {
        await handleApi(request, response, url.pathname);
        return;
      }
      await serveStatic(response, url.pathname);
    } catch (error) {
      console.error(error);
      if (!response.headersSent) sendJson(response, 500, { error: 'Internal server error.' });
      else response.end();
    }
  });
}

if (require.main === module) {
  createServer().listen(PORT, '0.0.0.0', () => {
    console.log(`My Moves is running at http://localhost:${PORT}`);
  });
}

module.exports = { createServer, readLetters, writeLetters, validateLetter };
