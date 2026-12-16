export const translations = {
  en: {
    skip: 'Skip to content', menu: 'Menu',
    nav1: 'Products', nav2: 'How it works', nav3: 'Contact',
    h1: 'Quality unfinished textiles, delivered wholesale',
    sub: 'Iksina supplies long-roll raw fabrics to manufacturers, tailors and traders across the country.',
    cta: 'Request a quote', s1: 'Fabric types', s2: 'Delivery regions', s3: 'Meters shipped', s4: 'Quote response',
    p1: 'Choose fabrics', p1d: 'Browse our catalog of raw textile rolls.',
    p2: 'Request a quote', p2d: 'Tell us quantity and destination.',
    p3: 'We deliver', p3d: 'Rolls shipped to your location.',
    f1: 'Your name', f2: 'Email', f3: 'Message', send: 'Send message', sending: 'Sending…',
    thanks: 'Thank you! We will contact you soon.',
    sendError: 'The message could not be sent. Please check the form and try again.',
    all: 'All', empty: 'No products available yet.',
    loadError: 'Products could not be loaded.', retry: 'Try again',
    price: 'Price', close: 'Close', prev: 'Previous photo', next: 'Next photo',
    photoOf: 'Photo {n} of {total}', zoomHint: 'Tap a photo to zoom in or out.',
    ask: 'Ask about this fabric', askPrefix: 'I would like to ask about:',
    available: 'Available', out: 'Out of stock', coming: 'Coming soon'
  },
  // Amharic: please have a native speaker review the strings marked NEW.
  am: {
    skip: 'ወደ ዋናው ይዘት ዝለል', menu: 'ምናሌ',
    nav1: 'ምርቶች', nav2: 'እንዴት እንሰራለን', nav3: 'ያግኙን',
    h1: 'ጥራት ያላቸው ያልተጠናቀቁ ጨርቆች በጅምላ',
    sub: 'ኢክሲና ረጅም ጥቅል ጥሬ ጨርቆችን ለአምራቾች፣ ለልብስ ሰፊዎችና ለነጋዴዎች በመላ ሀገሪቱ ያቀርባል።',
    cta: 'ዋጋ ይጠይቁ', s1: 'የጨርቅ ዓይነቶች', s2: 'የማድረስ ክልሎች', s3: 'የተላኩ ሜትሮች', s4: 'የዋጋ ምላሽ',
    p1: 'ጨርቅ ይምረጡ', p1d: 'የጥሬ ጨርቅ ጥቅሎቻችንን ይመልከቱ።',
    p2: 'ዋጋ ይጠይቁ', p2d: 'መጠንና መድረሻ ይንገሩን።',
    p3: 'እናደርሳለን', p3d: 'ጥቅሎች ወደ እርስዎ ቦታ ይላካሉ።',
    f1: 'ስምዎ', f2: 'ኢሜይል', f3: 'መልእክት', send: 'መልእክት ላክ',
    thanks: 'አመሰግናለሁ! በቅርቡ እናገኝዎታለን።', all: 'ሁሉም', empty: 'ምርቶች በቅርቡ ይታያሉ።',
    // NEW
    sending: 'በመላክ ላይ…',
    sendError: 'መልእክቱን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
    loadError: 'ምርቶችን መጫን አልተቻለም።', retry: 'እንደገና ሞክር',
    price: 'ዋጋ', close: 'ዝጋ', prev: 'ቀዳሚ ፎቶ', next: 'ቀጣይ ፎቶ',
    photoOf: 'ፎቶ {n} ከ {total}', zoomHint: 'ለማጉላት ወይም ለመመለስ ፎቶውን ይንኩ።',
    ask: 'ስለዚህ ጨርቅ ይጠይቁ', askPrefix: 'ስለዚህ ምርት መጠየቅ እፈልጋለሁ፦',
    available: 'ይገኛል', out: 'ከክምችት ውጭ', coming: 'በቅርቡ ይገኛል'
  }
};

export function getLang() {
  try {
    const saved = localStorage.getItem('iksina_lang');
    if (saved === 'en' || saved === 'am') return saved;
  } catch { /* storage may be blocked */ }
  return (navigator.language || '').toLowerCase().startsWith('am') ? 'am' : 'en';
}

export function saveLang(lang) {
  try { localStorage.setItem('iksina_lang', lang); } catch { /* ignore */ }
}
