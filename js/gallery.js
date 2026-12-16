import { h } from './dom.js';
import { makeImg } from './media.js';

const VIEWER_SIZES = '(max-width: 760px) 100vw, 640px';
const dialog = document.getElementById('product-viewer');
const panel = dialog.querySelector('.viewer-panel');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let step = null; // moves the open gallery one photo left (-1) or right (+1)

dialog.querySelector('.viewer-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // click outside
dialog.addEventListener('close', () => { document.body.classList.remove('no-scroll'); step = null; });
dialog.addEventListener('keydown', (e) => {
  if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
});

/**
 * ctx = { t, name, desc, statusText, statusClass, onAsk }
 * Esc, focus trapping and returning focus are handled by the <dialog> element.
 */
export function openViewer(product, ctx) {
  dialog.querySelector('.viewer-close').setAttribute('aria-label', ctx.t('close'));
  dialog.setAttribute('aria-label', ctx.name);
  panel.replaceChildren(buildGallery(product, ctx), buildDetails(product, ctx));
  document.body.classList.add('no-scroll');
  dialog.showModal();
  panel.scrollTop = 0;
}

function buildGallery(product, { t, name }) {
  const images = product.images;
  const total = images.length;
  if (!total) return h('div', { class: 'gallery-empty', role: 'img', 'aria-label': name });

  const label = (i) => t('photoOf').replace('{n}', i + 1).replace('{total}', total);
  let index = 0;

  const slides = images.map((image, i) => {
    const img = makeImg(image, { sizes: VIEWER_SIZES, alt: `${name} – ${label(i)}`, lazy: i > 0 });
    const slide = h('div', { class: 'gallery-slide', role: 'group', 'aria-roledescription': 'slide', 'aria-label': label(i) }, img);
    slide.addEventListener('click', (e) => { // tap/click to zoom in on the spot you touched
      const zoomed = slide.classList.toggle('zoomed');
      if (zoomed) {
        const r = img.getBoundingClientRect();
        img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      }
    });
    return slide;
  });

  const track = h('div', { class: 'gallery-track', tabindex: '0' }, slides);
  const counter = h('p', { class: 'gallery-count', 'aria-live': 'polite' });
  const thumbs = images.map((image, i) =>
    h('button', { type: 'button', class: 'gallery-thumb', 'aria-label': label(i), onclick: () => goTo(i) },
      makeImg({ ...image, variants: [image.variants[0]] }, { sizes: '64px', alt: '' }))
  );

  function goTo(i) {
    track.scrollTo({ left: i * track.clientWidth, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  function sync(force = false) {
    // buildGallery() runs before its elements are attached to the dialog, so
    // clientWidth can temporarily be 0. Never divide by zero or index with NaN.
    const width = track.clientWidth;
    const i = width > 0
      ? Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / width)))
      : index;
    if (!force && i === index && counter.textContent) return;
    index = i;
    counter.textContent = `${i + 1} / ${total}`;
    slides.forEach((s, n) => { if (n !== i) s.classList.remove('zoomed'); });
    thumbs.forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    // Defensive guard: the selected thumbnail may not exist if the DOM changes.
    thumbs[i]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  }
  let frame;
  track.addEventListener('scroll', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(sync); }, { passive: true });

  step = (dir) => goTo((index + dir + total) % total);
  sync();

  const wrap = h('div', { class: 'gallery', role: 'group', 'aria-roledescription': 'carousel', 'aria-label': name }, track, counter);
  if (total > 1) {
    wrap.append(
      h('button', { type: 'button', class: 'gallery-nav prev', 'aria-label': t('prev'), onclick: () => step(-1) }, '‹'),
      h('button', { type: 'button', class: 'gallery-nav next', 'aria-label': t('next'), onclick: () => step(1) }, '›'),
      h('div', { class: 'gallery-thumbs' }, thumbs)
    );
  }
  wrap.append(h('p', { class: 'gallery-hint' }, t('zoomHint')));
  // Recalculate once the viewer has attached this gallery and layout is available.
  requestAnimationFrame(() => sync(true));
  return wrap;
}

function buildDetails(product, { t, name, desc, statusText, statusClass, onAsk }) {
  return h('div', { class: 'viewer-details' },
    h('span', { class: 'tag' }, product.category),
    h('h2', {}, name),
    h('p', {}, desc),
    h('span', { class: `product-status ${statusClass}` }, statusText),
    product.price ? h('p', { class: 'product-price' }, `${t('price')}: ${product.price}`) : null,
    h('button', { type: 'button', class: 'btn', onclick: () => { dialog.close(); onAsk(); } }, t('ask'))
  );
}
