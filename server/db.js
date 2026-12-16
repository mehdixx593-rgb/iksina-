const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
  connectionString: config.databaseUrl,
  // Most hosted databases use certificates that Node can't verify by default.
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 10
});
pool.on('error', (err) => console.error('PostgreSQL pool error:', err.message));

module.exports = { pool, query: (text, params) => pool.query(text, params) };
