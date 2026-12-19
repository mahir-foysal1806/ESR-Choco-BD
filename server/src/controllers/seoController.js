import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import { getSettings } from '../models/AdminSettings.js';
import { asyncHandler, escapeHtml } from '../utils/helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../../../public');
const LEGACY_CATEGORY_SLUGS = ['pure-honey', 'seasonal-fruits', 'agricultural-products'];
const publicProductFilter = async () => {
  const legacyIds = await Category.find({ slug: { $in: LEGACY_CATEGORY_SLUGS } }).distinct('_id');
  return { isActive: true, ...(legacyIds.length ? { category: { $nin: legacyIds } } : {}) };
};
const site = () => {
  const configured = process.env.SITE_URL?.trim();
  const isLocal = configured && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured);

  const base = isLocal
    ? (process.env.RENDER_EXTERNAL_URL || 'https://esr-choco-bd.onrender.com')
    : (configured || process.env.RENDER_EXTERNAL_URL || 'https://esr-choco-bd.onrender.com');

  return base.replace(/\/$/, '');
};
const abs = (u) => (!u ? '' : /^https?:/.test(u) ? u : `${site()}${u.startsWith('/') ? '' : '/'}${u}`);

export const hasClientBuild = () => fs.existsSync(path.join(DIST, 'index.html'));
export const clientDist = () => DIST;

function metaTags({ title, description, image, url, type = 'website', price }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  return `<!--OG_START-->
    <title>${t}</title>
    <meta name="description" content="${d}" />
    <link rel="canonical" href="${escapeHtml(url)}" />
    <meta property="og:site_name" content="${escapeHtml(title.split('—')[0].trim())}" />
    <meta property="og:type" content="${type}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:locale" content="en_BD" />
    ${image ? `<meta property="og:image" content="${escapeHtml(image)}" /><meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />` : ''}
    ${price ? `<meta property="product:price:amount" content="${price}" /><meta property="product:price:currency" content="BDT" />` : ''}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    ${image ? `<meta name="twitter:image" content="${escapeHtml(image)}" />` : ''}
  <!--OG_END-->`;
}

const productMetaData = (p, s) => ({
  title: `${p.name}${p.nameBn ? ` (${p.nameBn})` : ''} — ${s.brand.name}`,
  description: `${p.shortDescription || p.description || s.seo.description}`.slice(0, 200) + ` · ৳${p.price}/${p.unit} · Cash on Delivery in 64 districts`,
  image: abs(p.images?.[0] || s.seo.ogImage),
  url: `${site()}/product/${p.slug}`,
  type: 'product',
  price: p.price,
});

const withMeta = (html, tags) => html.replace(/<!--OG_START-->[\s\S]*?<!--OG_END-->/, tags);

// Serve SPA index.html with server-rendered meta (what Facebook/WhatsApp crawlers read)
export const spaPage = asyncHandler(async (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const s = await getSettings();
  let data = { title: s.seo.title, description: s.seo.description, image: abs(s.seo.ogImage), url: site() + req.path };
  const m = req.path.match(/^\/product\/([^/]+)$/);
  let product = null;
  const categoryMatch = req.path.match(/^\\/category\\/([^/]+)$/);
  let category = null;

  if (categoryMatch) {
    category = await Category.findOne({ slug: categoryMatch[1], isActive: true });
    if (category) {
      const categoryCopy = {
        chocolates: ['Chocolate', 'Buy Chocolate Online in Bangladesh', 'Shop chocolate bars, dark chocolate, milk chocolate and treats online at ESR Choco BD with delivery across Bangladesh.'],
        coffee: ['Coffee', 'Buy Coffee Online in Bangladesh', 'Shop instant and specialty coffee online at ESR Choco BD with delivery across Bangladesh.'],
        'premium-nuts': ['Premium Nuts', 'Buy Premium Nuts Online in Bangladesh', 'Shop almonds, cashews, pistachios and premium nuts online at ESR Choco BD.'],
        'gift-boxes': ['Gift Boxes', 'Chocolate Gift Boxes in Bangladesh', 'Explore chocolate gift boxes and thoughtful gifts at ESR Choco BD with delivery across Bangladesh.'],
        'premium-dates': ['Premium Dates', 'Buy Premium Dates Online in Bangladesh', 'Shop premium dates online at ESR Choco BD with delivery across Bangladesh.'],
      };
      const copy = categoryCopy[category.slug];
      if (copy) data = { title: copy[1] + ' — ESR Choco BD', description: copy[2], image: abs(s.seo.ogImage), url: site() + req.path };
    }
  }

  if (m) {
    product = await Product.findOne({
      slug: m[1],
      ...(await publicProductFilter())
    });

    if (product) data = productMetaData(product, s);
  }

  let page = withMeta(html, metaTags(data));

  if (product) {
    const availability =
      product.availability === 'preorder'
        ? 'https://schema.org/PreOrder'
        : product.purchasable
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock';

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.shortDescription || product.description || '',
      image: (product.images || []).map(abs).filter(Boolean),
      sku: product.sku || undefined,
      brand: product.brand
        ? { '@type': 'Brand', name: product.brand }
        : undefined,
      offers: {
        '@type': 'Offer',
        url: `${site()}/product/${product.slug}`,
        priceCurrency: 'BDT',
        price: Number(product.price).toFixed(2),
        availability,
        itemCondition: 'https://schema.org/NewCondition'
      },
      ...(product.ratingCount > 0 && product.ratingAvg > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: product.ratingAvg,
              reviewCount: product.ratingCount
            }
          }
        : {})
    };

    const jsonLd = JSON.stringify(schema).replace(/</g, '\\u003c');
    page = page.replace(
      '</head>',
      `<script type="application/ld+json">${jsonLd}</script></head>`
    );
  }

  res.set('Content-Type', 'text/html').send(page);
});

// Dev helper & share-link: /share/product/:slug -> crawler gets OG tags, humans get redirected
export const shareProduct = asyncHandler(async (req, res) => {
  const p = await Product.findOne({ slug: req.params.slug, ...(await publicProductFilter()) });
  const client = (process.env.CLIENT_URL || site()).replace(/\/$/, '');
  if (!p) return res.redirect(client);
  const s = await getSettings();
  const data = productMetaData(p, s);
  res.set('Content-Type', 'text/html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8" />${metaTags(data)}<meta http-equiv="refresh" content="0;url=${client}/product/${p.slug}" /></head><body><a href="${client}/product/${p.slug}">${escapeHtml(p.name)}</a></body></html>`);
});

export const sitemap = asyncHandler(async (_req, res) => {
  const [products, categories] = await Promise.all([
    Product.find(await publicProductFilter()).select('slug updatedAt').lean(),
    Category.find({ isActive: true, slug: { $in: ['chocolates', 'coffee', 'premium-nuts', 'gift-boxes', 'premium-dates'] } }).select('slug updatedAt').lean(),
  ]);
  const urls = [
    { loc: `${site()}/`, mod: new Date() },
    { loc: `${site()}/shop`, mod: new Date() },
    ...categories.map((c) => ({ loc: `${site()}/category/${c.slug}`, mod: c.updatedAt })),
    ...products.filter((p) => typeof p.slug === 'string' && p.slug.trim()).map((p) => ({ loc: `${site()}/product/${p.slug.trim()}`, mod: p.updatedAt })),
  ];
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
      .map((u) => `<url><loc>${escapeHtml(u.loc)}</loc><lastmod>${new Date(u.mod).toISOString()}</lastmod></url>`)
      .join('')}</urlset>`
  );
});

export const robots = (_req, res) =>
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nSitemap: ${site()}/sitemap.xml\n`);
