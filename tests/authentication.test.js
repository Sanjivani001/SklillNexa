const assert = require('node:assert/strict');
const path = require('node:path');
const { once } = require('node:events');
const test = require('node:test');
const bcrypt = require('bcrypt');
const express = require('express');
const User = require('../models/User');
const webRoutes = require('../routes/webRoutes');
const { isAuthenticated } = require('../middleware/auth');

const hashWithModelMiddleware = async (user) => new Promise((resolve, reject) => {
  User.schema.s.hooks.execPre('save', user, [], (error) => {
    if (error) return reject(error);
    return resolve(user);
  });
});

const createAuthTestApp = () => {
  const app = express();
  const sessions = new Map();
  let sessionSequence = 0;

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    const cookie = req.headers.cookie || '';
    const sessionId = cookie.match(/skillnexa_test=([^;]+)/);
    const createSession = (id, values = {}) => {
      const session = { ...values };
      session.regenerate = (callback) => {
        if (id) sessions.delete(id);
        const newId = `test-session-${++sessionSequence}`;
        req.session = createSession(newId);
        callback(null);
      };
      session.save = (callback) => {
        sessions.set(id, {
          userId: session.userId,
          user: session.user
        });
        res.setHeader('Set-Cookie', `skillnexa_test=${id}; Path=/; HttpOnly; SameSite=Lax`);
        callback(null);
      };
      session.destroy = (callback) => {
        if (id) sessions.delete(id);
        req.session = null;
        callback(null);
      };
      return session;
    };

    const id = sessionId ? decodeURIComponent(sessionId[1]) : undefined;
    req.session = createSession(id, id ? sessions.get(id) : undefined);
    res.locals.isAuthenticated = !!(req.session && req.session.userId);
    res.locals.currentUser = req.session && req.session.user ? req.session.user : null;
    next();
  });
  app.use(webRoutes);
  app.get('/test-protected', isAuthenticated, (req, res) => {
    res.json({ userId: req.session.userId });
  });

  return { app, sessions };
};

const startTestServer = async (app) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
};

test('registration hashes passwords and persists a regenerated authenticated session', async () => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  const { app, sessions } = createAuthTestApp();
  let createdUser;
  User.findOne = async () => null;
  User.create = async (data) => {
    createdUser = await hashWithModelMiddleware(new User(data));
    return createdUser;
  };
  const server = await startTestServer(app);

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        fullName: 'Test Student',
        email: 'TEST@example.invalid',
        password: 'unit-test-password'
      }),
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/dashboard');
    assert.notEqual(createdUser.password, 'unit-test-password');
    assert.equal(await bcrypt.compare('unit-test-password', createdUser.password), true);

    const cookie = response.headers.get('set-cookie').split(';')[0];
    assert.equal(sessions.size, 1);
    const protectedResponse = await fetch(`http://127.0.0.1:${server.address().port}/test-protected`, {
      headers: { cookie }
    });
    assert.equal(protectedResponse.status, 200);
    assert.equal((await protectedResponse.json()).userId, createdUser._id.toString());
  } finally {
    server.close();
    await once(server, 'close');
    User.findOne = originalFindOne;
    User.create = originalCreate;
  }
});

test('login rejects unknown users and wrong passwords, then accepts valid credentials', async () => {
  const originalFindOne = User.findOne;
  const user = await hashWithModelMiddleware(new User({
    fullName: 'Test Student',
    email: 'student@example.invalid',
    password: 'correct-test-password'
  }));
  User.findOne = async ({ email }) => (email === user.email ? user : null);
  const { app } = createAuthTestApp();
  const server = await startTestServer(app);

  try {
    for (const [email, password] of [
      ['unknown@example.invalid', 'wrong-password'],
      [user.email, 'wrong-password']
    ]) {
      const invalidResponse = await fetch(`http://127.0.0.1:${server.address().port}/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ email, password }),
        redirect: 'manual'
      });
      assert.equal(invalidResponse.status, 401);
      assert.match(await invalidResponse.text(), /Invalid email or password\./);
    }

    const validResponse = await fetch(`http://127.0.0.1:${server.address().port}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: user.email, password: 'correct-test-password' }),
      redirect: 'manual'
    });
    assert.equal(validResponse.status, 302);
    assert.equal(validResponse.headers.get('location'), '/dashboard');
    assert.ok(validResponse.headers.get('set-cookie').includes('HttpOnly'));
  } finally {
    server.close();
    await once(server, 'close');
    User.findOne = originalFindOne;
  }
});
