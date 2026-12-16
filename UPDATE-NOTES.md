# Iksina update notes

This update keeps the existing Node.js, Express, PostgreSQL, Sharp, authentication, public catalog, gallery, and customer inquiry architecture.

## Changes

- Simplified the admin product list and added a prominent Add product action.
- Replaced the visible file-input control with a single **Choose photos** button. Multiple selection, previews, ordering, main-photo selection, and removal remain available.
- Made Amharic product name and both descriptions optional. The English product name and category remain required.
- Kept the existing automatic client-side photo shrinking and server-side Sharp validation, orientation correction, WebP conversion, compression, and 480/960/1600 variants.
- Added draft/published product status. New products are drafts until their photos are uploaded and ordered, then the Publish action makes them public.
- The public product API returns published products only. Existing products are migrated as published.
- Disabled product API caching and added a 30-second refresh for customer catalog pages that remain open and visible.
- Improved admin layout and controls for phone-sized screens.
- Backup implementation was intentionally left out of this update.

## Apply the update

1. Extract this ZIP over a copy of your project (keep your existing `.env` and uploads).
2. From the project directory, run:

   ```bash
   npm install
   npm run db:init
   npm run dev
   ```

3. Open `/admin`, log in, and test creating a product with multiple photos.
4. Confirm it appears in the public catalog after publishing.
5. Test editing an existing product and viewing the catalog on a phone.

`npm run db:init` applies the additive schema changes. Existing products are assigned `published` by the database default; existing image files are not modified.

## Validation performed

- Ran `node --check` on all JavaScript files in `server/`, `server/routes/`, `scripts/`, and `public/js/`.
- Did not run a live PostgreSQL integration test, install dependencies, run the site in a browser, or perform a penetration test. Test those before production deployment.
