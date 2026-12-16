const path = require('path');
require('dotenv').config();

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name) {
  const value = env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example`);
  return value;
}

const sessionSecret = required('SESSION_SECRET');
if (sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters long.');

let trustProxy = false;
if (env.TRUST_PROXY) trustProxy = Number.isNaN(Number(env.TRUST_PROXY)) ? env.TRUST_PROXY : Number(env.TRUST_PROXY);

module.exports = {
  isProd,
  port: Number(env.PORT) || 3000,
  databaseUrl: required('DATABASE_URL'),
  databaseSsl: env.DATABASE_SSL === 'true',
  sessionSecret,
  trustProxy,
  uploadDir: path.resolve(env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads')),
  sessionHours: 8,
  limits: {
    maxImageBytes: 10 * 1024 * 1024, // per uploaded photo
    maxImagesPerProduct: 10,
    maxInputPixels: 50_000_000,      // rejects "decompression bomb" images
    minImageSide: 200
  },
  imageWidths: [480, 960, 1600]      // sizes generated for every photo
};
