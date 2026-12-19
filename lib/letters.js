const { randomUUID } = require('node:crypto');

function validateLetter(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Invalid letter.';
  if (!['Adrian', 'Nhamy'].includes(value.author)) return 'Choose Adrian or Nhamy.';
  if (typeof value.title !== 'string' || !value.title.trim()) return 'A letter title is required.';
  if (typeof value.body !== 'string' || !value.body.trim()) return 'A letter message is required.';
  if (value.title.trim().length > 120) return 'The title is too long.';
  if (value.body.trim().length > 5000) return 'The letter is too long.';
  return null;
}

function createLetter(value) {
  return {
    id: randomUUID(),
    author: value.author,
    title: value.title.trim(),
    body: value.body.trim(),
    createdAt: new Date().toISOString()
  };
}

module.exports = { createLetter, validateLetter };
