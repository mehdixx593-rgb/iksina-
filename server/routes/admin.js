const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { HttpError, validate } = require('../errors');
const { requireAdmin, requireCsrf } = require('../security');
const { processImage, removeImageFiles } = require('../images');
const { listProducts, getProduct } = require('../products');

const router = express.Router();

// ONE gate for everything in this file: you must be a logged-in admin, and
// every change (anything except GET) must also carry the CSRF token.
router.use(requireAdmin);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  return req.method === 'GET' ? next() : requireCsrf(req, res, next);
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.limits.maxImageBytes, files: 6 },
  fileFilter: (req, file, cb) =>
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
      ? cb(null, true)
      : cb(new HttpError(400, 'Only JPG, PNG or WebP photos are allowed.'))
});

const uuid = z.string().uuid();
const idParam = (value) => {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, 'Not found.');
  return parsed.data;
};

const productSchema = z.object({
  nameEn: z.string().trim().min(1, 'Enter the English name.').max(120),
  nameAm: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().min(1, 'Enter a category.').max(60),
  availability: z.enum(['Available', 'Out of stock', 'Coming soon']),
  price: z.string().trim().max(60).optional().default(''),
  descEn: z.string().trim().max(2000).optional().default(''),
  descAm: z.string().trim().max(2000).optional().default('')
});
const productValues = (d) => [d.nameEn, d.nameAm || null, d.category, d.availability, d.price || null, d.descEn || null, d.descAm || null];

/* ---------- products ---------- */

router.get('/products', async (req, res) => res.json(await listProducts()));

router.post('/products', async (req, res) => {
  const data = validate(productSchema, req.body);
  const { rows } = await db.query(
    `INSERT INTO products (name_en, name_am, category, availability, price, desc_en, desc_am, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft') RETURNING id`,
    productValues(data)
  );
  res.status(201).json(await getProduct(rows[0].id));
});

router.put('/products/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const data = validate(productSchema, req.body);
  const { rowCount } = await db.query(
    `UPDATE products SET name_en = $1, name_am = $2, category = $3, availability = $4,
            price = $5, desc_en = $6, desc_am = $7, updated_at = now()
     WHERE id = $8`,
    [...productValues(data), id]
  );
  if (!rowCount) throw new HttpError(404, 'Product not found.');
  res.json(await getProduct(id));
});

router.post('/products/:id/publish', async (req, res) => {
  const id = idParam(req.params.id);
  const { rows: [product] } = await db.query(
    `SELECT p.id, COUNT(i.id)::int AS image_count
     FROM products p LEFT JOIN product_images i ON i.product_id = p.id
     WHERE p.id = $1 GROUP BY p.id`, [id]
  );
  if (!product) throw new HttpError(404, 'Product not found.');
  if (product.image_count < 1) throw new HttpError(400, 'Add at least one photo before publishing.');
  await db.query("UPDATE products SET status = 'published', updated_at = now() WHERE id = $1", [id]);
  res.json(await getProduct(id));
});

router.delete('/products/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const { rows: images } = await db.query('SELECT file_key, widths FROM product_images WHERE product_id = $1', [id]);
  const { rowCount } = await db.query('DELETE FROM products WHERE id = $1', [id]); // photos rows cascade
  if (!rowCount) throw new HttpError(404, 'Product not found.');
  await Promise.all(images.map((img) => removeImageFiles(img.file_key, img.widths)));
  res.json({ ok: true });
});

/* ---------- product photos ---------- */

router.post('/products/:id/images', upload.array('images', 6), async (req, res) => {
  const id = idParam(req.params.id);
  const files = req.files || [];
  if (!files.length) throw new HttpError(400, 'Choose a photo to upload.');

  const { rows: found } = await db.query('SELECT 1 FROM products WHERE id = $1', [id]);
  if (!found.length) throw new HttpError(404, 'Product not found.');
  const { rows: [count] } = await db.query('SELECT COUNT(*)::int AS n FROM product_images WHERE product_id = $1', [id]);
  if (count.n + files.length > config.limits.maxImagesPerProduct) {
    throw new HttpError(400, `A product can have at most ${config.limits.maxImagesPerProduct} photos.`);
  }

  const created = [];
  for (const file of files) {
    const img = await processImage(file.buffer); // validates + resizes + compresses
    try {
      const { rows } = await db.query(
        `INSERT INTO product_images (product_id, file_key, width, height, widths, position)
         VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(position) + 1, 0) FROM product_images WHERE product_id = $1))
         RETURNING id`,
        [id, img.key, img.width, img.height, img.widths]
      );
      created.push({ id: rows[0].id });
    } catch (err) {
      await removeImageFiles(img.key, img.widths);
      throw err;
    }
  }
  res.status(201).json({ created });
});

// Body: { order: [imageId, ...] } - the first one becomes the main photo.
router.put('/products/:id/images/order', async (req, res) => {
  const id = idParam(req.params.id);
  const { order } = validate(z.object({ order: z.array(uuid).max(config.limits.maxImagesPerProduct) }), req.body);
  const { rows } = await db.query('SELECT id FROM product_images WHERE product_id = $1', [id]);
  const existing = new Set(rows.map((r) => r.id));
  if (order.length !== existing.size || new Set(order).size !== order.length || !order.every((x) => existing.has(x))) {
    throw new HttpError(400, 'The photo list does not match this product.');
  }
  await db.query(
    `UPDATE product_images AS i SET position = o.pos
     FROM (SELECT x.id, x.n - 1 AS pos FROM unnest($2::uuid[]) WITH ORDINALITY AS x(id, n)) AS o
     WHERE i.id = o.id AND i.product_id = $1`,
    [id, order]
  );
  res.json({ ok: true });
});

router.delete('/products/:id/images/:imageId', async (req, res) => {
  const id = idParam(req.params.id);
  const imageId = idParam(req.params.imageId);
  const { rows } = await db.query(
    'DELETE FROM product_images WHERE id = $1 AND product_id = $2 RETURNING file_key, widths',
    [imageId, id]
  );
  if (!rows[0]) throw new HttpError(404, 'Photo not found.');
  await removeImageFiles(rows[0].file_key, rows[0].widths);
  res.json({ ok: true });
});

/* ---------- customer messages ---------- */

router.get('/inquiries', async (req, res) => {
  const { rows } = await db.query('SELECT id, name, email, message, created_at FROM inquiries ORDER BY created_at DESC LIMIT 200');
  res.json(rows.map((r) => ({ id: r.id, name: r.name, email: r.email, message: r.message, createdAt: r.created_at })));
});

router.delete('/inquiries/:id', async (req, res) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!id.success) throw new HttpError(404, 'Not found.');
  await db.query('DELETE FROM inquiries WHERE id = $1', [id.data]);
  res.json({ ok: true });
});

module.exports = router;
