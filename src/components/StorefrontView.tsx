import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Box, Search, Sparkles } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { HERO_IMAGE_URL, UI_COPY, formatMoney } from '../data/seedCatalog';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';

interface StorefrontViewProps {
  onSelectProduct: (p: Product) => void;
  onInspect3D: (p?: Product) => void;
  onOpenAiSupport: () => void;
}

// Typo-tolerant Levenshtein distance helper for fuzzy product search
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 4;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function fuzzyMatches(query: string, product: Product): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${product.title} ${product.titleUr || ''} ${product.sku} ${product.vendorName} ${product.category} ${product.description}`.toLowerCase();
  if (haystack.includes(q)) return true;
  const words = haystack.split(/\s+/);
  return words.some((w) => w.length >= 4 && editDistance(q, w.slice(0, q.length + 1)) <= 2);
}

export function StorefrontView({ onSelectProduct, onInspect3D, onOpenAiSupport }: StorefrontViewProps) {
  const { products, categories, cart, currency, language } = useMarketplace();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [aiRecommendations, setAiRecommendations] = useState<Array<{ productId: string; reason: string }>>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const catalogRef = useRef<HTMLElement | null>(null);

  const copy = UI_COPY[language];

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category === selectedCategory;
      return catOk && fuzzyMatches(searchQuery, p);
    });
  }, [products, selectedCategory, searchQuery]);

  const suggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return products.filter((p) => fuzzyMatches(searchQuery, p)).slice(0, 4);
  }, [products, searchQuery]);

  const handleLoadRecommendations = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewedTitles: products.slice(0, 2).map((p) => p.title),
          cartTitles: cart.map((c) => c.title),
          catalog: products,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAiError(data.error || 'Could not load AI recommendations.');
        return;
      }
      setAiRecommendations(data.recommendations || []);
    } catch {
      setAiError('Network error reaching recommendation service.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-14 pb-20">
      {/* Section 1: Storefront Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-medium text-stone-500 uppercase tracking-widest">{copy.heroKicker}</p>
              <h1
                className="font-display font-bold text-[#141413] tracking-tight leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(2rem, 3.6vw, 3.25rem)' }}
              >
                {copy.heroTitle}
              </h1>
              <p className="text-base text-stone-600 leading-relaxed max-w-xl">{copy.heroSubtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onInspect3D()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 transition-colors cursor-pointer min-h-[44px]"
              >
                <Box className="w-4 h-4" />
                <span>{copy.navShowroom}</span>
              </button>
              <button
                type="button"
                onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-stone-300 bg-white text-[#141413] text-sm font-medium hover:border-[#141413] transition-colors cursor-pointer min-h-[44px]"
              >
                <span>{copy.exploreCatalog}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenAiSupport}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-stone-300 bg-white text-[#141413] text-sm font-medium hover:border-[#141413] transition-colors cursor-pointer min-h-[44px]"
              >
                <span>{copy.askAiConcierge}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px] bg-[#ECEAE4]">
            <img
              src={HERO_IMAGE_URL}
              alt="Curated Meridian Market studio hardware, gooseneck kettle, and wool textile"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Full-Width 4-Column Commercial Proof Strip */}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Regional Fulfillment', value: '3 Live Hubs (KHI / LHR / ISB)' },
            { label: 'Payment Terms', value: 'Cash on Delivery & Card' },
            { label: 'Vendor Architecture', value: 'Split Multi-Seller Dispatch' },
            { label: 'Localization', value: 'English & اردو + 4 Currencies' },
          ].map((item) => (
            <div key={item.label} className="bg-white border border-stone-200 rounded-xl px-4 py-3.5">
              <div className="text-[11px] uppercase tracking-wider text-stone-500">{item.label}</div>
              <div className="text-sm font-semibold text-[#141413] mt-0.5">{item.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Search, Category Filters & Product Grid */}
      <section ref={catalogRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#141413]">{copy.featuredTitle}</h2>
            <p className="text-sm text-stone-500 mt-1 tabular-nums">
              Showing {filteredProducts.length} of {products.length} commercial items
            </p>
          </div>

          {/* Typo-Tolerant Search with Autocomplete */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder={copy.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#141413]"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-stone-200 rounded-xl shadow-lg z-20 overflow-hidden divide-y divide-stone-100">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={() => {
                      onSelectProduct(s);
                      setShowSuggestions(false);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-stone-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <span className="font-medium text-[#141413] truncate">{s.title}</span>
                    <span className="text-stone-500 tabular-nums shrink-0">{formatMoney(s.priceUsd, currency)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Category Segmented Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const label = language === 'ur' && cat.nameUr ? cat.nameUr : cat.name;
            const active = selectedCategory === cat.name;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[40px] ${
                  active
                    ? 'bg-[#141413] text-white'
                    : 'bg-white border border-stone-200 text-stone-700 hover:border-stone-400'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* 3-Column Responsive Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3">
            <p className="text-base font-semibold text-[#141413]">No matching products found</p>
            <p className="text-sm text-stone-500">Try clearing your search term or switching category filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="px-4 py-2 rounded-lg bg-[#141413] text-white text-xs font-medium cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
                onInspect3D={(p) => onInspect3D(p)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 3: AI Recommendation Engine */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141413]">Personalized Product Recommendations</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Server-side Gemini merchandising analysis matched against live catalog inventory.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadRecommendations}
              disabled={aiLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Analyzing Catalog...' : 'Generate Recommendations'}</span>
            </button>
          </div>

          {aiError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">{aiError}</div>
          )}

          {aiRecommendations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {aiRecommendations.map((rec) => {
                const matched = products.find((p) => p.id === rec.productId);
                if (!matched) return null;
                return (
                  <button
                    key={rec.productId}
                    type="button"
                    onClick={() => onSelectProduct(matched)}
                    className="text-left p-4 rounded-xl border border-stone-200 hover:border-[#141413] transition-colors bg-[#F8F8F6] cursor-pointer space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-[#141413] truncate">{matched.title}</div>
                    <div className="text-xs text-stone-600 line-clamp-2">{rec.reason}</div>
                    <div className="text-xs font-semibold text-[#141413] tabular-nums pt-1">
                      {formatMoney(matched.priceUsd, currency)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
