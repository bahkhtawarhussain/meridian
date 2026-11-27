import React, { useEffect, useState } from 'react';
import { Bell, Box, MessageSquare, Package, RefreshCw, Send, ShieldCheck, Star, Warehouse, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { UI_COPY, formatMoney } from '../data/seedCatalog';
import { Product, ProductAnswer, ProductQuestion } from '../types/marketplace';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onOpenSellerChat: (vendorId: string, vendorName: string, productTitle: string) => void;
  onInspect3D?: (product: Product) => void;
}

export function ProductDetailModal({ product, onClose, onOpenSellerChat, onInspect3D }: ProductDetailModalProps) {
  const {
    user,
    isAdmin,
    sellerStore,
    currency,
    language,
    warehouseStock,
    addToCart,
    toggleBackInStockWatch,
    notificationPref,
    askProductQuestion,
    answerProductQuestion,
    subscribeProductQuestions,
  } = useMarketplace();

  const [qty, setQty] = useState(1);
  const [purchaseMode, setPurchaseMode] = useState<'once' | 'subscription'>('once');
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [answers, setAnswers] = useState<ProductAnswer[]>([]);
  const [questionDraft, setQuestionDraft] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!product) return;
    setQty(1);
    setPurchaseMode('once');
    const unsub = subscribeProductQuestions(product.id, setQuestions, setAnswers);
    return () => unsub();
  }, [product, subscribeProductQuestions]);

  if (!product) return null;

  const copy = UI_COPY[language];
  const displayTitle = language === 'ur' && product.titleUr ? product.titleUr : product.title;
  const stockByWarehouse = warehouseStock.filter((w) => w.productId === product.id);
  const isOutOfStock = product.totalStock <= 0;
  const isWatched = notificationPref?.watchedProductIds?.includes(product.id) ?? false;
  const canAnswerQa = Boolean(user && (isAdmin || sellerStore || product.vendorId === user.uid));

  const effectiveUnitUsd =
    purchaseMode === 'subscription' && product.subscriptionEligible
      ? Number((product.priceUsd * (1 - (product.subscriptionDiscountPct || 10) / 100)).toFixed(2))
      : product.priceUsd;

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionDraft.trim()) return;
    await askProductQuestion(product.id, questionDraft);
    setQuestionDraft('');
  };

  const handleAnswerSubmit = async (q: ProductQuestion) => {
    const draft = answerDrafts[q.id];
    if (!draft?.trim()) return;
    await answerProductQuestion(q, draft);
    setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-0 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white sm:rounded-2xl border border-stone-200 overflow-hidden max-h-[100vh] sm:max-h-[90vh] flex flex-col">
        {/* Top Close Strip */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white sticky top-0 z-10">
          <div className="text-xs text-stone-500 truncate">
            {product.category} / {product.sku} · {product.vendorName}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg hover:bg-stone-100 text-stone-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-10 pb-24 sm:pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Media Gallery */}
            <div className="lg:col-span-6 lg:sticky lg:top-4">
              <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F1F0EC] border border-stone-200">
                <img
                  src={product.imageUrl}
                  alt={displayTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {onInspect3D && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onInspect3D(product);
                    }}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer shadow-md"
                  >
                    <Box className="w-4 h-4" />
                    <span>{copy.inspectIn3D}</span>
                  </button>
                )}
              </div>

              {/* Multi-Warehouse Availability */}
              <div className="mt-4 border border-stone-200 rounded-xl p-4 bg-[#F8F8F6]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#141413] mb-3">
                  <Warehouse className="w-4 h-4 text-stone-500" />
                  <span>Multi-Warehouse Stock Breakdown</span>
                </div>
                {stockByWarehouse.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {stockByWarehouse.map((ws) => (
                      <div key={ws.id} className="bg-white border border-stone-200 rounded-lg px-3 py-2">
                        <div className="text-[11px] text-stone-500 truncate">{ws.warehouseName}</div>
                        <div className="text-sm font-semibold text-[#141413] tabular-nums">
                          {ws.quantity} units
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500 tabular-nums">
                    Total central inventory: {product.totalStock} units
                  </p>
                )}
              </div>
            </div>

            {/* Right Contiguous Purchase Module */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <div className="flex items-center gap-3 text-xs text-stone-500 mb-2">
                  <span>{product.vendorName}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-[#141413] font-medium tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {(product.rating ?? 4.8).toFixed(1)} ({product.reviewCount ?? 24} reviews)
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#141413] leading-tight text-balance">
                  {displayTitle}
                </h2>
                <div className="mt-3 text-2xl font-semibold text-[#141413] tabular-nums">
                  {formatMoney(effectiveUnitUsd, currency)}
                  {purchaseMode === 'subscription' && (
                    <span className="ml-2 text-sm font-normal text-emerald-700">
                      ({product.subscriptionDiscountPct || 10}% recurring savings)
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm sm:text-base text-stone-600 leading-relaxed">{product.description}</p>

              {/* Subscription vs One-Time Option */}
              {product.subscriptionEligible && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#141413]">Purchase Frequency</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPurchaseMode('once')}
                      className={`px-3 py-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                        purchaseMode === 'once'
                          ? 'border-[#141413] bg-stone-50 text-[#141413]'
                          : 'border-stone-200 text-stone-600 hover:border-stone-300'
                      }`}
                    >
                      <div>One-time purchase</div>
                      <div className="text-stone-500 tabular-nums mt-0.5">{formatMoney(product.priceUsd, currency)}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurchaseMode('subscription')}
                      className={`px-3 py-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                        purchaseMode === 'subscription'
                          ? 'border-[#141413] bg-stone-50 text-[#141413]'
                          : 'border-stone-200 text-stone-600 hover:border-stone-300'
                      }`}
                    >
                      <div className="inline-flex items-center gap-1">
                        <RefreshCw className="w-3 h-3" />
                        <span>Monthly auto-ship</span>
                      </div>
                      <div className="text-emerald-700 tabular-nums mt-0.5">
                        Save {product.subscriptionDiscountPct || 10}%
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Quantity & Primary Purchase Actions */}
              <div className="pt-2 space-y-3">
                {isOutOfStock ? (
                  <button
                    type="button"
                    onClick={() => toggleBackInStockWatch(product.id)}
                    className="w-full py-3 px-5 rounded-xl border border-[#141413] text-[#141413] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-stone-50 cursor-pointer min-h-[44px]"
                  >
                    <Bell className="w-4 h-4" />
                    <span>{isWatched ? 'Back-in-Stock Alert Active' : copy.notifyBackInStock}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="inline-flex items-center border border-stone-300 rounded-lg bg-white">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="w-10 h-11 text-stone-700 hover:bg-stone-100 rounded-l-lg cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-10 text-center text-sm font-medium tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(product.totalStock, q + 1))}
                        className="w-10 h-11 text-stone-700 hover:bg-stone-100 rounded-r-lg cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(product, qty, purchaseMode === 'subscription');
                        onClose();
                      }}
                      className="flex-1 py-3 px-6 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-stone-800 transition-colors cursor-pointer min-h-[44px]"
                    >
                      {copy.addToBag} — {formatMoney(effectiveUnitUsd * qty, currency)}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-stone-600">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    {copy.codAvailable}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSellerChat(product.vendorId, product.vendorName, product.title)}
                    className="inline-flex items-center gap-1.5 text-[#141413] font-medium hover:underline cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message {product.vendorName}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Product Q&A Section */}
          <section className="pt-8 border-t border-stone-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#141413]">Product Questions & Answers</h3>
                <p className="text-xs text-stone-500">Ask verified vendors directly about sizing, voltage, or compatibility.</p>
              </div>
            </div>

            <form onSubmit={handleQuestionSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                maxLength={600}
                placeholder={user ? 'Ask a question about this product...' : 'Sign in with Google to ask a question'}
                disabled={!user}
                className="flex-1 px-4 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#141413] disabled:bg-stone-100"
              />
              <button
                type="submit"
                disabled={!user || questionDraft.trim().length < 4}
                className="px-5 py-2.5 rounded-lg bg-[#141413] text-white text-sm font-medium hover:bg-stone-800 disabled:opacity-40 cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>Post Question</span>
              </button>
            </form>

            {questions.length === 0 ? (
              <div className="text-sm text-stone-500 py-4 border border-dashed border-stone-200 rounded-xl text-center">
                No questions yet for this item.
              </div>
            ) : (
              <div className="space-y-4">
                {questions.map((q) => {
                  const qAnswers = answers.filter((a) => a.questionId === q.id);
                  return (
                    <div key={q.id} className="border border-stone-200 rounded-xl p-4 space-y-3 bg-[#F8F8F6]/60">
                      <div>
                        <div className="text-xs text-stone-500 mb-1">
                          Asked by <strong className="text-[#141413]">{q.authorName}</strong>
                        </div>
                        <p className="text-sm font-medium text-[#141413]">{q.questionText}</p>
                      </div>

                      {qAnswers.map((a) => (
                        <div key={a.id} className="bg-white border border-stone-200 rounded-lg p-3 text-sm">
                          <div className="text-xs text-emerald-700 font-medium mb-1">
                            {a.responderName} · Verified Response
                          </div>
                          <p className="text-stone-700">{a.answerText}</p>
                        </div>
                      ))}

                      {canAnswerQa && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={answerDrafts[q.id] || ''}
                            onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            placeholder="Write an official seller/admin answer..."
                            className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleAnswerSubmit(q)}
                            className="px-3.5 py-2 rounded-lg bg-[#141413] text-white text-xs font-medium cursor-pointer"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Mobile Sticky Buy Bar (< 15% viewport height) */}
        {!isOutOfStock && (
          <div className="sm:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 px-4 py-2.5 flex items-center justify-between gap-3 z-20">
            <div className="text-sm font-semibold text-[#141413] tabular-nums">
              {formatMoney(effectiveUnitUsd * qty, currency)}
            </div>
            <button
              type="button"
              onClick={async () => {
                await addToCart(product, qty, purchaseMode === 'subscription');
                onClose();
              }}
              className="px-5 py-2.5 rounded-lg bg-[#141413] text-white text-sm font-semibold min-h-[44px]"
            >
              {copy.addToBag}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
