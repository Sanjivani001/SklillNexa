const express = require('express');
app.set('trust proxy', 1);
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const dotenv = require('dotenv');
const session = require('express-session');
const MongoStore = require('connect-mongo').MongoStore;
const getSessionSecret = require('./config/sessionSecret');

const webRoutes = require('./routes/webRoutes');
const profileRoutes = require('./routes/profileRoutes');
const apiRoutes = require('./routes/apiRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const assessmentRoutes = require('./routes/assessmentRoutes');
const careerRoutes = require('./routes/careerRoutes');
const companionRoutes = require('./routes/companionRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const readinessRoutes = require('./routes/readinessRoutes');

dotenv.config();

const sessionSecret = getSessionSecret();
const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)
    && ['/forgot-password', '/verify-otp', '/reset-password'].includes(req.path)) {
    const supplied = String(req.body && req.body._csrf || '');
    const expected = String(req.session && req.session.csrfToken || '');
    const a = Buffer.from(supplied);
    const b = Buffer.from(expected);
    if (!a.length || a.length !== b.length || !require('crypto').timingSafeEqual(a, b)) {
      return res.status(403).send('Invalid request token. Refresh the page and try again.');
    }
  }
  return next();
});
const csrfSafeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

const sessionAge = Number(process.env.SESSION_MAX_AGE || 24 * 60 * 60 * 1000);

const sessionStore = MongoStore.create({
  mongoUrl: process.env.MONGODB_URI,
  collectionName: 'sessions',
  ttl: Math.floor(sessionAge / 1000)
});

app.use(session({
  name: process.env.SESSION_NAME || 'skillnexa.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: sessionAge
  }
}));

app.set('sessionStore', sessionStore);

app.use((req, res, next) => {
  res.locals.isAuthenticated = !!(req.session && req.session.userId);
  res.locals.currentUser = req.session && req.session.user ? req.session.user : null;
  next();
});

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

app.use('/', webRoutes);
app.use('/profile', profileRoutes);
app.use('/api', apiRoutes);
app.use('/resume', resumeRoutes());
app.use('/', assessmentRoutes);
app.use('/', careerRoutes);
app.use('/api/companion', companionRoutes);
app.use('/analytics', analyticsRoutes);
app.use('/readiness', readinessRoutes);

app.use((req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.status = 404;
  next(error);
});

app.use((err, req, res, next) => {
  const statusCode = err.status || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Something went wrong on the server.'
    : err.message;

  res.status(statusCode).render('errors/404', {
    title: 'SkillNexa | Error',
    statusCode,
    message
  });
});

module.exports = app;
