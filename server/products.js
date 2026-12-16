const db = require('./db');

const SELECT = `
  SELECT p.id, p.name_en, p.name_am, p.category, p.availability, p.price,
         p.desc_en, p.desc_am, p.created_at, p.status,
         COALESCE(
           json_agg(
             json_build_object('id', i.id, 'key', i.file_key, 'width', i.width, 'height', i.height, 'widths', i.widths)
             ORDER BY i.position, i.created_at
           ) FILTER (WHERE i.id IS NOT NULL),
           '[]'::json
         ) AS images
  FROM products p
  LEFT JOIN product_images i ON i.product_id = p.id`;

function toDto(row) {
  return {
    id: row.id,
    nameEn: row.name_en,
    nameAm: row.name_am || '',
    category: row.category,
    availability: row.availability,
    price: row.price || '',
    descEn: row.desc_en || '',
    descAm: row.desc_am || '',
    status: row.status,
    createdAt: row.created_at,
    images: row.images.map((img) => ({
      id: img.id,
      width: img.width,
      height: img.height,
      variants: img.widths.map((w) => ({ w, url: `/uploads/${img.key}-${w}.webp` }))
    }))
  };
}

async function query(where, params) {
  const { rows } = await db.query(`${SELECT} ${where} GROUP BY p.id ORDER BY p.created_at DESC`, params);
  return rows.map(toDto);
}

module.exports = {
  listProducts: (publishedOnly = false) => query(publishedOnly ? "WHERE p.status = 'published'" : '', []),
  getProduct: async (id) => (await query('WHERE p.id = $1', [id]))[0] || null
};
