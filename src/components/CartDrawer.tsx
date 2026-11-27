import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { UI_COPY, formatMoney } from '../data/seedCatalog';
import { Order, PaymentMethod } from '../types/marketplace';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onViewOrders: () => void;
}

export function CartDrawer({ open, onClose, onViewOrders }: CartDrawerProps) {
  const {
    user,
    userProfile,
    cart,
    currency,
    language,
    taxRules,
    loyaltyAccount,
    updateCartQty,
    removeFromCart,
    placeOrder,
    loginWithGoogle,
  } = useMarketplace();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setCustomerName((prev) => prev || userProfile.displayName || '');
      setCustomerPhone((prev) => prev || userProfile.phone || '');
      setShippingAddress((prev) => prev || userProfile.address || '');
      setPostalCode((prev) => prev || userProfile.postalCode || '');
    } else if (user?.displayName) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [userProfile, user]);

  if (!open) return null;

  const copy = UI_COPY[language];
  const subtotalUsd = cart.reduce((sum, i) => sum + i.priceUsd * i.quantity, 0);
  const activeTaxRate = taxRules.filter((t) => t.active).reduce((sum, t) => sum + t.ratePct, 0);
  const taxUsd = (subtotalUsd * activeTaxRate) / 100;
  const redeemablePts = useLoyaltyPoints ? Math.min(loyaltyAccount?.pointsBalance || 0, Math.floor(subtotalUsd * 20)) : 0;
  const discountUsd = redeemablePts * 0.05;
  const totalUsd = Math.max(0, subtotalUsd + taxUsd - discountUsd);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!user) {
      await loginWithGoogle();
      return;
    }
    if (customerName.trim().length < 2 || customerPhone.trim().length < 5 || shippingAddress.trim().length < 5 || postalCode.trim().length < 2) {
      setFormError('Please fill in valid recipient name, phone, street address, and postal code.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await placeOrder({
        customerName,
        customerPhone,
        shippingAddress,
        postalCode,
        paymentMethod,
        redeemPoints: redeemablePts,
      });
      if (order) {
        setConfirmedOrder(order);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white h-full flex flex-col border-l border-stone-200 shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
            <ShoppingBag className="w-4 h-4" />
            <span>
              {copy.bag} ({cart.reduce((s, i) => s + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label="Close bag drawer"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmedOrder ? (
            <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-emerald-800 font-display text-lg font-semibold">
                <CheckCircle2 className="w-5 h-5" />
                <span>Order #{confirmedOrder.orderNumber} Confirmed</span>
              </div>
              <p className="text-sm text-stone-700">
                Preparing multi-vendor split shipment across {confirmedOrder.sellerIds.length} vendor(s). Real-time
                status alerts are enabled.
              </p>
              <div className="bg-white border border-stone-200 rounded-lg p-4 text-xs space-y-2 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-stone-500">Payment Method</span>
                  <span className="font-medium uppercase">{confirmedOrder.paymentMethod}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Total Charged</span>
                  <span className="font-semibold text-[#141413]">{formatMoney(confirmedOrder.totalUsd, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Deliver To</span>
                  <span className="text-right max-w-[220px] truncate">{confirmedOrder.shippingAddress}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                  onViewOrders();
                }}
                className="w-full py-3 rounded-lg bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
              >
                Track Order in Orders Portal
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-medium text-stone-700">Your shopping bag is empty.</p>
              <p className="text-xs text-stone-500">Add studio hardware, apparel, or bundles to proceed to checkout.</p>
            </div>
          ) : (
            <>
              {/* Line Items */}
              <div className="divide-y divide-stone-100">
                {cart.map((item) => (
                  <div key={item.productId} className="py-4 flex gap-4">
                    <div className="w-20 h-16 rounded-lg bg-[#F1F0EC] overflow-hidden shrink-0 border border-stone-200">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#141413] truncate">{item.title}</h4>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          aria-label="Remove item"
                          className="text-stone-400 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {item.vendorName}
                        {item.isSubscription ? ' · Monthly Auto-Ship' : ''}
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center border border-stone-200 rounded-md">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                            className="w-7 h-7 inline-flex items-center justify-center hover:bg-stone-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                            className="w-7 h-7 inline-flex items-center justify-center hover:bg-stone-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-[#141413] tabular-nums">
                          {formatMoney(item.priceUsd * item.quantity, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Totals & Loyalty */}
              <div className="border-t border-b border-stone-200 py-4 space-y-2.5 text-sm tabular-nums">
                {loyaltyAccount && loyaltyAccount.pointsBalance > 0 && (
                  <label className="flex items-center justify-between gap-2 text-xs bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 cursor-pointer">
                    <span>
                      Redeem {loyaltyAccount.pointsBalance} Loyalty Points (save up to{' '}
                      {formatMoney(loyaltyAccount.pointsBalance * 0.05, currency)})
                    </span>
                    <input
                      type="checkbox"
                      checked={useLoyaltyPoints}
                      onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                  </label>
                )}
                <div className="flex justify-between text-stone-600">
                  <span>{copy.subtotal}</span>
                  <span>{formatMoney(subtotalUsd, currency)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>
                    {copy.tax} ({activeTaxRate.toFixed(1)}%)
                  </span>
                  <span>{formatMoney(taxUsd, currency)}</span>
                </div>
                {discountUsd > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Loyalty Discount</span>
                    <span>-{formatMoney(discountUsd, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-[#141413] pt-2 border-t border-stone-100">
                  <span>{copy.total}</span>
                  <span>{formatMoney(totalUsd, currency)}</span>
                </div>
              </div>

              {/* Checkout Form */}
              <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
                <h3 className="font-display text-sm font-semibold text-[#141413]">Delivery & Payment Verification</h3>

                {!user && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Sign in with Google to save your order to the live database and receive real-time shipping alerts.
                  </div>
                )}

                {formError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    maxLength={120}
                    className="px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                  />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone Number"
                    maxLength={32}
                    className="px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Street Address, Building & City"
                  maxLength={300}
                  className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Postal Code"
                    maxLength={24}
                    className="px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentMethod === 'cod' ? 'border-[#141413] bg-stone-100 text-[#141413]' : 'border-stone-300 text-stone-600'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>COD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentMethod === 'card' ? 'border-[#141413] bg-stone-100 text-[#141413]' : 'border-stone-300 text-stone-600'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Card</span>
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Footer CTA */}
        {!confirmedOrder && cart.length > 0 && (
          <div className="p-6 border-t border-stone-200 bg-white">
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              {!user
                ? copy.signInGoogle
                : submitting
                  ? 'Processing Order...'
                  : `${copy.placeOrder} · ${formatMoney(totalUsd, currency)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
