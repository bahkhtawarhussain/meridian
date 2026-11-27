import React, { useState } from 'react';
import { Award, FileText, Package, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatMoney } from '../data/seedCatalog';
import { Order } from '../types/marketplace';

export function OrdersView() {
  const {
    user,
    currency,
    orders,
    subscriptions,
    loyaltyAccount,
    loyaltyTransactions,
    reorderOrder,
    cancelOrder,
    updateSubscriptionStatus,
    loginWithGoogle,
  } = useMarketplace();

  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
          <Package className="w-10 h-10 text-stone-300 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#141413]">Customer Orders & Loyalty</h1>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Sign in with Google to track live split-vendor shipments, download invoices, manage recurring subscriptions,
            and redeem loyalty points.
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 pb-20">
      {/* Top Loyalty Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500 uppercase tracking-wider">Loyalty Balance</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-[#141413] tabular-nums">
              {loyaltyAccount?.pointsBalance ?? 0} pts
            </span>
            <span className="text-xs text-stone-500">({loyaltyAccount?.tier || 'Member'} Tier)</span>
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500 uppercase tracking-wider">Placed Orders</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#141413] tabular-nums">{orders.length}</div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500 uppercase tracking-wider">Active Subscriptions</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#141413] tabular-nums">
            {subscriptions.filter((s) => s.status === 'active').length}
          </div>
        </div>
      </div>

      {/* Orders List */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#141413]">Order History & Split Shipments</h2>
        {orders.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
            You have not placed any orders yet.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-100 pb-4">
                  <div>
                    <div className="text-xs text-stone-500 uppercase tracking-wider">
                      Order #{order.orderNumber} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                    </div>
                    <div className="text-sm font-semibold text-[#141413] mt-0.5">
                      Status: <span className="uppercase">{order.status}</span>
                      {order.fraudFlagged && (
                        <span className="ml-2 text-xs text-amber-700 font-normal">· Pending Verification</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#141413] tabular-nums mr-2">
                      {formatMoney(order.totalUsd, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-[#141413] hover:bg-stone-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reorder</span>
                    </button>
                    {order.status !== 'delivered' && order.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => cancelOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Split Line Items */}
                <div className="divide-y divide-stone-100">
                  {order.items.map((item, idx) => (
                    <div key={`${item.productId}_${idx}`} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div>
                        <div className="font-medium text-[#141413]">
                          {item.title} × {item.quantity}
                        </div>
                        <div className="text-xs text-stone-500">
                          {item.vendorName} · Hub {item.warehouseCode || 'KHI-01'} · Tracking {item.trackingCode || 'Pending'}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-medium text-[#141413]">
                          {formatMoney(item.unitPriceUsd * item.quantity, currency)}
                        </div>
                        <div className="text-xs text-stone-500 uppercase">{item.fulfillmentStatus}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Subscriptions & Loyalty Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
            <RefreshCw className="w-4 h-4" />
            <span>Recurring Subscriptions</span>
          </div>
          {subscriptions.length === 0 ? (
            <p className="text-xs text-stone-500">No active recurring product subscriptions.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium text-[#141413]">{sub.productTitle}</div>
                    <div className="text-xs text-stone-500 tabular-nums">
                      {sub.cadence} · Next: {sub.nextBillingDate} · {sub.status.toUpperCase()}
                    </div>
                  </div>
                  {sub.status !== 'cancelled' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateSubscriptionStatus(sub, sub.status === 'active' ? 'paused' : 'active')}
                        className="px-2.5 py-1.5 rounded-md border border-stone-300 text-xs font-medium cursor-pointer"
                      >
                        {sub.status === 'active' ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSubscriptionStatus(sub, 'cancelled')}
                        className="px-2.5 py-1.5 rounded-md border border-rose-200 text-rose-700 text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
            <Award className="w-4 h-4" />
            <span>Loyalty Points Ledger</span>
          </div>
          {loyaltyTransactions.length === 0 ? (
            <p className="text-xs text-stone-500">Welcome bonus (250 pts) active. Earn points on every order.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {loyaltyTransactions.slice(0, 6).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-stone-700">{tx.reason}</span>
                  <span className={`font-semibold tabular-nums ${tx.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#141413]">Tax Invoice #{invoiceOrder.orderNumber}</h3>
                <p className="text-xs text-stone-500">Meridian Market Commercial Settlement</p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="text-xs font-medium text-stone-600 hover:text-[#141413] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="text-xs space-y-1 text-stone-600">
              <div>
                <strong>Billed To:</strong> {invoiceOrder.customerName} ({invoiceOrder.customerPhone})
              </div>
              <div>
                <strong>Address:</strong> {invoiceOrder.shippingAddress}, {invoiceOrder.postalCode}
              </div>
            </div>
            <div className="border-t border-b border-stone-200 py-3 space-y-2 text-xs tabular-nums">
              {invoiceOrder.items.map((item, i) => (
                <div key={i} className="flex justify-between">
                  <span>
                    {item.title} × {item.quantity}
                  </span>
                  <span>{formatMoney(item.unitPriceUsd * item.quantity, currency)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatMoney(invoiceOrder.subtotalUsd, currency)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Tax</span>
                <span>{formatMoney(invoiceOrder.taxUsd, currency)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#141413] pt-1">
                <span>Total</span>
                <span>{formatMoney(invoiceOrder.totalUsd, currency)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
            >
              Print / Save PDF Invoice
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
