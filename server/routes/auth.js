const crypto = require('crypto');
const express = require('express');
const argon2 = require('argon2');
const { z } = require('zod');
const db = require('../db');
const { validate, HttpError } = require('../errors');
const { requireAdmin, requireCsrf, loginIpLimiter, loginUserLimiter } = require('../security');

const router = express.Router();

// Used so a wrong username takes as long as a wrong password (no user guessing).
const dummyHash = argon2.hash(crypto.randomBytes(16).toString('hex'));

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200)
});
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12, 'New password must be at least 12 characters.').max(128)
});

const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
const destroy = (req) => new Promise((resolve) => req.session.destroy(() => resolve()));

// Starts a brand-new session id (prevents session fixation) with a fresh CSRF token.
async function startSession(req, adminId) {
  await regenerate(req);
  req.session.adminId = adminId;
  req.session.csrf = crypto.randomBytes(32).toString('hex');
}

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

router.get('/me', async (req, res) => {
  if (!req.session || !req.session.adminId) return res.json({ authenticated: false });
  const { rows } = await db.query('SELECT username FROM admins WHERE id = $1', [req.session.adminId]);
  if (!rows[0]) { await destroy(req); return res.json({ authenticated: false }); }
  res.json({ authenticated: true, username: rows[0].username, csrfToken: req.session.csrf });
});

router.post('/login', loginIpLimiter, loginUserLimiter, async (req, res) => {
  const { username, password } = validate(loginSchema, req.body);
  const { rows } = await db.query('SELECT id, username, password_hash FROM admins WHERE username = $1', [username.toLowerCase()]);
  const admin = rows[0];

  const valid = await argon2.verify(admin ? admin.password_hash : await dummyHash, password).catch(() => false);
  if (!admin || !valid) throw new HttpError(401, 'Username or password is incorrect.');

  await startSession(req, admin.id);
  res.json({ username: admin.username, csrfToken: req.session.csrf });
});

router.post('/logout', requireAdmin, requireCsrf, async (req, res) => {
  await destroy(req);
  res.clearCookie('iksina.sid');
  res.json({ ok: true });
});

router.post('/password', requireAdmin, requireCsrf, async (req, res) => {
  const { currentPassword, newPassword } = validate(passwordSchema, req.body);
  const id = req.session.adminId;
  const { rows } = await db.query('SELECT password_hash FROM admins WHERE id = $1', [id]);
  const ok = rows[0] && (await argon2.verify(rows[0].password_hash, currentPassword).catch(() => false));
  if (!ok) throw new HttpError(400, 'Current password is incorrect.');
  if (newPassword === currentPassword) throw new HttpError(400, 'Choose a password you have not used before.');

  await db.query('UPDATE admins SET password_hash = $1 WHERE id = $2', [await argon2.hash(newPassword), id]);
  // Log this admin out everywhere else, then continue with a fresh session here.
  await db.query(`DELETE FROM "session" WHERE (sess->>'adminId') = $1::text`, [String(id)]);
  await startSession(req, id);
  res.json({ ok: true, csrfToken: req.session.csrf });
});

module.exports = router;
