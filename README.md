# Iksina – secure catalog website

Customers browse fabrics on a fast, mobile-friendly site (English / አማርኛ).
The owner logs in at `/admin` to add, edit and delete products and photos.

```
iksina/
├─ server/            the backend (Node.js + Express)
│  ├─ index.js          starts the server, security headers, sessions
│  ├─ routes/auth.js    login, logout, change password
│  ├─ routes/admin.js   create / edit / delete products and photos (admin only)
│  ├─ routes/public.js  product list + contact form (anyone)
│  ├─ images.js         checks, resizes and compresses uploaded photos
│  └─ security.js       login check, CSRF check, rate limits
├─ db/schema.sql      PostgreSQL tables
├─ scripts/           database setup + create-admin tools
├─ public/            what the browser receives
│  ├─ index.html, admin.html
│  ├─ css/ (base, site, admin)
│  └─ js/  (site, gallery, admin, i18n, helpers)
└─ uploads/           processed product photos (created automatically)
```

## 1. Run it on your computer

You need **Node.js 20+** and **PostgreSQL 13+**.

1. Create the database (in `psql`):
   ```sql
   CREATE USER iksina_user WITH PASSWORD 'choose-a-password';
   CREATE DATABASE iksina OWNER iksina_user;
   ```
2. In this folder:
   ```bash
   npm install
   cp .env.example .env      # then open .env and fill it in
   npm run db:init           # creates the tables
   npm run admin:create      # asks for the admin username + password (12+ characters)
   npm run dev
   ```
3. Open http://localhost:3000 (website) and http://localhost:3000/admin (admin panel).

Put the client's `iksina-logo.png` and `iksina-favicon.png` in `public/images/`.
Replace the placeholder email, phone and Telegram in the footer of `public/index.html`.

## 2. Put it online

You need a host that runs Node.js, a PostgreSQL database, **HTTPS**, and a **persistent disk** for `uploads/`.

- Set `NODE_ENV=production`, `DATABASE_URL`, `SESSION_SECRET` (long random text) and `TRUST_PROXY=1`
  (if the host puts a proxy in front, which almost all do). Use `DATABASE_SSL=true` for hosted databases.
- Run `npm install --omit=dev`, `npm run db:init`, `npm run admin:create`, then `npm start`.
- No terminal on the host? Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` once, run `npm run admin:create`, then delete both variables.
- **Photos live on disk.** Hosts with temporary disks (many free plans) erase them on every restart. Attach a persistent disk and point `UPLOAD_DIR` to it.

## 3. What protects it

| Need | How |
|---|---|
| Passwords | Hashed with Argon2id on the server. Plain passwords are never stored. |
| Login attacks | 5 tries per username and 10 per IP per 15 minutes; same error for wrong user or password. |
| Sessions | Random id in an HttpOnly, SameSite=Strict, Secure cookie, stored in PostgreSQL. New id at login. Expires after 8 hours idle. Changing the password logs out other devices. |
| Admin only | One gate in `routes/admin.js`: every admin request needs a valid session, and every change also needs a CSRF token. |
| Photos | Real file contents are checked (not the name). Only JPG/PNG/WebP, 10 MB, size limits. Re-encoded to WebP in 3 sizes, location data removed, random file names. |
| Page attacks | Strict Content-Security-Policy, all text inserted as text (no HTML injection), all input validated on the server. |
| Spam | Contact form is rate limited and has a hidden spam trap. |

## 4. Good to know

- One admin account. To reset a forgotten password run `npm run admin:create` with the same username.
- Rate limits are kept in memory, which is right for one server. Running several copies needs a shared store.
- The Amharic text added for new buttons and messages should be checked by a native speaker (`public/js/i18n.js`).


## Product publishing behavior

New products are created as drafts. Their photos are uploaded and ordered before the admin presses **Publish product**. The public catalog API returns published products only. Existing products are kept published when the database schema is upgraded. Amharic translations and descriptions are optional; the public site falls back to English when a translation is empty.

The public catalog API is not cached, and an already-open customer catalog checks for updates every 30 seconds while its browser tab is visible.
