const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const connectDB = require('../config/db');

test('database connection failures do not log or rethrow connection credentials', async () => {
  const originalConnect = mongoose.connect;
  const originalConsoleError = console.error;
  const originalUri = process.env.MONGODB_URI;
  const originalNodeEnv = process.env.NODE_ENV;
  const credentialMarker = 'unit-test-only-secret-marker';
  const messages = [];

  process.env.MONGODB_URI = `mongodb://user:${credentialMarker}@example.invalid/skillnexa`;
  process.env.NODE_ENV = 'development';
  mongoose.connect = async () => {
    throw new Error(`Connection failed for ${process.env.MONGODB_URI}`);
  };
  console.error = (...args) => messages.push(args.join(' '));

  try {
    await assert.rejects(connectDB(), {
      message: 'MongoDB connection failed. Check the connection configuration.'
    });
    assert.doesNotMatch(messages.join(' '), new RegExp(credentialMarker));
    assert.equal(messages.length, 1);
  } finally {
    mongoose.connect = originalConnect;
    console.error = originalConsoleError;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});
