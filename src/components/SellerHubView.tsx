import React, { useMemo, useState } from 'react';
import { PackagePlus, Store, Truck, Warehouse } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatMoney } from '../data/seedCatalog';
import { OrderStatus } from '../types/marketplace';

export function SellerHubView() {
  const {
    user,
    isAdmin,
    sellerStore,
    currency,
    products,
    categories,
    warehouseStock,
    sellerOrders,
    createSellerStore,
    upsertSellerProduct,
    updateWarehouseStockQty,
    updateOrderStatus,
    loginWithGoogle,
  } = useMarketplace();

  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [tab, setTab] = useState<'catalog' | 'orders' | 'settlements'>('catalog');

  // New Product Form State
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Audio & Tech');
  const [priceUsd, setPriceUsd] = useState('129');
  const [totalStock, setTotalStock] = useState('25');
  const [description, setDescription] = useState('');
  const [isBundle, setIsBundle] = useState(false);
  const [subEligible, setSubEligible] = useState(false);

  const myProducts = useMemo(() => {
    if (!user) return [];
    return products.filter((p) => p.vendorId === user.uid || isAdmin);
  }, [products, user, isAdmin]);

  const grossVendorSalesUsd = useMemo(() => {
    return sellerOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.subtotalUsd, 0);
  }, [sellerOrders]);

  const commissionRate = sellerStore?.commissionPct ?? 10;
  const platformFeeUsd = (grossVendorSalesUsd * commissionRate) / 100;
  const netPayoutUsd = grossVendorSalesUsd - platformFeeUsd;

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
          <Store className="w-10 h-10 text-stone-300 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#141413]">Multi-Vendor Seller Hub</h1>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Sign in with Google to activate your vendor storefront, publish products across regional warehouses, and
            dispatch split customer orders.
          </p>
          <button
            type="button"
            onClick={loginWithGoogle}
            className="px-6 py-3 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!sellerStore && !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (storeName.trim().length < 2) return;
            await createSellerStore(storeName, tagline);
          }}
          className="bg-white border border-stone-200 rounded-2xl p-8 space-y-5"
        >
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[#141413]">Activate Your Vendor Storefront</h1>
            <p className="text-sm text-stone-600">
              Standard platform commission is 10%. Your products sync live to the marketplace catalog.
            </p>
          </div>
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#141413]">
              Store Name
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="e.g. Indus Precision Craft"
                className="mt-1 w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
              />
            </label>
            <label className="block text-xs font-semibold text-[#141413]">
              Storefront Tagline
              <input
                type="text"
                maxLength={220}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Handcrafted studio electronics & workspace goods"
                className="mt-1 w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Create Seller Storefront
          </button>
        </form>
      </div>
    );
  }

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !sku.trim() || !description.trim()) return;
    const prodId = `prod_${Date.now()}`;
    await upsertSellerProduct({
      id: prodId,
      sku: sku.trim(),
      title: title.trim(),
      description: description.trim(),
      category,
      vendorId: user.uid,
      vendorName: sellerStore?.storeName || user.displayName || 'Meridian Vendor',
      priceUsd: Math.max(1, Number(priceUsd) || 99),
      costUsd: Math.max(1, (Number(priceUsd) || 99) * 0.55),
      totalStock: Math.max(0, Math.floor(Number(totalStock) || 10)),
      imageUrl: '/src/assets/images/product_desk_lamp_1795767478869.jpg',
      isBundle,
      subscriptionEligible: subEligible,
      subscriptionDiscountPct: subEligible ? 10 : 0,
      isNew: true,
    });
    setTitle('');
    setSku('');
    setDescription('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      {/* Header & KPI Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <div className="text-xs text-stone-500 uppercase tracking-wider">Vendor Portal</div>
          <h1 className="font-display text-2xl font-bold text-[#141413]">
            {sellerStore?.storeName || 'Admin Seller Workspace'}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg self-start">
          {(
            [
              ['catalog', 'Products & Stock'],
              ['orders', `Fulfillment (${sellerOrders.length})`],
              ['settlements', 'Settlements'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                tab === id ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600 hover:text-[#141413]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Publish New Product */}
          <form
            onSubmit={handleCreateProduct}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
              <PackagePlus className="w-4 h-4" />
              <span>Publish New Listing</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Product Title"
                className="col-span-2 px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU (e.g. VND-102)"
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
              >
                {categories
                  .filter((c) => c.name !== 'All')
                  .map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={priceUsd}
                onChange={(e) => setPriceUsd(e.target.value)}
                placeholder="Price (USD)"
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg tabular-nums"
              />
              <input
                type="number"
                min={0}
                required
                value={totalStock}
                onChange={(e) => setTotalStock(e.target.value)}
                placeholder="Stock Qty"
                className="px-3 py-2 text-sm border border-stone-300 rounded-lg tabular-nums"
              />
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Commercial description & materials..."
                className="col-span-2 px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>

            <div className="flex items-center gap-4 text-xs text-stone-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={isBundle} onChange={(e) => setIsBundle(e.target.checked)} />
                <span>Product Bundle</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={subEligible} onChange={(e) => setSubEligible(e.target.checked)} />
                <span>Subscription Eligible (-10%)</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
            >
              Publish to Live Storefront
            </button>
          </form>

          {/* Existing Vendor Listings & Warehouse Stock */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-200 font-display text-sm font-semibold text-[#141413]">
                Active Vendor Catalog ({myProducts.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F8F6] text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="py-3 px-4 font-medium">Product</th>
                      <th className="py-3 px-4 font-medium">SKU</th>
                      <th className="py-3 px-4 font-medium text-right">Price</th>
                      <th className="py-3 px-4 font-medium text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {myProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-stone-50">
                        <td className="py-3 px-4 font-medium text-[#141413]">{p.title}</td>
                        <td className="py-3 px-4 font-mono-tabular text-stone-500">{p.sku}</td>
                        <td className="py-3 px-4 text-right font-semibold">{formatMoney(p.priceUsd, currency)}</td>
                        <td className="py-3 px-4 text-right">{p.totalStock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Multi-Warehouse Stock Control */}
            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#141413]">
                <Warehouse className="w-4 h-4" />
                <span>Multi-Warehouse Inventory Allocation</span>
              </div>
              <div className="divide-y divide-stone-100">
                {warehouseStock
                  .filter((ws) => isAdmin || ws.vendorId === user.uid)
                  .slice(0, 8)
                  .map((ws) => (
                    <div key={ws.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-medium text-[#141413]">{ws.warehouseName}</span>
                        <span className="text-stone-500 ml-2 font-mono-tabular">{ws.productId}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold">{ws.quantity} units</span>
                        <button
                          type="button"
                          onClick={() => updateWarehouseStockQty(ws.id, ws.quantity + 5)}
                          className="px-2 py-1 rounded border border-stone-300 hover:bg-stone-100 cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
            <Truck className="w-4 h-4" />
            <span>Vendor Fulfillment Queue (Triggers Live Customer Socket.IO Alerts)</span>
          </div>
          {sellerOrders.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No incoming vendor orders yet.</p>
          ) : (
            <div className="divide-y divide-stone-200">
              {sellerOrders.map((o) => (
                <div key={o.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#141413]">
                      Order #{o.orderNumber} · {o.customerName}
                    </div>
                    <div className="text-xs text-stone-500">
                      {o.shippingAddress} · {o.items.length} item(s) · Current: {o.status.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(['processing', 'shipped', 'delivered'] as OrderStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={o.status === 'cancelled' || o.status === 'delivered'}
                        onClick={() => updateOrderStatus(o, st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer border disabled:opacity-40 ${
                          o.status === st
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-white text-stone-700 border-stone-300 hover:border-[#141413]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settlements' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
          <div className="bg-white border border-stone-200 rounded-xl p-6">
            <div className="text-xs text-stone-500 uppercase tracking-wider">Gross Vendor Revenue</div>
            <div className="font-display text-2xl font-bold text-[#141413] mt-1">
              {formatMoney(grossVendorSalesUsd, currency)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-6">
            <div className="text-xs text-stone-500 uppercase tracking-wider">
              Platform Commission ({commissionRate}%)
            </div>
            <div className="font-display text-2xl font-bold text-rose-700 mt-1">
              -{formatMoney(platformFeeUsd, currency)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-6">
            <div className="text-xs text-stone-500 uppercase tracking-wider">Net Seller Settlement</div>
            <div className="font-display text-2xl font-bold text-emerald-700 mt-1">
              {formatMoney(netPayoutUsd, currency)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
