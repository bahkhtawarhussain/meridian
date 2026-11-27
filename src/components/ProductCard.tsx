import React, { useState } from 'react';
import { Bell, Box, Package, Plus } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { UI_COPY, formatMoney } from '../data/seedCatalog';
import { Product } from '../types/marketplace';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onInspect3D?: (product: Product) => void;
}

export function ProductCard({ product, onSelect, onInspect3D }: ProductCardProps) {
  const { currency, language, addToCart, toggleBackInStockWatch, notificationPref } = useMarketplace();
  const [imgFailed, setImgFailed] = useState(false);
  const copy = UI_COPY[language];

  const isOutOfStock = product.totalStock <= 0;
  const isLowStock = product.totalStock > 0 && product.totalStock <= 10;
  const isWatched = notificationPref?.watchedProductIds?.includes(product.id) ?? false;
  const displayTitle = language === 'ur' && product.titleUr ? product.titleUr : product.title;

  return (
    <article className="group bg-white border border-stone-200/90 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full bg-[#F1F0EC] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="w-full h-full text-left cursor-pointer block"
        >
          {!imgFailed && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-stone-400 bg-gradient-to-br from-stone-100 to-stone-200">
              <Package className="w-10 h-10 mb-2" />
              <span className="text-xs font-medium text-stone-500 text-center">{displayTitle}</span>
            </div>
          )}
        </button>

        {onInspect3D && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect3D(product);
            }}
            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141413]/90 text-white text-[11px] font-medium hover:bg-[#141413] transition-colors cursor-pointer shadow-sm"
          >
            <Box className="w-3.5 h-3.5" />
            <span>{copy.inspectIn3D}</span>
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500 mb-1.5">
            <span className="uppercase tracking-wider truncate">
              {product.vendorName} · {product.category}
            </span>
            <span
              className={`shrink-0 font-medium ${
                isOutOfStock ? 'text-rose-700' : isLowStock ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {isOutOfStock
                ? copy.outOfStock
                : isLowStock
                  ? `${product.totalStock} left`
                  : product.isBundle
                    ? copy.bundleLabel
                    : copy.inStock}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left font-display text-base font-semibold text-[#141413] leading-snug hover:underline cursor-pointer line-clamp-2"
          >
            {displayTitle}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-stone-100">
          <div>
            <div className="text-[15px] font-semibold text-[#141413] tabular-nums">
              {formatMoney(product.priceUsd, currency)}
            </div>
            {product.subscriptionEligible && (
              <div className="text-[11px] text-stone-500">
                Save {product.subscriptionDiscountPct || 10}% monthly
              </div>
            )}
          </div>

          {isOutOfStock ? (
            <button
              type="button"
              onClick={() => toggleBackInStockWatch(product.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] border transition-colors ${
                isWatched
                  ? 'bg-stone-100 border-stone-300 text-[#141413]'
                  : 'bg-white border-stone-300 text-stone-700 hover:border-[#141413]'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{isWatched ? 'Alert Active' : copy.notifyBackInStock}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => addToCart(product, 1, false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141413] text-white text-xs font-medium hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{copy.addToBag}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
