const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const multer = require('multer');
const morgan = require('morgan');
const config = require('./config');
const { pool } = require('./db');
const { apiLimiter } = require('./security');

fs.mkdirSync(config.uploadDir, { recursive: true });

const app = express();
app.disable('x-powered-by');
if (config.trustProxy !== false) app.set('trust proxy', config.trustProxy);
else if (config.isProd) console.warn('WARNING: production without TRUST_PROXY. Behind an HTTPS proxy, set TRUST_PROXY=1 or admin login will not work.');

// Security headers. The content policy only lets the page load its own scripts,
// styles and images, which blocks most cross-site scripting attacks.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      ...(config.isProd ? { upgradeInsecureRequests: [] } : {})
    }
  }
}));
app.use(morgan('dev')); 
app.use(compression());
app.use(express.json({ limit: '50kb' }));

app.use(session({
  store: new PgSession({ pool, tableName: 'session', createTableIfMissing: true }),
  name: 'iksina.sid',
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false, // visitors who never log in get no session at all
  rolling: true,            // activity extends the session
  cookie: {
    httpOnly: true,         // JavaScript cannot read the cookie
    secure: config.isProd,  // HTTPS only in production
    sameSite: 'strict',
    maxAge: config.sessionHours * 60 * 60 * 1000
  }
}));

app.get('/healthz', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
});

// Processed product photos: names are random, so they can be cached for a year.
app.use('/uploads', express.static(config.uploadDir, { maxAge: '365d', immutable: true, index: false, dotfiles: 'ignore' }));

app.use('/api', apiLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/public'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Keep the admin page out of search engines.
app.use('/admin', (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });

app.use(express.static(path.join(__dirname, '..', 'public'), {
  extensions: ['html'], // /admin -> admin.html
  maxAge: config.isProd ? '1h' : 0,
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); }
}));
app.use((req, res) => res.status(404).type('text').send('Page not found'));

// One place that turns errors into friendly JSON answers.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.expose) return res.status(err.status).json({ error: err.message });
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'That photo is larger than 10 MB.' : 'The upload was rejected.';
    return res.status(400).json({ error: msg });
  }
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Invalid request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const server = app.listen(config.port,'0.0.0.0', () => console.log(`Iksina is running on http://0.0.0.0:${config.port}`));
const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
