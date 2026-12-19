import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import { ProductGrid } from '../components/ProductCard';
import { ProductGridSkeleton, Empty } from '../components/ui';
import { api } from '../lib/api';

const CONTENT = {
  chocolates: {
    title: 'Chocolate',
    heading: 'Buy Chocolate Online in Bangladesh',
    description: 'Explore chocolate bars, creamy milk chocolate, rich dark chocolate and indulgent treats at ESR Choco BD. Browse our chocolate collection and order online with delivery across Bangladesh.',
    intro: 'Discover chocolate for everyday treats, sharing and special moments. Find your favourites in our online chocolate collection.',
  },
  coffee: {
    title: 'Coffee',
    heading: 'Buy Coffee Online in Bangladesh',
    description: 'Shop instant coffee and specialty coffee online at ESR Choco BD. Explore coffee for your daily cup with convenient delivery across Bangladesh.',
    intro: 'Find coffee for your daily routine, from smooth everyday cups to richer, bolder flavours.',
  },
  'premium-nuts': {
    title: 'Premium Nuts',
    heading: 'Buy Premium Nuts Online in Bangladesh',
    description: 'Explore almonds, cashews, pistachios and other premium nuts at ESR Choco BD. Shop nuts online with delivery across Bangladesh.',
    intro: 'Browse a selection of almonds, cashews, pistachios and more for snacking, sharing and gifting.',
  },
  'gift-boxes': {
    title: 'Gift Boxes',
    heading: 'Chocolate Gift Boxes in Bangladesh',
    description: 'Find thoughtful chocolate and premium gift boxes at ESR Choco BD. Explore gifts for celebrations and special occasions with delivery across Bangladesh.',
    intro: 'Make special moments memorable with thoughtful gift boxes and treats selected for sharing.',
  },
  'premium-dates': {
    title: 'Premium Dates',
    heading: 'Buy Premium Dates Online in Bangladesh',
    description: 'Shop premium dates online at ESR Choco BD. Explore date varieties for everyday snacking and gifting with delivery across Bangladesh.',
    intro: 'Explore naturally sweet dates for everyday enjoyment, sharing and thoughtful gifts.',
  },
};

export default function CategoryLanding() {
  const { slug } = useParams();
  const content = CONTENT[slug];
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMissing(false);
    Promise.all([api.get('/categories'), api.get('/products', { category: slug, limit: 48, sort: 'popular' })])
      .then(([categories, result]) => {
        if (!active) return;
        const category = categories.find((item) => item.slug === slug && item.isActive !== false);
        setMissing(!category);
        setItems(category ? result.items : []);
      })
      .catch(() => { if (active) setMissing(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (!content || missing) {
    return <div className="container-x py-16"><h1 className="text-2xl font-bold text-[#321b15]">Collection not found</h1><Link className="mt-4 inline-block text-[#80523b] underline" to="/shop">Browse all products</Link></div>;
  }

  return (
    <main className="container-x py-8">
      <Seo title={content.heading} description={content.description} />
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-earth-500"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> / <span className="text-earth-800">{content.title}</span></nav>
      <header className="mb-8 max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#986b4b]">ESR Choco BD Collections</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-[#321b15] sm:text-4xl">{content.heading}</h1>
        <p className="mt-4 text-base leading-7 text-earth-700">{content.intro}</p>
        <p className="mt-2 text-sm leading-6 text-earth-600">{content.description}</p>
      </header>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-[#321b15]">{content.title} Collection</h2>
        <Link to="/shop" className="text-sm font-semibold text-[#80523b] underline">View all products</Link>
      </div>
      {loading ? <ProductGridSkeleton /> : items.length ? <ProductGrid items={items} /> : <Empty icon="🍫" title="No products available" text="Please check back soon or explore our full shop."><Link className="btn-primary" to="/shop">Browse shop</Link></Empty>}
    </main>
  );
}
