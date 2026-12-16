// Builds a responsive <img>: the browser picks the smallest file that looks sharp
// on the visitor's screen, which keeps pages fast on mobile data.
export function makeImg(image, { sizes, alt = '', lazy = true } = {}) {
  const variants = [...image.variants].sort((a, b) => a.w - b.w);
  const fallback = variants.find((v) => v.w >= 900) || variants[variants.length - 1];
  const el = document.createElement('img');
  el.src = fallback.url;
  el.srcset = variants.map((v) => `${v.url} ${v.w}w`).join(', ');
  el.sizes = sizes;
  el.width = image.width;   // reserves space, so the page doesn't jump while loading
  el.height = image.height;
  el.alt = alt;
  el.decoding = 'async';
  el.loading = lazy ? 'lazy' : 'eager';
  return el;
}
