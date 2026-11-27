import React, { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { HeaderNav } from './components/HeaderNav';
import { Showroom3D } from './components/Showroom3D';
import { StorefrontView } from './components/StorefrontView';
import { OrdersView } from './components/OrdersView';
import { SellerHubView } from './components/SellerHubView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { SupportNotificationsDrawer } from './components/SupportNotificationsDrawer';
import { PortalView, Product } from './types/marketplace';

function MarketplaceShell() {
  const { language, toastMessage } = useMarketplace();
  const [activeView, setActiveView] = useState<PortalView>('showroom');
  const [showroomProductId, setShowroomProductId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportTab, setSupportTab] = useState<'chat' | 'ai' | 'alerts'>('chat');
  const [targetSeller, setTargetSeller] = useState<{
    vendorId: string;
    vendorName: string;
    productTitle: string;
  } | null>(null);

  const openSupport = (tab: 'chat' | 'ai' | 'alerts' = 'chat') => {
    setTargetSeller(null);
    setSupportTab(tab);
    setSupportOpen(true);
  };

  const openShowroom = (p?: Product) => {
    if (p) setShowroomProductId(p.id);
    setActiveView('showroom');
  };

  const isShowroom = activeView === 'showroom';

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className={`${isShowroom ? 'h-screen overflow-hidden' : 'min-h-screen'} flex flex-col bg-[#F8F8F6] text-[#141413]`}
    >
      <HeaderNav
        activeView={activeView}
        setActiveView={setActiveView}
        onOpenCart={() => setCartOpen(true)}
        onOpenSupport={openSupport}
      />

      <main className={isShowroom ? 'flex-1 relative min-h-0 overflow-hidden' : 'flex-1'}>
        {activeView === 'showroom' && (
          <Showroom3D
            initialProductId={showroomProductId}
            onInspectDetails={(p) => setSelectedProduct(p)}
          />
        )}
        {activeView === 'storefront' && (
          <StorefrontView
            onSelectProduct={(p) => setSelectedProduct(p)}
            onInspect3D={openShowroom}
            onOpenAiSupport={() => openSupport('ai')}
          />
        )}
        {activeView === 'orders' && <OrdersView />}
        {activeView === 'seller' && <SellerHubView />}
        {activeView === 'admin' && <AdminConsoleView />}
      </main>

      {!isShowroom && (
        <footer className="border-t border-stone-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
            <span>© 2026 Meridian Market. Multi-Vendor Commercial Marketplace.</span>
            <div className="flex items-center gap-6">
              <button type="button" onClick={() => setActiveView('showroom')} className="hover:text-[#141413] cursor-pointer">
                3D Studio
              </button>
              <button type="button" onClick={() => setActiveView('storefront')} className="hover:text-[#141413] cursor-pointer">
                Catalog
              </button>
              <button type="button" onClick={() => setActiveView('orders')} className="hover:text-[#141413] cursor-pointer">
                Orders
              </button>
              <button type="button" onClick={() => setActiveView('seller')} className="hover:text-[#141413] cursor-pointer">
                Seller Hub
              </button>
              <button type="button" onClick={() => openSupport('ai')} className="hover:text-[#141413] cursor-pointer">
                Support
              </button>
            </div>
          </div>
        </footer>
      )}

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onInspect3D={openShowroom}
        onOpenSellerChat={(vendorId, vendorName, productTitle) => {
          setSelectedProduct(null);
          setTargetSeller({ vendorId, vendorName, productTitle });
          setSupportTab('chat');
          setSupportOpen(true);
        }}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onViewOrders={() => setActiveView('orders')}
      />

      <SupportNotificationsDrawer
        open={supportOpen}
        initialTab={supportTab}
        targetSeller={targetSeller}
        onClose={() => setSupportOpen(false)}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#141413] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg border border-stone-700"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceProvider>
        <MarketplaceShell />
      </MarketplaceProvider>
    </ErrorBoundary>
  );
}
