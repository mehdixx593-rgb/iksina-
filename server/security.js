const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

// Only logged-in administrators may pass.
function requireAdmin(req, res, next) {
  if (req.session && req.session.adminId) return next();
  res.status(401).json({ error: 'Please log in.' });
}

// CSRF protection: every change (POST/PUT/DELETE) must carry the secret token
// that the server gave this session. Other websites cannot read it.
function requireCsrf(req, res, next) {
  const sent = Buffer.from(req.get('x-csrf-token') || '');
  const expected = Buffer.from((req.session && req.session.csrf) || '');
  if (!expected.length || sent.length !== expected.length || !crypto.timingSafeEqual(sent, expected)) {
    return res.status(403).json({ error: 'Security check failed. Refresh the page and try again.' });
  }
  next();
}

const limiter = (windowMinutes, limit, message, extra = {}) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: message },
    ...extra
  });

module.exports = {
  requireAdmin,
  requireCsrf,
  // general protection for the whole API
  apiLimiter: limiter(15, 600, 'Too many requests. Please slow down.'),
  // login: limited per visitor IP *and* per username (stops password guessing)
  loginIpLimiter: limiter(15, 10, 'Too many login attempts. Try again in 15 minutes.', {
    skipSuccessfulRequests: true
  }),
  loginUserLimiter: limiter(15, 5, 'Too many login attempts. Try again in 15 minutes.', {
    skipSuccessfulRequests: true,
    keyGenerator: (req) => 'user:' + String((req.body && req.body.username) || '').toLowerCase().slice(0, 64)
  }),
  contactLimiter: limiter(60, 5, 'Too many messages sent. Please try again later.')
};
