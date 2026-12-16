import { h } from './dom.js';
import { translations, getLang, saveLang } from './i18n.js';
import { makeImg } from './media.js';
import { openViewer } from './gallery.js';

const $ = (selector) => document.querySelector(selector);
const CARD_SIZES = '(max-width: 520px) 46vw, (max-width: 1000px) 46vw, 290px';
const STATUS = {
  'Available': ['available', 'status-available'],
  'Out of stock': ['out', 'status-out'],
  'Coming soon': ['coming', 'status-coming']
};

const state = { lang: getLang(), category: 'all', products: [], status: 'loading' };
const t = (key) => translations[state.lang][key] ?? translations.en[key] ?? key;
const pick = (product, field) => (state.lang === 'am' && product[field + 'Am']) || product[field + 'En'];

/* ---------- language ---------- */
function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $('#btn-en').setAttribute('aria-pressed', String(state.lang === 'en'));
  $('#btn-am').setAttribute('aria-pressed', String(state.lang === 'am'));
  $('#filters').setAttribute('aria-label', state.lang === 'am' ? 'በምድብ አጣራ' : 'Filter by category');
  renderFilters();
  renderGrid();
}
function setLanguage(lang) {
  state.lang = lang;
  saveLang(lang);
  applyLanguage();
}

/* ---------- products ---------- */
async function loadProducts() {
  state.status = 'loading';
  renderGrid();
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('bad response');
    state.products = await res.json();
    state.status = 'ready';
  } catch {
    state.status = 'error';
  }
  renderFilters();
  renderGrid();
}

// Keep an already-open customer catalog reasonably fresh without requiring
// the visitor to reload the page. Refresh only while the tab is visible.
async function refreshProducts() {
  if (document.visibilityState !== 'visible') return;
  try {
    const res = await fetch('/api/products', { cache: 'no-store' });
    if (!res.ok) return;
    state.products = await res.json();
    state.status = 'ready';
    renderFilters();
    renderGrid();
  } catch { /* Keep the last successfully loaded catalog on temporary outages. */ }
}

setInterval(refreshProducts, 30000);

function renderFilters() {
  const box = $('#filters');
  const categories = ['all', ...new Set(state.products.map((p) => p.category).filter(Boolean))];
  if (!categories.includes(state.category)) state.category = 'all';
  box.hidden = categories.length < 3; // no point filtering a single category
  box.replaceChildren(...categories.map((cat) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(cat === state.category),
      onclick: () => {
        state.category = cat;
        // update buttons in place so keyboard focus is not lost
        box.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(categories[i] === cat)));
        renderGrid();
      }
    }, cat === 'all' ? t('all') : cat)
  ));
}

function renderGrid() {
  const grid = $('#product-grid');
  if (state.status === 'loading') {
    grid.setAttribute('aria-busy', 'true');
    grid.replaceChildren(...Array.from({ length: 6 }, () => h('div', { class: 'skeleton' })));
    return;
  }
  grid.removeAttribute('aria-busy');
  if (state.status === 'error') {
    grid.replaceChildren(h('div', { class: 'state-box' },
      h('p', {}, t('loadError')),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: loadProducts }, t('retry'))));
    return;
  }
  const shown = state.products.filter((p) => state.category === 'all' || p.category === state.category);
  if (!shown.length) { grid.replaceChildren(h('div', { class: 'state-box' }, t('empty'))); return; }
  grid.replaceChildren(...shown.map(productCard));
}

function statusOf(product) {
  const [key, cls] = STATUS[product.availability] || STATUS.Available;
  return { text: t(key), cls };
}

function productCard(product, index) {
  const cover = product.images[0];
  const status = statusOf(product);
  return h('article', { class: 'card product-card' },
    h('div', { class: 'product-media' }, cover ? makeImg(cover, { sizes: CARD_SIZES, lazy: index > 3 }) : null),
    h('div', { class: 'product-info' },
      h('span', { class: 'tag' }, product.category),
      h('h3', {}, h('button', { type: 'button', class: 'product-open', 'aria-haspopup': 'dialog', onclick: () => showProduct(product) }, pick(product, 'name'))),
      h('p', { class: 'product-desc' }, pick(product, 'desc')),
      h('span', { class: `product-status ${status.cls}` }, status.text),
      product.price ? h('p', { class: 'product-price' }, `${t('price')}: ${product.price}`) : null
    )
  );
}

function showProduct(product) {
  const status = statusOf(product);
  openViewer(product, {
    t,
    name: pick(product, 'name'),
    desc: pick(product, 'desc'),
    statusText: status.text,
    statusClass: status.cls,
    onAsk: () => { // jump to the contact form with the product name filled in
      const message = $('#c-message');
      if (!message.value.trim()) message.value = `${t('askPrefix')} ${pick(product, 'name')}\n`;
      $('#contact').scrollIntoView();
      message.focus({ preventScroll: true });
    }
  });
}

/* ---------- contact form ---------- */
$('#contact-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const status = $('#contact-status');
  const button = $('#contact-send');
  if (!form.reportValidity()) return;

  button.disabled = true;
  status.className = 'form-status';
  status.textContent = t('sending');
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(res.status === 429 ? data.error : t('sendError'));
    }
    form.reset();
    status.classList.add('ok');
    status.textContent = t('thanks');
  } catch (err) {
    status.classList.add('error');
    status.textContent = err.message || t('sendError');
  } finally {
    button.disabled = false;
  }
});

/* ---------- mobile menu ---------- */
const nav = $('#main-nav');
const toggle = $('#nav-toggle');
function setMenu(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
}
toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); } });

/* ---------- start ---------- */
$('#btn-en').addEventListener('click', () => setLanguage('en'));
$('#btn-am').addEventListener('click', () => setLanguage('am'));
applyLanguage();
loadProducts();
