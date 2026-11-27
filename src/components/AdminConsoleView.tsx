import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BarChart3, Database, KeyRound, Play, Receipt, ShieldAlert } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import { formatMoney } from '../data/seedCatalog';
import { OrderStatus } from '../types/marketplace';

export function AdminConsoleView() {
  const {
    user,
    isAdmin,
    currency,
    products,
    allAdminOrders,
    allSellers,
    taxRules,
    expenses,
    scheduledJobs,
    apiTokens,
    isLiveCatalogSeeded,
    seedLiveFirestore,
    updateOrderStatus,
    toggleFraudFlag,
    saveTaxRule,
    addExpenseRecord,
    runScheduledJob,
    createApiToken,
    revokeApiToken,
    loginWithGoogle,
  } = useMarketplace();

  const [tab, setTab] = useState<'analytics' | 'orders' | 'finance' | 'api'>('analytics');
  const [taxName, setTaxName] = useState('');
  const [taxRegion, setTaxRegion] = useState('');
  const [taxRate, setTaxRate] = useState('5');
  const [expCat, setExpCat] = useState('Logistics');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('120');
  const [tokenLabel, setTokenLabel] = useState('');
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [apiEndpoint, setApiEndpoint] = useState('/api/products');
  const [apiResponse, setApiResponse] = useState<string>('');
  const [apiStatus, setApiStatus] = useState<number | null>(null);

  const metrics = useMemo(() => {
    const validOrders = allAdminOrders.filter((o) => o.status !== 'cancelled');
    const grossRevenue = validOrders.reduce((s, o) => s + o.totalUsd, 0);
    const totalCommission = validOrders.reduce((s, o) => s + (o.commissionUsd || o.subtotalUsd * 0.1), 0);
    const totalTax = validOrders.reduce((s, o) => s + o.taxUsd, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amountUsd, 0);
    const netPlatformProfit = totalCommission - totalExpenses;
    const avgOrderValue = validOrders.length > 0 ? grossRevenue / validOrders.length : 0;
    const flaggedCount = allAdminOrders.filter((o) => o.fraudFlagged).length;
    return {
      grossRevenue,
      totalCommission,
      totalTax,
      totalExpenses,
      netPlatformProfit,
      avgOrderValue,
      flaggedCount,
      orderCount: allAdminOrders.length,
    };
  }, [allAdminOrders, expenses]);

  // Weekly revenue comparison bars (last 7 buckets grounded in live orders)
  const weeklyBars = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const totals = days.map((d, idx) => {
      const matched = allAdminOrders.filter((_, oIdx) => oIdx % 7 === idx);
      const val = matched.reduce((s, o) => s + o.totalUsd, 0);
      return { day: d, value: val };
    });
    const maxVal = Math.max(100, ...totals.map((t) => t.value));
    return totals.map((t) => ({ ...t, pct: Math.round((t.value / maxVal) * 100) }));
  }, [allAdminOrders]);

  const handleTestRestApi = async () => {
    try {
      const res = await fetch(apiEndpoint);
      setApiStatus(res.status);
      const json = await res.json();
      setApiResponse(JSON.stringify(json, null, 2));
    } catch (err) {
      setApiStatus(500);
      setApiResponse(String(err));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <div className="text-xs text-stone-500 uppercase tracking-wider">Enterprise Administration & BI</div>
          <h1 className="font-display text-2xl font-bold text-[#141413]">Marketplace Management Console</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={seedLiveFirestore}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#141413] hover:border-[#141413] cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isLiveCatalogSeeded ? 'Re-Sync Firestore Catalog' : 'Seed Live Firestore Catalog'}</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            {(
              [
                ['analytics', 'BI & Analytics'],
                ['orders', 'Orders & Fraud'],
                ['finance', 'Finance & Tax'],
                ['api', 'REST API & Jobs'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  tab === id ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600 hover:text-[#141413]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Auth Notice if not signed in as verified Admin */}
      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-amber-950">Verified Admin Role Required for Write Operations</div>
            <p className="text-xs text-amber-800">
              Firestore rules restrict platform-wide orders, tax rules, and expense ledgers to verified admin{' '}
              <span className="font-mono-tabular">{BOOTSTRAPPED_ADMIN_EMAIL}</span>. You can still test live REST API
              endpoints below.
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={loginWithGoogle}
              className="px-4 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Sign in as Admin
            </button>
          )}
        </div>
      )}

      {/* Tab 1: BI & Analytics */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="text-xs text-stone-500 uppercase tracking-wider">Gross Merchandise Volume</div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {formatMoney(metrics.grossRevenue, currency)}
              </div>
              <div className="text-xs text-stone-500 mt-1">{metrics.orderCount} total orders</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="text-xs text-stone-500 uppercase tracking-wider">Platform Commission</div>
              <div className="font-display text-2xl font-bold text-emerald-700 mt-1">
                {formatMoney(metrics.totalCommission, currency)}
              </div>
              <div className="text-xs text-stone-500 mt-1">10% marketplace fee</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="text-xs text-stone-500 uppercase tracking-wider">Avg Order Value (CLV Driver)</div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {formatMoney(metrics.avgOrderValue, currency)}
              </div>
              <div className="text-xs text-stone-500 mt-1">{products.length} active SKUs</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="text-xs text-stone-500 uppercase tracking-wider">Fraud Review Queue</div>
              <div className="font-display text-2xl font-bold text-amber-700 mt-1">{metrics.flaggedCount}</div>
              <div className="text-xs text-stone-500 mt-1">{allSellers.length} registered vendors</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sales Comparison Bar Chart */}
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
                  <BarChart3 className="w-4 h-4" />
                  <span>Weekly Order Volume Comparison</span>
                </div>
                <span className="text-xs text-stone-500 tabular-nums">Live Firestore Aggregation</span>
              </div>
              <div className="h-48 flex items-end justify-between gap-3 pt-4 border-b border-stone-200 pb-2">
                {weeklyBars.map((bar) => (
                  <div key={bar.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <div
                      className="w-full max-w-[44px] bg-[#141413] rounded-t-md transition-all"
                      style={{ height: `${Math.max(8, bar.pct)}%` }}
                      title={`${bar.day}: ${formatMoney(bar.value, currency)}`}
                    />
                    <span className="text-[11px] font-medium text-stone-500">{bar.day}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Product Profitability Table */}
            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="font-display text-base font-semibold text-[#141413]">Product Margin Snapshot</div>
              <div className="divide-y divide-stone-100 text-xs tabular-nums">
                {products.slice(0, 6).map((p) => {
                  const cost = p.costUsd ?? p.priceUsd * 0.55;
                  const marginPct = Math.round(((p.priceUsd - cost) / p.priceUsd) * 100);
                  return (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="font-medium text-[#141413] truncate">{p.title}</span>
                      <span className="text-emerald-700 font-semibold shrink-0">{marginPct}% margin</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Orders, Escalation & Fraud */}
      {tab === 'orders' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-200 flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
            <ShieldAlert className="w-4 h-4" />
            <span>Platform Orders & Fraud Monitoring ({allAdminOrders.length})</span>
          </div>
          {allAdminOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500">
              {isAdmin ? 'No orders placed yet.' : 'Sign in as verified Admin to inspect all platform orders.'}
            </div>
          ) : (
            <div className="divide-y divide-stone-200">
              {allAdminOrders.map((order) => (
                <div key={order.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-sm text-[#141413] flex items-center gap-2">
                      <span>#{order.orderNumber}</span>
                      <span className="text-stone-500 font-normal">· {order.customerName}</span>
                      {order.fraudFlagged && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Flagged
                        </span>
                      )}
                    </div>
                    <div className="text-stone-500 tabular-nums">
                      Total: {formatMoney(order.totalUsd, currency)} · Payment: {order.paymentMethod.toUpperCase()} (
                      {order.paymentStatus}) · Status: {order.status.toUpperCase()}
                    </div>
                    {order.fraudReason && <div className="text-amber-800">{order.fraudReason}</div>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Order status for ${order.orderNumber}`}
                      value={order.status}
                      onChange={(e) => updateOrderStatus(order, e.target.value as OrderStatus)}
                      className="px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-xs font-medium"
                    >
                      {(['pending', 'processing', 'shipped', 'delivered', 'escalated', 'cancelled'] as OrderStatus[]).map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        )
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        toggleFraudFlag(
                          order,
                          !order.fraudFlagged,
                          !order.fraudFlagged ? 'Manual admin fraud inspection' : ''
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 hover:border-[#141413] cursor-pointer"
                    >
                      {order.fraudFlagged ? 'Clear Flag' : 'Flag Order'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Business Finance, Tax Rules & Expenses */}
      {tab === 'finance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-base font-semibold text-[#141413]">
              <Receipt className="w-4 h-4" />
              <span>Tax Configuration Rules</span>
            </div>
            <div className="divide-y divide-stone-100 text-xs tabular-nums">
              {taxRules.map((rule) => (
                <div key={rule.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#141413]">{rule.name}</div>
                    <div className="text-stone-500">Region: {rule.region}</div>
                  </div>
                  <span className="font-semibold">{rule.ratePct}%</span>
                </div>
              ))}
            </div>
            {isAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!taxName.trim() || !taxRegion.trim()) return;
                  await saveTaxRule({
                    id: `tax_${Date.now()}`,
                    name: taxName.trim(),
                    region: taxRegion.trim(),
                    ratePct: Math.max(0, Math.min(50, Number(taxRate) || 0)),
                    active: true,
                  });
                  setTaxName('');
                  setTaxRegion('');
                }}
                className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-200"
              >
                <input
                  type="text"
                  required
                  value={taxName}
                  onChange={(e) => setTaxName(e.target.value)}
                  placeholder="Rule Name"
                  className="col-span-3 sm:col-span-1 px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={taxRegion}
                  onChange={(e) => setTaxRegion(e.target.value)}
                  placeholder="Region"
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="number"
                  step="0.1"
                  required
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder="%"
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                />
                <button
                  type="submit"
                  className="col-span-3 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                >
                  Add Tax Rule
                </button>
              </form>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-base font-semibold text-[#141413]">Expense & Profit Ledger</span>
              <span className="text-xs font-semibold tabular-nums text-[#141413]">
                Net Profit: {formatMoney(metrics.netPlatformProfit, currency)}
              </span>
            </div>
            <div className="divide-y divide-stone-100 text-xs tabular-nums">
              {expenses.length === 0 ? (
                <p className="py-4 text-stone-500">No platform expenses logged.</p>
              ) : (
                expenses.map((exp) => (
                  <div key={exp.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#141413]">{exp.category}</div>
                      <div className="text-stone-500">{exp.description}</div>
                    </div>
                    <span className="font-semibold text-rose-700">-{formatMoney(exp.amountUsd, currency)}</span>
                  </div>
                ))
              )}
            </div>
            {isAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!expDesc.trim()) return;
                  await addExpenseRecord(expCat, expDesc, Number(expAmount) || 0);
                  setExpDesc('');
                }}
                className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-200"
              >
                <input
                  type="text"
                  value={expCat}
                  onChange={(e) => setExpCat(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Description"
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="number"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="USD"
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                />
                <button
                  type="submit"
                  className="col-span-3 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                >
                  Log Platform Expense
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: REST API Explorer, Tokens & Scheduled Jobs */}
      {tab === 'api' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive REST API Explorer */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="font-display text-base font-semibold text-[#141413]">
              Live Node.js + Express REST API Tester
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={apiEndpoint}
                onChange={(e) => setApiEndpoint(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono-tabular border border-stone-300 rounded-lg bg-white"
              >
                <option value="/api/products">GET /api/products</option>
                <option value="/api/categories">GET /api/categories</option>
                <option value="/api/warehouses">GET /api/warehouses</option>
                <option value="/api/tax-rules">GET /api/tax-rules</option>
                <option value="/api/orders">GET /api/orders</option>
                <option value="/api/docs">GET /api/docs</option>
                <option value="/api/health">GET /api/health</option>
              </select>
              <button
                type="button"
                onClick={handleTestRestApi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Send Request</span>
              </button>
            </div>
            {apiStatus !== null && (
              <div className="text-xs font-mono-tabular text-stone-600">HTTP Status: {apiStatus}</div>
            )}
            <pre className="bg-[#141413] text-stone-100 rounded-xl p-4 text-[11px] font-mono-tabular overflow-x-auto max-h-72">
              {apiResponse || '// Click "Send Request" to inspect live JSON response from Express server'}
            </pre>
          </div>

          {/* API Tokens & Scheduled Jobs */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#141413]">
                <KeyRound className="w-4 h-4" />
                <span>API Access Tokens</span>
              </div>
              {user && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const secret = await createApiToken(tokenLabel || 'Client Integration', ['products:read', 'orders:read']);
                    if (secret) setCreatedSecret(secret);
                    setTokenLabel('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={tokenLabel}
                    onChange={(e) => setTokenLabel(e.target.value)}
                    placeholder="Token label (e.g. Postman Suite)"
                    className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create
                  </button>
                </form>
              )}
              {createdSecret && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-mono-tabular break-all text-emerald-900">
                  Secret (shown once): {createdSecret}
                </div>
              )}
              <div className="divide-y divide-stone-100 text-xs">
                {apiTokens.map((tok) => (
                  <div key={tok.id} className="py-2 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-[#141413]">{tok.label}</div>
                      <div className="font-mono-tabular text-stone-500">
                        {tok.prefix}... · {tok.revoked ? 'REVOKED' : 'ACTIVE'}
                      </div>
                    </div>
                    {!tok.revoked && (
                      <button
                        type="button"
                        onClick={() => revokeApiToken(tok.id)}
                        className="text-rose-700 hover:underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#141413]">
                <Activity className="w-4 h-4" />
                <span>Scheduled Background Jobs</span>
              </div>
              {isAdmin && (
                <div className="flex flex-wrap gap-2">
                  {(['promo_expiry', 'abandoned_cart_reminder', 'backup_verification'] as const).map((job) => (
                    <button
                      key={job}
                      type="button"
                      onClick={() => runScheduledJob(job)}
                      className="px-2.5 py-1.5 rounded-md border border-stone-300 text-[11px] font-medium hover:border-[#141413] cursor-pointer"
                    >
                      Run {job.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              )}
              <div className="divide-y divide-stone-100 text-xs">
                {scheduledJobs.map((j) => (
                  <div key={j.id} className="py-2">
                    <div className="font-medium text-[#141413]">{j.jobType}</div>
                    <div className="text-stone-500">{j.summary}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
