// Creates the administrator account (or resets its password).
//   npm run admin:create
// On hosts without a terminal, set ADMIN_USERNAME and ADMIN_PASSWORD once, run it, then remove them.
const readline = require('readline');
const { Writable } = require('stream');
const argon2 = require('argon2');
const { pool } = require('../server/db');

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const output = hidden ? new Writable({ write: (c, e, cb) => cb() }) : process.stdout;
    const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
    if (hidden) process.stdout.write(question);
    rl.question(hidden ? '' : question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

(async () => {
  try {
    const username = (process.env.ADMIN_USERNAME || (await ask('Admin username: '))).trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error('Username: 3-32 characters, letters, numbers, . _ - only.');

    let password = process.env.ADMIN_PASSWORD;
    if (!password) {
      password = await ask('Password (min 12 characters): ', true);
      if (password !== (await ask('Repeat password: ', true))) throw new Error('Passwords do not match.');
    }
    if (password.length < 12 || password.length > 128) throw new Error('Password must be 12-128 characters.');

    const hash = await argon2.hash(password);
    const { rows } = await pool.query(
      `INSERT INTO admins (username, password_hash) VALUES ($1, $2)
       ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [username, hash]
    );
    await pool.query(`DELETE FROM "session" WHERE (sess->>'adminId') = $1::text`, [String(rows[0].id)]).catch(() => {});
    console.log(`Admin "${username}" is ready.`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
