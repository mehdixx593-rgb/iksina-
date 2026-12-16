import { h } from './dom.js';

const root = document.getElementById('app');
const state = { csrf: '', username: '', notice: '' };
const MAX_PHOTOS = 10;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
let uid = 0;
let view;       // the area under the tabs
let tabButtons; // tab name -> button

/* ---------- talking to the server ---------- */
async function api(method, url, { json, form } = {}) {
  const headers = { Accept: 'application/json' };
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (form) body = form;
  if (method !== 'GET') headers['X-CSRF-Token'] = state.csrf; // proves the request comes from this page

  let res;
  try { res = await fetch(url, { method, headers, body, credentials: 'same-origin' }); }
  catch { throw new Error('No internet connection. Check your connection and try again.'); }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.includes('/auth/login')) {
    showLogin('Your session ended. Please log in again.');
    throw Object.assign(new Error('Logged out'), { handled: true });
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

const say = (el, text, kind = '') => { el.className = `form-status ${kind}`.trim(); el.textContent = text; };

function field(label, input, hint, full = false) {
  const id = `f${++uid}`;
  input.id = id;
  return h('div', { class: full ? 'field full' : 'field' }, h('label', { for: id }, label), input, hint ? h('p', { class: 'hint' }, hint) : null);
}

/* ---------- login ---------- */
function showLogin(notice = '') {
  const status = h('p', { class: 'form-status error', role: 'alert' }, notice);
  const username = h('input', { autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, maxlength: '64' });
  const password = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: '200' });
  const button = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Log in');
  const form = h('form', {
    class: 'auth-card',
    onsubmit: async (e) => {
      e.preventDefault();
      button.disabled = true;
      status.textContent = '';
      try {
        const data = await api('POST', '/api/auth/login', { json: { username: username.value, password: password.value } });
        state.csrf = data.csrfToken;
        state.username = data.username;
        showDashboard();
      } catch (err) {
        status.textContent = err.message;
        password.value = '';
        password.focus();
      } finally { button.disabled = false; }
    }
  }, h('h1', {}, 'Iksina admin'), field('Username', username), field('Password', password), status, button);
  root.replaceChildren(form);
  username.focus();
}

async function logout() {
  try { await api('POST', '/api/auth/logout'); } catch { /* already logged out */ }
  state.csrf = '';
  showLogin();
}

/* ---------- dashboard shell ---------- */
const TABS = [['products', 'Products'], ['add', 'Add product'], ['messages', 'Customer messages'], ['account', 'Account']];

function showDashboard() {
  tabButtons = {};
  const nav = h('nav', { class: 'tabs', 'aria-label': 'Admin sections' },
    TABS.map(([key, label]) => (tabButtons[key] = h('button', { type: 'button', onclick: () => openTab(key) }, label))));
  view = h('div');
  root.replaceChildren(
    h('header', { class: 'admin-header' },
      h('strong', {}, 'Iksina · Admin'),
      h('div', { class: 'row' },
        h('a', { href: '/' }, 'View website'),
        h('span', {}, state.username),
        h('button', { class: 'btn btn-ghost btn-small', type: 'button', onclick: logout }, 'Log out'))),
    h('main', { class: 'admin-main' }, nav, view));
  openTab('products');
}

function openTab(key, arg) {
  for (const [k, b] of Object.entries(tabButtons)) {
    if (k === key) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  view.replaceChildren();
  window.scrollTo(0, 0);
  ({ products: renderProducts, add: () => renderForm(arg || null), messages: renderMessages, account: renderAccount })[key]();
}

const showError = (err) => { if (!err.handled) view.replaceChildren(h('p', { class: 'form-status error', role: 'alert' }, err.message)); };

/* ---------- products list ---------- */
async function renderProducts() {
  view.replaceChildren(h('p', { class: 'loading' }, 'Loading products…'));
  let products;
  try { products = await api('GET', '/api/admin/products'); } catch (err) { return showError(err); }

  const notice = state.notice;
  state.notice = '';
  view.replaceChildren(
    h('section', { class: 'panel' },
      h('div', { class: 'products-heading' },
        h('div', {}, h('h1', {}, 'Your products'), h('p', { class: 'intro' }, `${products.length} product(s). Published products are visible to customers.`)),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openTab('add') }, '+ Add product')), 
      notice ? h('p', { class: 'form-status ok', role: 'status' }, notice) : null,
      products.length
        ? h('div', { class: 'rows' }, products.map(productRow))
        : h('div', { class: 'empty' }, 'No products yet. Choose “Add product” to publish the first one.')));
}

function productRow(p) {
  const meta = [p.category, `${p.images.length} photo(s)`, p.availability, p.price, p.status === 'draft' ? 'Draft — not public' : 'Published'].filter(Boolean).join(' · ');
  return h('div', { class: 'row-card' },
    p.images[0] ? h('img', { src: p.images[0].variants[0].url, alt: '', width: '76', height: '76', loading: 'lazy' }) : h('div', { class: 'no-photo' }),
    h('div', { class: 'row-info' }, h('strong', {}, p.nameEn), h('small', {}, meta)),
    h('div', { class: 'actions' },
      h('button', { class: 'btn btn-ghost btn-small', type: 'button', onclick: () => openTab('add', p) }, 'Edit'),
      h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => removeProduct(p) }, 'Delete')));
}

async function removeProduct(p) {
  if (!confirm(`Delete “${p.nameEn}” and all its photos? This cannot be undone.`)) return;
  try { await api('DELETE', `/api/admin/products/${p.id}`); state.notice = 'Product deleted.'; renderProducts(); }
  catch (err) { if (!err.handled) alert(err.message); }
}

/* ---------- add / edit product ---------- */
// Phone photos are often 5-10 MB. Shrinking them here first makes uploads much
// faster on mobile data. The server still checks and re-processes everything.
async function shrink(file, maxSide = 2400) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) { bitmap.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // transparent PNGs get a white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

function renderForm(product) {
  let current = product; // becomes the saved product after the first successful save
  const removed = [];    // saved photos the admin removed (deleted when they press Save)
  const items = (product?.images || []).map((i) => ({ kind: 'saved', id: i.id, url: i.variants[0].url }));

  const inputs = {
    nameEn: h('input', { required: true, maxlength: '120', value: product?.nameEn || '' }),
    nameAm: h('input', { maxlength: '120', lang: 'am', value: product?.nameAm || '' }),
    category: h('input', { required: true, maxlength: '60', value: product?.category || '' }),
    availability: h('select', {}, ['Available', 'Out of stock', 'Coming soon'].map((v) => h('option', { value: v }, v))),
    price: h('input', { maxlength: '60', value: product?.price || '' }),
    descEn: h('textarea', { rows: '3', maxlength: '2000' }, product?.descEn || ''),
    descAm: h('textarea', { rows: '3', maxlength: '2000', lang: 'am' }, product?.descAm || '')
  };
  inputs.availability.value = product?.availability || 'Available';

  const status = h('p', { class: 'form-status', role: 'status' });
  const photoInfo = h('p', { class: 'hint' });
  const grid = h('div', { class: 'photo-grid' });

  function drawPhotos() {
    photoInfo.textContent = `${items.length} of ${MAX_PHOTOS} photos. The first photo is the main one customers see.`;
    grid.replaceChildren(...items.map((item, i) => {
      const move = (to) => { items.splice(to, 0, items.splice(i, 1)[0]); drawPhotos(); };
      return h('div', { class: i === 0 ? 'photo main' : 'photo' },
        h('img', { src: item.url, alt: `Photo ${i + 1}` }),
        h('small', {}, i === 0 ? 'Main photo' : `Photo ${i + 1}`),
        h('div', { class: 'btns' },
          h('button', { type: 'button', disabled: i === 0, 'aria-label': `Make photo ${i + 1} the main photo`, onclick: () => move(0) }, 'Main'),
          h('button', { type: 'button', disabled: i === 0, 'aria-label': `Move photo ${i + 1} earlier`, onclick: () => move(i - 1) }, '↑'),
          h('button', { type: 'button', disabled: i === items.length - 1, 'aria-label': `Move photo ${i + 1} later`, onclick: () => move(i + 1) }, '↓'),
          h('button', { type: 'button', class: 'remove', 'aria-label': `Remove photo ${i + 1}`, onclick: () => removePhoto(i) }, 'Remove')));
    }));
  }
  function removePhoto(i) {
    const [item] = items.splice(i, 1);
    if (item.kind === 'saved') removed.push(item.id); else URL.revokeObjectURL(item.url);
    drawPhotos();
  }

  const picker = h('input', {
    class: 'visually-hidden', type: 'file', accept: PHOTO_TYPES.join(','), multiple: true, 'aria-label': 'Choose product photos',
    onchange: async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      for (const file of files) {
        if (!PHOTO_TYPES.includes(file.type)) { say(status, `“${file.name}” is not a JPG, PNG or WebP photo.`, 'error'); continue; }
        if (items.length >= MAX_PHOTOS) { say(status, `A product can have up to ${MAX_PHOTOS} photos.`, 'error'); break; }
        say(status, 'Preparing photo…');
        const small = await shrink(file);
        items.push({ kind: 'new', file: small, url: URL.createObjectURL(small) });
        drawPhotos();
        say(status, '');
      }
    }
  });

  const chooseButton = h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => picker.click() }, 'Choose photos');
  const saveButton = h('button', { class: 'btn btn-primary', type: 'submit' }, product?.status === 'published' ? 'Save changes' : 'Publish product');

  async function save(e) {
    e.preventDefault();
    if (!items.length) return say(status, 'Add at least one photo. The first photo is the main one.', 'error');
    saveButton.disabled = true;
    try {
      say(status, 'Saving details…');
      const payload = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
      current = current
        ? await api('PUT', `/api/admin/products/${current.id}`, { json: payload })
        : await api('POST', '/api/admin/products', { json: payload });

      // Upload replacements before deleting old photos. If mobile data drops
      // mid-upload, an already-published product keeps its previous photos.
      const fresh = items.filter((i) => i.kind === 'new');
      for (const [n, item] of fresh.entries()) {
        say(status, `Uploading photo ${n + 1} of ${fresh.length}…`);
        const form = new FormData();
        form.append('images', item.file, item.file.name || 'photo.jpg');
        const { created } = await api('POST', `/api/admin/products/${current.id}/images`, { form });
        item.kind = 'saved';
        item.id = created[0].id;
      }

      while (removed.length) { await api('DELETE', `/api/admin/products/${current.id}/images/${removed[0]}`); removed.shift(); }

      say(status, 'Saving photo order…');
      await api('PUT', `/api/admin/products/${current.id}/images/order`, { json: { order: items.map((i) => i.id) } });
      if (current.status !== 'published') {
        say(status, 'Publishing product…');
        current = await api('POST', `/api/admin/products/${current.id}/publish`, { json: {} });
      }
      state.notice = 'Product published successfully.';
      openTab('products');
    } catch (err) {
      if (!err.handled) say(status, current ? `${err.message} Your product is saved as a draft or its previous published version remains available. Fix the problem and try again.` : err.message, 'error');
    } finally { saveButton.disabled = false; }
  }

  drawPhotos();
  view.replaceChildren(h('form', { class: 'panel', onsubmit: save },
    h('h1', {}, product ? 'Edit product' : 'Add a product'),
    h('p', { class: 'intro' }, 'Add a few details, choose the photos, and publish when everything looks right.'),
    h('div', { class: 'form-grid' },
      field('Product name (English)', inputs.nameEn),
      field('Product name (Amharic) — optional', inputs.nameAm),
      field('Category', inputs.category, 'Example: Cotton, Linen, Polyester'),
      field('Availability', inputs.availability),
      field('Price (optional)', inputs.price, 'Example: 450 ETB per meter', true),
      field('Description (English) — optional', inputs.descEn, 'Fabric type, roll length and other useful details.', true),
      field('Description (Amharic) — optional', inputs.descAm, 'Add a translation if available.', true),
      h('div', { class: 'photo-box full' },
        h('strong', {}, 'Photos'),
        photoInfo,
        h('div', { class: 'photo-picker' }, chooseButton, picker, h('span', { class: 'hint' }, 'Select JPG, PNG or WebP photos from your device. You can choose several at once.')),
        grid),
      h('div', { class: 'actions full' }, saveButton, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => openTab('products') }, 'Cancel')),
      h('div', { class: 'full' }, status))));
}

/* ---------- customer messages ---------- */
async function renderMessages() {
  view.replaceChildren(h('p', { class: 'loading' }, 'Loading messages…'));
  let messages;
  try { messages = await api('GET', '/api/admin/inquiries'); } catch (err) { return showError(err); }
  view.replaceChildren(h('section', { class: 'panel' },
    h('h1', {}, 'Customer messages'),
    h('p', { class: 'intro' }, 'Messages and quote requests sent from the website contact form.'),
    messages.length
      ? h('div', { class: 'rows' }, messages.map((m) => h('article', { class: 'message' },
          h('header', {}, h('strong', {}, m.name), h('small', { class: 'muted' }, new Date(m.createdAt).toLocaleString())),
          h('a', { href: `mailto:${m.email}` }, m.email),
          h('p', {}, m.message),
          h('button', {
            class: 'btn btn-ghost btn-small', type: 'button',
            onclick: async () => {
              if (!confirm('Delete this message?')) return;
              try { await api('DELETE', `/api/admin/inquiries/${m.id}`); renderMessages(); } catch (err) { if (!err.handled) alert(err.message); }
            }
          }, 'Delete'))))
      : h('div', { class: 'empty' }, 'No messages yet.')));
}

/* ---------- account ---------- */
function renderAccount() {
  const current = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: '200' });
  const next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '12', maxlength: '128' });
  const again = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '12', maxlength: '128' });
  const status = h('p', { class: 'form-status', role: 'status' });
  const form = h('form', {
    class: 'panel',
    onsubmit: async (e) => {
      e.preventDefault();
      if (next.value !== again.value) return say(status, 'The new passwords do not match.', 'error');
      try {
        const data = await api('POST', '/api/auth/password', { json: { currentPassword: current.value, newPassword: next.value } });
        state.csrf = data.csrfToken;
        form.reset();
        say(status, 'Password changed. You were logged out on all other devices.', 'ok');
      } catch (err) { if (!err.handled) say(status, err.message, 'error'); }
    }
  },
    h('h1', {}, 'Change password'),
    h('p', { class: 'intro' }, `Logged in as ${state.username}. Use at least 12 characters.`),
    h('div', { class: 'form-grid' },
      field('Current password', current, '', true),
      field('New password', next),
      field('Repeat new password', again),
      h('div', { class: 'actions full' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Change password')),
      h('div', { class: 'full' }, status)));
  view.replaceChildren(form);
}

/* ---------- start ---------- */
(async () => {
  try {
    const data = await (await fetch('/api/auth/me', { credentials: 'same-origin' })).json();
    if (data.authenticated) {
      state.csrf = data.csrfToken;
      state.username = data.username;
      return showDashboard();
    }
  } catch { /* fall through to login */ }
  showLogin();
})();
