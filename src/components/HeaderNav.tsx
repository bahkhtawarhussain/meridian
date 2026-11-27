import React, { useState } from 'react';
import { Bell, Globe, LogIn, LogOut, Menu, MessageSquare, ShoppingBag, X } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { EXCHANGE_RATES, UI_COPY } from '../data/seedCatalog';
import { CurrencyCode, PortalView } from '../types/marketplace';

interface HeaderNavProps {
  activeView: PortalView;
  setActiveView: (v: PortalView) => void;
  onOpenCart: () => void;
  onOpenSupport: (tab?: 'chat' | 'ai' | 'alerts') => void;
}

export function HeaderNav({ activeView, setActiveView, onOpenCart, onOpenSupport }: HeaderNavProps) {
  const {
    user,
    isAdmin,
    currency,
    language,
    setCurrency,
    setLanguage,
    cart,
    notifications,
    loyaltyAccount,
    loginWithGoogle,
    logout,
  } = useMarketplace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const copy = UI_COPY[language];
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadAlerts = notifications.filter((n) => !n.read).length;

  const navItems: { id: PortalView; label: string }[] = [
    { id: 'showroom', label: copy.navShowroom },
    { id: 'storefront', label: copy.navCatalog },
    { id: 'orders', label: copy.navOrders },
    { id: 'seller', label: copy.navSeller },
    { id: 'admin', label: copy.navAdmin },
  ];

  const handleNav = (id: PortalView) => {
    setActiveView(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="sticky top-0 z-40 bg-[#F8F8F6] border-b border-stone-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('showroom')}
          className="font-display text-xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#141413]"
        >
          {copy.brand}
        </button>

        {/* Zone 2: 5 single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-[#141413] border-[#141413]'
                    : 'text-stone-500 border-transparent hover:text-[#141413]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (+ mobile menu button on small viewports) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">
              {copy.bag} ({cartCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-stone-200 bg-white text-[#141413]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Workspace & Storefront Utility Strip */}
      <div className="border-t border-stone-200/80 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <div className="flex flex-wrap items-center gap-3">
            {/* Language Toggle */}
            <div className="inline-flex items-center gap-1 bg-stone-100 p-0.5 rounded-md">
              <Globe className="w-3.5 h-3.5 text-stone-500 ml-1.5 mr-0.5" />
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                  language === 'en' ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600 hover:text-[#141413]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ur')}
                className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                  language === 'ur' ? 'bg-white text-[#141413] shadow-xs' : 'text-stone-600 hover:text-[#141413]'
                }`}
              >
                اردو
              </button>
            </div>

            {/* Currency Selector */}
            <label className="inline-flex items-center gap-1.5">
              <span className="text-stone-400">Currency</span>
              <select
                aria-label="Currency selector"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="bg-stone-100 border border-stone-200 rounded-md px-2 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:ring-1 focus:ring-[#141413]"
              >
                {(Object.keys(EXCHANGE_RATES) as CurrencyCode[]).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>

            {loyaltyAccount && (
              <span className="hidden sm:inline text-stone-500 tabular-nums">
                {copy.loyaltyPoints}: <strong className="text-[#141413]">{loyaltyAccount.pointsBalance}</strong> ·{' '}
                {loyaltyAccount.tier}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenSupport('chat')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md hover:bg-stone-100 text-stone-700 font-medium whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{copy.liveChat}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSupport('alerts')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md hover:bg-stone-100 text-stone-700 font-medium whitespace-nowrap cursor-pointer tabular-nums"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {copy.notifications} ({unreadAlerts})
              </span>
            </button>

            {user ? (
              <div className="inline-flex items-center gap-2 pl-2 border-l border-stone-200">
                <span className="max-w-[140px] truncate font-medium text-[#141413]">
                  {user.displayName || user.email}
                  {isAdmin ? ' · Admin' : ''}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 text-stone-500 hover:text-[#141413] cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{copy.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={loginWithGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-stone-100 hover:bg-stone-200 text-[#141413] font-medium whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{copy.signInGoogle}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-t border-stone-200 px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                activeView === item.id ? 'bg-[#141413] text-white' : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
