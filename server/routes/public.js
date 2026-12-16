const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { validate } = require('../errors');
const { listProducts } = require('../products');
const { contactLimiter } = require('../security');

const router = express.Router();

router.get('/products', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await listProducts(true));
});

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(200),
  message: z.string().trim().min(1, 'Write a message.').max(2000)
});

router.post('/contact', contactLimiter, async (req, res) => {
  if (req.body && req.body.website) return res.json({ ok: true }); // hidden field: only bots fill it
  const { name, email, message } = validate(contactSchema, req.body);
  await db.query('INSERT INTO inquiries (name, email, message) VALUES ($1, $2, $3)', [name, email, message]);
  res.status(201).json({ ok: true });
});

module.exports = router;
