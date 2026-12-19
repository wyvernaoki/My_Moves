const { createLetter, validateLetter } = require('../lib/letters');

function sendJson(response, statusCode, body) {
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(body));
}

function getRedisConfig() {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  };
}

async function redisCommand(config, command) {
  const response = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });
  const result = await response.json();
  if (!response.ok || result.error) {
    throw new Error(result.error || `Redis request failed (${response.status})`);
  }
  return result.result;
}

module.exports = async function lettersHandler(request, response) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  const config = getRedisConfig();
  if (!config.url || !config.token) {
    sendJson(response, 503, {
      error: 'Letters storage is not configured. Connect Upstash Redis in Vercel and redeploy.'
    });
    return;
  }

  try {
    if (request.method === 'GET') {
      const entries = await redisCommand(config, ['LRANGE', 'my-moves:letters', '0', '-1']);
      const letters = entries.map(entry => JSON.parse(entry));
      sendJson(response, 200, { letters });
      return;
    }

    let value = request.body;
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch {
        sendJson(response, 400, { error: 'Invalid JSON.' });
        return;
      }
    }
    const validationError = validateLetter(value);
    if (validationError) {
      sendJson(response, 400, { error: validationError });
      return;
    }

    const letter = createLetter(value);
    await redisCommand(config, ['RPUSH', 'my-moves:letters', JSON.stringify(letter)]);
    sendJson(response, 201, { letter });
  } catch (error) {
    console.error('Letters API failed:', error);
    sendJson(response, 500, { error: 'The letters service could not complete the request.' });
  }
};

module.exports.redisCommand = redisCommand;
