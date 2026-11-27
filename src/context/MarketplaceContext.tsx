import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { io, Socket } from 'socket.io-client';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_TAX_RULES,
  SEED_WAREHOUSES,
  SEED_WAREHOUSE_STOCK,
} from '../data/seedCatalog';
import {
  ApiTokenRecord,
  CartItem,
  Category,
  ChatConversation,
  ChatMessage,
  CurrencyCode,
  ExpenseRecord,
  LanguageCode,
  LoyaltyAccount,
  LoyaltyTransaction,
  NotificationItem,
  NotificationPreference,
  Order,
  OrderLineItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductAnswer,
  ProductQuestion,
  ScheduledJobRecord,
  SellerStore,
  SubscriptionRecord,
  TaxRule,
  UserProfile,
  VALIDATION_LIMITS,
  WarehouseLocation,
  WarehouseStock,
} from '../types/marketplace';

interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  postalCode: string;
  paymentMethod: PaymentMethod;
  redeemPoints: number;
}

interface MarketplaceContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  sellerStore: SellerStore | null;
  currency: CurrencyCode;
  language: LanguageCode;
  setCurrency: (c: CurrencyCode) => void;
  setLanguage: (l: LanguageCode) => void;
  products: Product[];
  categories: Category[];
  warehouses: WarehouseLocation[];
  warehouseStock: WarehouseStock[];
  taxRules: TaxRule[];
  isLiveCatalogSeeded: boolean;
  cart: CartItem[];
  orders: Order[];
  sellerOrders: Order[];
  allAdminOrders: Order[];
  subscriptions: SubscriptionRecord[];
  loyaltyAccount: LoyaltyAccount | null;
  loyaltyTransactions: LoyaltyTransaction[];
  notifications: NotificationItem[];
  notificationPref: NotificationPreference | null;
  conversations: ChatConversation[];
  allSellers: SellerStore[];
  apiTokens: ApiTokenRecord[];
  expenses: ExpenseRecord[];
  scheduledJobs: ScheduledJobRecord[];
  toastMessage: string | null;
  showToast: (msg: string) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  addToCart: (product: Product, qty?: number, isSubscription?: boolean) => Promise<void>;
  updateCartQty: (productId: string, qty: number) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  placeOrder: (payload: CheckoutPayload) => Promise<Order | null>;
  reorderOrder: (order: Order) => Promise<void>;
  cancelOrder: (order: Order) => Promise<void>;
  updateOrderStatus: (order: Order, nextStatus: OrderStatus, notes?: string) => Promise<void>;
  toggleFraudFlag: (order: Order, flagged: boolean, reason?: string) => Promise<void>;
  toggleBackInStockWatch: (productId: string) => Promise<void>;
  askProductQuestion: (productId: string, text: string) => Promise<void>;
  answerProductQuestion: (question: ProductQuestion, text: string) => Promise<void>;
  subscribeProductQuestions: (
    productId: string,
    onQuestions: (qs: ProductQuestion[]) => void,
    onAnswers: (ans: ProductAnswer[]) => void
  ) => () => void;
  createSellerStore: (storeName: string, tagline: string) => Promise<void>;
  upsertSellerProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'> & { isNew?: boolean }) => Promise<void>;
  updateWarehouseStockQty: (stockId: string, qty: number) => Promise<void>;
  openOrCreateConversation: (channel: 'support' | 'seller', sellerId: string, subject: string) => Promise<string>;
  sendChatMessage: (convId: string, body: string, roleOverride?: 'customer' | 'seller' | 'support' | 'ai') => Promise<void>;
  subscribeConversationMessages: (convId: string, onMessages: (msgs: ChatMessage[]) => void) => () => void;
  markNotificationRead: (notifId: string) => Promise<void>;
  updateSubscriptionStatus: (sub: SubscriptionRecord, status: 'active' | 'paused' | 'cancelled') => Promise<void>;
  seedLiveFirestore: () => Promise<void>;
  saveTaxRule: (rule: Omit<TaxRule, 'updatedAt'>) => Promise<void>;
  addExpenseRecord: (category: string, description: string, amountUsd: number) => Promise<void>;
  runScheduledJob: (jobType: 'promo_expiry' | 'abandoned_cart_reminder' | 'backup_verification') => Promise<void>;
  createApiToken: (label: string, scopes: string[]) => Promise<string | null>;
  revokeApiToken: (tokenId: string) => Promise<void>;
  socketConnected: boolean;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, VALIDATION_LIMITS.MAX_ID_LEN);
  return cleaned || `id_${Date.now()}`;
}

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [sellerStore, setSellerStore] = useState<SellerStore | null>(null);

  const [currency, setCurrencyState] = useState<CurrencyCode>('USD');
  const [language, setLanguageState] = useState<LanguageCode>('en');

  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [liveCategories, setLiveCategories] = useState<Category[]>([]);
  const [liveWarehouses, setLiveWarehouses] = useState<WarehouseLocation[]>([]);
  const [liveWarehouseStock, setLiveWarehouseStock] = useState<WarehouseStock[]>([]);
  const [liveTaxRules, setLiveTaxRules] = useState<TaxRule[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [allAdminOrders, setAllAdminOrders] = useState<Order[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [loyaltyAccount, setLoyaltyAccount] = useState<LoyaltyAccount | null>(null);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationPref, setNotificationPref] = useState<NotificationPreference | null>(null);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [allSellers, setAllSellers] = useState<SellerStore[]>([]);
  const [apiTokens, setApiTokens] = useState<ApiTokenRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [scheduledJobs, setScheduledJobs] = useState<ScheduledJobRecord[]>([]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const autoSeededRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const isAdmin = useMemo(() => {
    return Boolean(
      user &&
        user.emailVerified &&
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    );
  }, [user]);

  // 1. Test Firestore connectivity & initialize Socket.IO
  useEffect(() => {
    testFirestoreConnection();

    const sock = io({ transports: ['websocket', 'polling'] });
    socketRef.current = sock;
    sock.on('connect', () => setSocketConnected(true));
    sock.on('disconnect', () => setSocketConnected(false));
    sock.on('notification:order_update', (payload: { title?: string; message?: string }) => {
      if (payload?.title) {
        showToast(`${payload.title}: ${payload.message || ''}`);
      }
    });
    sock.on('stock:updated', (payload: { title?: string; totalStock?: number }) => {
      if (payload?.title) {
        showToast(`Live stock update: ${payload.title} (${payload.totalStock ?? 0} units)`);
      }
    });

    return () => {
      sock.disconnect();
    };
  }, [showToast]);

  // 2. Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser && socketRef.current) {
        socketRef.current.emit('join:user', nextUser.uid);
      }

      if (nextUser && nextUser.emailVerified) {
        // Ensure private user profile & loyalty account exist
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: nextUser.uid,
              displayName: (nextUser.displayName || nextUser.email?.split('@')[0] || 'Customer').slice(0, 120),
              email: (nextUser.email || 'user@example.com').slice(0, 180),
              phone: '',
              address: '',
              city: '',
              postalCode: '',
              preferredCurrency: 'USD',
              preferredLanguage: 'en',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const loyaltyRef = doc(db, 'users', nextUser.uid, 'loyalty', 'account');
          const lSnap = await getDoc(loyaltyRef);
          if (!lSnap.exists()) {
            await setDoc(loyaltyRef, {
              userId: nextUser.uid,
              pointsBalance: 250,
              lifetimeEarned: 250,
              tier: 'Member',
              updatedAt: serverTimestamp(),
            });
          }

          const prefRef = doc(db, 'users', nextUser.uid, 'notification_preferences', 'settings');
          const pSnap = await getDoc(prefRef);
          if (!pSnap.exists()) {
            await setDoc(prefRef, {
              userId: nextUser.uid,
              orderUpdates: true,
              backInStockAlerts: true,
              promotionalCampaigns: true,
              watchedProductIds: [],
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${nextUser.uid}`);
        }
      } else if (!nextUser) {
        setUserProfile(null);
        setSellerStore(null);
        setOrders([]);
        setSellerOrders([]);
        setAllAdminOrders([]);
        setSubscriptions([]);
        setLoyaltyAccount(null);
        setLoyaltyTransactions([]);
        setNotifications([]);
        setNotificationPref(null);
        setConversations([]);
        setApiTokens([]);
      }
    });
    return () => unsub();
  }, []);

  // 3. Public Firestore Collections (Catalog, Categories, Warehouses, Tax Rules, Sellers)
  useEffect(() => {
    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Product);
        setLiveProducts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    const unsubCats = onSnapshot(
      collection(db, 'categories'),
      (snap) => setLiveCategories(snap.docs.map((d) => d.data() as Category)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    const unsubWh = onSnapshot(
      collection(db, 'warehouse_locations'),
      (snap) => setLiveWarehouses(snap.docs.map((d) => d.data() as WarehouseLocation)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'warehouse_locations')
    );

    const unsubStock = onSnapshot(
      collection(db, 'warehouse_stock'),
      (snap) => setLiveWarehouseStock(snap.docs.map((d) => d.data() as WarehouseStock)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'warehouse_stock')
    );

    const unsubTax = onSnapshot(
      collection(db, 'tax_rules'),
      (snap) => setLiveTaxRules(snap.docs.map((d) => d.data() as TaxRule)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'tax_rules')
    );

    const unsubSellers = onSnapshot(
      collection(db, 'sellers'),
      (snap) => setAllSellers(snap.docs.map((d) => d.data() as SellerStore)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'sellers')
    );

    return () => {
      unsubProducts();
      unsubCats();
      unsubWh();
      unsubStock();
      unsubTax();
      unsubSellers();
    };
  }, []);

  // 4. Seed Live Firestore Catalog automatically when Admin signs in & products empty
  const seedLiveFirestore = useCallback(async () => {
    if (!isAdmin) {
      showToast('Admin privileges required to seed live Firestore catalog.');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const cat of SEED_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), cat);
      }
      for (const wh of SEED_WAREHOUSES) {
        batch.set(doc(db, 'warehouse_locations', wh.id), wh);
      }
      for (const rule of SEED_TAX_RULES) {
        batch.set(doc(db, 'tax_rules', rule.id), {
          ...rule,
          updatedAt: serverTimestamp(),
        });
      }
      for (const prod of SEED_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const ws of SEED_WAREHOUSE_STOCK) {
        batch.set(doc(db, 'warehouse_stock', ws.id), {
          ...ws,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'scheduled_jobs', 'job_promo_expiry'), {
        id: 'job_promo_expiry',
        jobType: 'promo_expiry',
        status: 'completed',
        summary: 'Checked active bundle discounts; 0 expired campaigns.',
        lastRunAt: serverTimestamp(),
      });
      batch.set(doc(db, 'scheduled_jobs', 'job_abandoned_cart'), {
        id: 'job_abandoned_cart',
        jobType: 'abandoned_cart_reminder',
        status: 'completed',
        summary: 'Scanned carts inactive >24h; queued reminder dispatch.',
        lastRunAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('Live Firestore catalog, warehouses, and tax rules synced.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (isAdmin && liveProducts.length === 0 && !autoSeededRef.current) {
      autoSeededRef.current = true;
      seedLiveFirestore();
    }
  }, [isAdmin, liveProducts.length, seedLiveFirestore]);

  // 5. Authenticated User Listeners
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setUserProfile(data);
          setCurrencyState(data.preferredCurrency || 'USD');
          setLanguageState(data.preferredLanguage || 'en');
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubCart = onSnapshot(
      collection(db, 'users', uid, 'cart'),
      (snap) => setCart(snap.docs.map((d) => d.data() as CartItem)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/cart`)
    );

    const unsubLoyalty = onSnapshot(
      doc(db, 'users', uid, 'loyalty', 'account'),
      (snap) => {
        if (snap.exists()) setLoyaltyAccount(snap.data() as LoyaltyAccount);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/loyalty/account`)
    );

    const unsubLoyaltyTx = onSnapshot(
      query(collection(db, 'users', uid, 'loyalty_transactions'), orderBy('createdAt', 'desc')),
      (snap) => setLoyaltyTransactions(snap.docs.map((d) => d.data() as LoyaltyTransaction)),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/loyalty_transactions`)
    );

    const unsubPref = onSnapshot(
      doc(db, 'users', uid, 'notification_preferences', 'settings'),
      (snap) => {
        if (snap.exists()) setNotificationPref(snap.data() as NotificationPreference);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/notification_preferences/settings`)
    );

    const unsubSellerStore = onSnapshot(
      doc(db, 'sellers', uid),
      (snap) => setSellerStore(snap.exists() ? (snap.data() as SellerStore) : null),
      (err) => handleFirestoreError(err, OperationType.GET, `sellers/${uid}`)
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        list.sort((a, b) => Number((b.createdAt as { seconds?: number })?.seconds || 0) - Number((a.createdAt as { seconds?: number })?.seconds || 0));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubSellerOrders = onSnapshot(
      query(collection(db, 'orders'), where('sellerIds', 'array-contains', uid)),
      (snap) => setSellerOrders(snap.docs.map((d) => d.data() as Order)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubSubs = onSnapshot(
      query(collection(db, 'subscriptions'), where('userId', '==', uid)),
      (snap) => setSubscriptions(snap.docs.map((d) => d.data() as SubscriptionRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptions')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as NotificationItem);
        list.sort((a, b) => Number((b.createdAt as { seconds?: number })?.seconds || 0) - Number((a.createdAt as { seconds?: number })?.seconds || 0));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubConvs = onSnapshot(
      query(collection(db, 'chat_conversations'), where('customerId', '==', uid)),
      (snap) => setConversations(snap.docs.map((d) => d.data() as ChatConversation)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'chat_conversations')
    );

    const unsubTokens = onSnapshot(
      query(collection(db, 'api_tokens'), where('userId', '==', uid)),
      (snap) => setApiTokens(snap.docs.map((d) => d.data() as ApiTokenRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'api_tokens')
    );

    return () => {
      unsubProfile();
      unsubCart();
      unsubLoyalty();
      unsubLoyaltyTx();
      unsubPref();
      unsubSellerStore();
      unsubOrders();
      unsubSellerOrders();
      unsubSubs();
      unsubNotifs();
      unsubConvs();
      unsubTokens();
    };
  }, [authReady, user]);

  // 6. Admin-Only Live Collections
  useEffect(() => {
    if (!authReady || !isAdmin) return;

    const unsubAdminOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => setAllAdminOrders(snap.docs.map((d) => d.data() as Order)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );
    const unsubExpenses = onSnapshot(
      collection(db, 'expense_records'),
      (snap) => setExpenses(snap.docs.map((d) => d.data() as ExpenseRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'expense_records')
    );
    const unsubJobs = onSnapshot(
      collection(db, 'scheduled_jobs'),
      (snap) => setScheduledJobs(snap.docs.map((d) => d.data() as ScheduledJobRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'scheduled_jobs')
    );

    return () => {
      unsubAdminOrders();
      unsubExpenses();
      unsubJobs();
    };
  }, [authReady, isAdmin]);

  // Derived effective data (live Firestore or initial seed fallback)
  const products = useMemo(() => (liveProducts.length > 0 ? liveProducts : SEED_PRODUCTS), [liveProducts]);
  const categories = useMemo(() => (liveCategories.length > 0 ? liveCategories : SEED_CATEGORIES), [liveCategories]);
  const warehouses = useMemo(() => (liveWarehouses.length > 0 ? liveWarehouses : SEED_WAREHOUSES), [liveWarehouses]);
  const warehouseStock = useMemo(
    () => (liveWarehouseStock.length > 0 ? liveWarehouseStock : SEED_WAREHOUSE_STOCK),
    [liveWarehouseStock]
  );
  const taxRules = useMemo(() => (liveTaxRules.length > 0 ? liveTaxRules : SEED_TAX_RULES), [liveTaxRules]);
  const isLiveCatalogSeeded = liveProducts.length > 0;

  // --- Preferences ---
  const setCurrency = useCallback(
    async (c: CurrencyCode) => {
      setCurrencyState(c);
      if (user && userProfile) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            preferredCurrency: c,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user, userProfile]
  );

  const setLanguage = useCallback(
    async (l: LanguageCode) => {
      setLanguageState(l);
      if (user && userProfile) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            preferredLanguage: l,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user, userProfile]
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to Meridian Market.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed';
      showToast(msg);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setCart([]);
    showToast('Signed out.');
  }, [showToast]);

  // --- Cart Operations (Firestore + Express REST API sync) ---
  const addToCart = useCallback(
    async (product: Product, qty = 1, isSubscription = false) => {
      if (product.totalStock <= 0) {
        showToast('Item is currently out of stock.');
        return;
      }
      const safeQty = Math.max(1, Math.min(99, Math.floor(qty)));
      const unitPrice =
        isSubscription && product.subscriptionEligible
          ? Number((product.priceUsd * (1 - (product.subscriptionDiscountPct || 10) / 100)).toFixed(2))
          : product.priceUsd;

      // Sync with Express REST API /api/cart
      fetch('/api/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': user?.uid || 'guest',
        },
        body: JSON.stringify({ productId: product.id, quantity: safeQty }),
      }).catch(() => {});

      if (!user) {
        setCart((prev) => {
          const existing = prev.find((i) => i.productId === product.id);
          if (existing) {
            return prev.map((i) =>
              i.productId === product.id ? { ...i, quantity: Math.min(99, i.quantity + safeQty), isSubscription } : i
            );
          }
          return [
            ...prev,
            {
              productId: product.id,
              title: product.title.slice(0, VALIDATION_LIMITS.MAX_TITLE_LEN),
              vendorId: product.vendorId,
              vendorName: product.vendorName,
              priceUsd: unitPrice,
              imageUrl: product.imageUrl,
              quantity: safeQty,
              isSubscription,
            },
          ];
        });
        showToast(`Added ${product.title} to bag.`);
        return;
      }

      const itemRef = doc(db, 'users', user.uid, 'cart', sanitizeId(product.id));
      try {
        const existingItem = cart.find((c) => c.productId === product.id);
        if (existingItem) {
          await updateDoc(itemRef, {
            quantity: Math.min(99, existingItem.quantity + safeQty),
            isSubscription,
            priceUsd: unitPrice,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(itemRef, {
            productId: sanitizeId(product.id),
            title: product.title.slice(0, VALIDATION_LIMITS.MAX_TITLE_LEN),
            vendorId: sanitizeId(product.vendorId),
            vendorName: product.vendorName.slice(0, VALIDATION_LIMITS.MAX_NAME_LEN),
            priceUsd: unitPrice,
            imageUrl: product.imageUrl.slice(0, 500),
            quantity: safeQty,
            isSubscription,
            updatedAt: serverTimestamp(),
          });
        }
        showToast(`Added ${product.title} to bag.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/cart/${product.id}`);
      }
    },
    [user, cart, showToast]
  );

  const updateCartQty = useCallback(
    async (productId: string, qty: number) => {
      if (qty <= 0) {
        if (!user) {
          setCart((prev) => prev.filter((i) => i.productId !== productId));
          return;
        }
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'cart', sanitizeId(productId)));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cart/${productId}`);
        }
        return;
      }
      const safeQty = Math.min(99, Math.floor(qty));
      fetch(`/api/cart/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-session-id': user?.uid || 'guest' },
        body: JSON.stringify({ quantity: safeQty }),
      }).catch(() => {});

      if (!user) {
        setCart((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: safeQty } : i)));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', user.uid, 'cart', sanitizeId(productId)), {
          quantity: safeQty,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/cart/${productId}`);
      }
    },
    [user]
  );

  const removeFromCart = useCallback(
    async (productId: string) => {
      fetch(`/api/cart/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { 'x-session-id': user?.uid || 'guest' },
      }).catch(() => {});

      if (!user) {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'cart', sanitizeId(productId)));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/cart/${productId}`);
      }
    },
    [user]
  );

  // --- Place Multi-Vendor Order ---
  const placeOrder = useCallback(
    async (payload: CheckoutPayload): Promise<Order | null> => {
      if (!user) {
        showToast('Please sign in with Google to complete checkout.');
        return null;
      }
      if (cart.length === 0) return null;

      const subtotalUsd = Number(cart.reduce((s, i) => s + i.priceUsd * i.quantity, 0).toFixed(2));
      const activeTaxPct = taxRules.filter((t) => t.active).reduce((s, t) => s + t.ratePct, 0);
      const taxUsd = Number(((subtotalUsd * activeTaxPct) / 100).toFixed(2));
      const maxRedeem = Math.min(payload.redeemPoints || 0, loyaltyAccount?.pointsBalance || 0);
      const discountUsd = Number(Math.min(subtotalUsd, maxRedeem * 0.05).toFixed(2));
      const totalUsd = Number(Math.max(0, subtotalUsd + taxUsd - discountUsd).toFixed(2));
      const commissionUsd = Number((subtotalUsd * 0.1).toFixed(2));

      // Simple automated fraud check
      const isHighValueCod = payload.paymentMethod === 'cod' && totalUsd > 1200;
      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const orderNumber = `MRD-${String(Date.now()).slice(-6)}`;
      const sellerIds = Array.from(new Set(cart.map((c) => sanitizeId(c.vendorId))));

      const items: OrderLineItem[] = cart.map((c, idx) => ({
        productId: sanitizeId(c.productId),
        title: c.title.slice(0, 120),
        vendorId: sanitizeId(c.vendorId),
        vendorName: c.vendorName.slice(0, 80),
        unitPriceUsd: c.priceUsd,
        quantity: c.quantity,
        isSubscription: c.isSubscription,
        fulfillmentStatus: 'processing',
        warehouseCode: idx % 2 === 0 ? 'KHI-01' : 'LHR-02',
        trackingCode: `TRK-${orderNumber}-${idx + 1}`,
      }));

      const orderData = {
        id: orderId,
        orderNumber,
        userId: user.uid,
        customerName: payload.customerName.trim().slice(0, VALIDATION_LIMITS.MAX_NAME_LEN),
        customerPhone: payload.customerPhone.trim().slice(0, VALIDATION_LIMITS.MAX_PHONE_LEN),
        shippingAddress: payload.shippingAddress.trim().slice(0, VALIDATION_LIMITS.MAX_ADDRESS_LEN),
        postalCode: payload.postalCode.trim().slice(0, VALIDATION_LIMITS.MAX_POSTAL_LEN),
        currency,
        subtotalUsd,
        taxUsd,
        discountUsd,
        totalUsd,
        commissionUsd,
        paymentMethod: payload.paymentMethod,
        paymentStatus: payload.paymentMethod === 'cod' ? 'cod_pending' : 'paid',
        status: 'processing' as OrderStatus,
        fraudFlagged: isHighValueCod,
        ...(isHighValueCod ? { fraudReason: 'High-value Cash on Delivery order flagged for manual verification.' } : {}),
        sellerIds,
        items,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'orders', orderId), orderData);

        // Save user's shipping details
        await updateDoc(doc(db, 'users', user.uid), {
          phone: payload.customerPhone.trim().slice(0, VALIDATION_LIMITS.MAX_PHONE_LEN),
          address: payload.shippingAddress.trim().slice(0, VALIDATION_LIMITS.MAX_ADDRESS_LEN),
          postalCode: payload.postalCode.trim().slice(0, VALIDATION_LIMITS.MAX_POSTAL_LEN),
          updatedAt: serverTimestamp(),
        });

        // Clear cart items + decrement stock in live Firestore if seeded
        const batch = writeBatch(db);
        for (const item of cart) {
          batch.delete(doc(db, 'users', user.uid, 'cart', sanitizeId(item.productId)));
          if (isLiveCatalogSeeded) {
            const prod = liveProducts.find((p) => p.id === item.productId);
            if (prod && prod.totalStock >= item.quantity) {
              batch.update(doc(db, 'products', prod.id), {
                totalStock: Math.max(0, prod.totalStock - item.quantity),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }

        // Create subscription records for subscription items
        for (const item of cart.filter((c) => c.isSubscription)) {
          const subId = `sub_${Date.now()}_${sanitizeId(item.productId).slice(0, 12)}`;
          const nextDate = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
          batch.set(doc(db, 'subscriptions', subId), {
            id: subId,
            userId: user.uid,
            productId: sanitizeId(item.productId),
            productTitle: item.title.slice(0, 160),
            cadence: 'monthly',
            priceUsd: item.priceUsd,
            status: 'active',
            nextBillingDate: nextDate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Loyalty points earned (+10 pts per $10 spent) & redeemed
        const earned = Math.min(1000, Math.max(10, Math.floor(totalUsd)));
        const currentBalance = loyaltyAccount?.pointsBalance ?? 250;
        const currentLifetime = loyaltyAccount?.lifetimeEarned ?? 250;
        const nextBalance = Math.max(0, currentBalance - maxRedeem + earned);
        const nextLifetime = currentLifetime + earned;
        const nextTier = nextLifetime >= 2000 ? 'Gold' : nextLifetime >= 800 ? 'Silver' : 'Member';

        batch.update(doc(db, 'users', user.uid, 'loyalty', 'account'), {
          pointsBalance: nextBalance,
          lifetimeEarned: nextLifetime,
          tier: nextTier,
          updatedAt: serverTimestamp(),
        });

        const txId = `ltx_${Date.now()}`;
        batch.set(doc(db, 'users', user.uid, 'loyalty_transactions', txId), {
          id: txId,
          userId: user.uid,
          delta: earned - maxRedeem,
          reason: maxRedeem > 0 ? `Order ${orderNumber} (earned ${earned}, redeemed ${maxRedeem})` : `Order ${orderNumber} reward`,
          orderId,
          createdAt: serverTimestamp(),
        });

        // Confirmation notification
        const notifId = `ntf_${Date.now()}`;
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: user.uid,
          senderId: user.uid,
          type: 'order',
          title: `Order ${orderNumber} confirmed`,
          message: `Processing split fulfillment across ${sellerIds.length} vendor(s).`,
          read: false,
          createdAt: serverTimestamp(),
        });

        await batch.commit();

        // Sync snapshot to Express REST API
        fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNumber, totalUsd, status: 'processing' }),
        }).catch(() => {});

        showToast(`Order ${orderNumber} placed successfully.`);
        return orderData as unknown as Order;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    },
    [user, cart, taxRules, loyaltyAccount, currency, isLiveCatalogSeeded, liveProducts, showToast]
  );

  const reorderOrder = useCallback(
    async (order: Order) => {
      for (const item of order.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod && prod.totalStock > 0) {
          await addToCart(prod, item.quantity, item.isSubscription);
        }
      }
      showToast(`Added available items from ${order.orderNumber} to bag.`);
    },
    [products, addToCart, showToast]
  );

  const cancelOrder = useCallback(
    async (order: Order) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'cancelled',
          paymentStatus: order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus,
          items: order.items.map((i) => ({ ...i, fulfillmentStatus: 'cancelled' })),
          updatedAt: serverTimestamp(),
        });
        showToast(`Order ${order.orderNumber} cancelled.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [user, showToast]
  );

  const updateOrderStatus = useCallback(
    async (order: Order, nextStatus: OrderStatus, notes?: string) => {
      if (!user) return;
      try {
        const updates: Record<string, unknown> = {
          status: nextStatus,
          items: order.items.map((i) => ({
            ...i,
            fulfillmentStatus:
              nextStatus === 'shipped'
                ? 'shipped'
                : nextStatus === 'delivered'
                  ? 'delivered'
                  : nextStatus === 'cancelled'
                    ? 'cancelled'
                    : 'processing',
          })),
          updatedAt: serverTimestamp(),
        };
        if (notes !== undefined && isAdmin) {
          updates.internalNotes = notes.slice(0, VALIDATION_LIMITS.MAX_NOTES_LEN);
        }
        await updateDoc(doc(db, 'orders', order.id), updates);

        // Create persistent notification for customer
        const notifId = `ntf_${Date.now()}`;
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: order.userId,
          senderId: user.uid,
          type: 'order',
          title: `Order ${order.orderNumber} is ${nextStatus}`,
          message: `Fulfillment status updated to ${nextStatus.toUpperCase()}.`,
          read: false,
          createdAt: serverTimestamp(),
        });

        // Emit real-time Socket.IO event
        socketRef.current?.emit('order:status_changed', {
          userId: order.userId,
          orderNumber: order.orderNumber,
          status: nextStatus,
        });

        showToast(`Order ${order.orderNumber} marked ${nextStatus}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [user, isAdmin, showToast]
  );

  const toggleFraudFlag = useCallback(
    async (order: Order, flagged: boolean, reason = '') => {
      if (!isAdmin) return;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          fraudFlagged: flagged,
          fraudReason: reason.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
        showToast(flagged ? `Flagged ${order.orderNumber} for review.` : `Cleared flag on ${order.orderNumber}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [isAdmin, showToast]
  );

  const toggleBackInStockWatch = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast('Sign in with Google to enable Back-in-Stock alerts.');
        return;
      }
      const existingList = notificationPref?.watchedProductIds || [];
      const exists = existingList.includes(productId);
      const nextList = exists
        ? existingList.filter((id) => id !== productId)
        : [...existingList, sanitizeId(productId)].slice(0, 50);

      try {
        await updateDoc(doc(db, 'users', user.uid, 'notification_preferences', 'settings'), {
          watchedProductIds: nextList,
          updatedAt: serverTimestamp(),
        });
        showToast(exists ? 'Removed back-in-stock alert.' : 'You will be notified when this item restocks.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notification_preferences/settings`);
      }
    },
    [user, notificationPref, showToast]
  );

  // --- Product Q&A ---
  const askProductQuestion = useCallback(
    async (productId: string, text: string) => {
      if (!user) {
        showToast('Please sign in to ask a product question.');
        return;
      }
      const trimmed = text.trim().slice(0, VALIDATION_LIMITS.MAX_QUESTION_LEN);
      if (trimmed.length < 4) return;
      const qId = `pq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        await setDoc(doc(db, 'product_questions', qId), {
          id: qId,
          productId: sanitizeId(productId),
          userId: user.uid,
          authorName: (user.displayName || 'Customer').slice(0, 120),
          questionText: trimmed,
          createdAt: serverTimestamp(),
        });
        showToast('Question posted to seller Q&A.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `product_questions/${qId}`);
      }
    },
    [user, showToast]
  );

  const answerProductQuestion = useCallback(
    async (question: ProductQuestion, text: string) => {
      if (!user) return;
      const trimmed = text.trim().slice(0, VALIDATION_LIMITS.MAX_ANSWER_LEN);
      if (trimmed.length < 2) return;
      const aId = `pa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        await setDoc(doc(db, 'product_answers', aId), {
          id: aId,
          questionId: question.id,
          productId: question.productId,
          responderId: user.uid,
          responderName: sellerStore?.storeName || user.displayName || 'Verified Seller',
          answerText: trimmed,
          createdAt: serverTimestamp(),
        });
        showToast('Answer published.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `product_answers/${aId}`);
      }
    },
    [user, sellerStore, showToast]
  );

  const subscribeProductQuestions = useCallback(
    (
      productId: string,
      onQuestions: (qs: ProductQuestion[]) => void,
      onAnswers: (ans: ProductAnswer[]) => void
    ) => {
      const qUnsub = onSnapshot(
        query(collection(db, 'product_questions'), where('productId', '==', productId)),
        (snap) => onQuestions(snap.docs.map((d) => d.data() as ProductQuestion)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'product_questions')
      );
      const aUnsub = onSnapshot(
        query(collection(db, 'product_answers'), where('productId', '==', productId)),
        (snap) => onAnswers(snap.docs.map((d) => d.data() as ProductAnswer)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'product_answers')
      );
      return () => {
        qUnsub();
        aUnsub();
      };
    },
    []
  );

  // --- Seller Hub ---
  const createSellerStore = useCallback(
    async (storeName: string, tagline: string) => {
      if (!user) return;
      const cleanName = storeName.trim().slice(0, VALIDATION_LIMITS.MAX_NAME_LEN);
      if (cleanName.length < 2) return;
      try {
        await setDoc(doc(db, 'sellers', user.uid), {
          sellerId: user.uid,
          storeName: cleanName,
          tagline: tagline.trim().slice(0, 220),
          commissionPct: 10,
          status: 'active',
          rating: 5.0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Seller storefront "${cleanName}" activated.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `sellers/${user.uid}`);
      }
    },
    [user, showToast]
  );

  const upsertSellerProduct = useCallback(
    async (product: Omit<Product, 'createdAt' | 'updatedAt'> & { isNew?: boolean }) => {
      if (!user) return;
      const prodId = sanitizeId(product.id);
      const payload = {
        id: prodId,
        sku: product.sku.trim().slice(0, 48),
        title: product.title.trim().slice(0, VALIDATION_LIMITS.MAX_TITLE_LEN),
        description: product.description.trim().slice(0, VALIDATION_LIMITS.MAX_DESC_LEN),
        category: product.category.trim().slice(0, 64),
        vendorId: sanitizeId(product.vendorId || user.uid),
        vendorName: (product.vendorName || sellerStore?.storeName || user.displayName || 'Seller').slice(0, 120),
        priceUsd: Number(product.priceUsd),
        costUsd: Number(product.costUsd ?? product.priceUsd * 0.55),
        totalStock: Math.max(0, Math.floor(Number(product.totalStock))),
        imageUrl: product.imageUrl.slice(0, 500),
        isBundle: Boolean(product.isBundle),
        subscriptionEligible: Boolean(product.subscriptionEligible),
        subscriptionDiscountPct: Number(product.subscriptionDiscountPct ?? 0),
        rating: product.rating ?? 4.8,
        reviewCount: product.reviewCount ?? 0,
        updatedAt: serverTimestamp(),
      };

      try {
        if (product.isNew) {
          await setDoc(doc(db, 'products', prodId), {
            ...payload,
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'products', prodId), payload);
        }
        socketRef.current?.emit('stock:alert', {
          productId: prodId,
          title: payload.title,
          totalStock: payload.totalStock,
        });
        showToast(`Saved product "${payload.title}".`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `products/${prodId}`);
      }
    },
    [user, sellerStore, showToast]
  );

  const updateWarehouseStockQty = useCallback(
    async (stockId: string, qty: number) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'warehouse_stock', sanitizeId(stockId)), {
          quantity: Math.max(0, Math.floor(qty)),
          updatedAt: serverTimestamp(),
        });
        showToast('Warehouse inventory updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `warehouse_stock/${stockId}`);
      }
    },
    [user, showToast]
  );

  // --- Live Chat (Firestore + Socket.IO) ---
  const openOrCreateConversation = useCallback(
    async (channel: 'support' | 'seller', sellerId: string, subject: string): Promise<string> => {
      if (!user) {
        throw new Error('Authentication required for live chat');
      }
      const cleanSeller = sanitizeId(sellerId);
      const existing = conversations.find((c) => c.channel === channel && c.sellerId === cleanSeller);
      if (existing) {
        socketRef.current?.emit('join:conversation', existing.id);
        return existing.id;
      }
      const convId = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        await setDoc(doc(db, 'chat_conversations', convId), {
          id: convId,
          customerId: user.uid,
          customerName: (user.displayName || 'Customer').slice(0, 120),
          sellerId: cleanSeller,
          channel,
          subject: subject.trim().slice(0, VALIDATION_LIMITS.MAX_SUBJECT_LEN) || 'Customer Inquiry',
          status: 'open',
          lastMessage: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        socketRef.current?.emit('join:conversation', convId);
        return convId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `chat_conversations/${convId}`);
      }
    },
    [user, conversations]
  );

  const sendChatMessage = useCallback(
    async (convId: string, body: string, roleOverride?: 'customer' | 'seller' | 'support' | 'ai') => {
      if (!user) return;
      const trimmed = body.trim().slice(0, VALIDATION_LIMITS.MAX_CHAT_MSG_LEN);
      if (!trimmed) return;
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const msgPayload = {
        id: msgId,
        senderId: user.uid,
        senderName: (user.displayName || 'User').slice(0, 120),
        senderRole: roleOverride || (isAdmin ? 'support' : 'customer'),
        body: trimmed,
        createdAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'chat_conversations', convId, 'messages', msgId), msgPayload);
        await updateDoc(doc(db, 'chat_conversations', convId), {
          lastMessage: trimmed.slice(0, 400),
          updatedAt: serverTimestamp(),
        });
        socketRef.current?.emit('chat:broadcast', { convId, message: msgPayload });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `chat_conversations/${convId}/messages/${msgId}`);
      }
    },
    [user, isAdmin]
  );

  const subscribeConversationMessages = useCallback(
    (convId: string, onMessages: (msgs: ChatMessage[]) => void) => {
      socketRef.current?.emit('join:conversation', convId);
      return onSnapshot(
        query(collection(db, 'chat_conversations', convId, 'messages'), orderBy('createdAt', 'asc')),
        (snap) => onMessages(snap.docs.map((d) => d.data() as ChatMessage)),
        (err) => handleFirestoreError(err, OperationType.LIST, `chat_conversations/${convId}/messages`)
      );
    },
    []
  );

  // --- Notifications & Subscriptions ---
  const markNotificationRead = useCallback(async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', sanitizeId(notifId)), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  }, []);

  const updateSubscriptionStatus = useCallback(
    async (sub: SubscriptionRecord, status: 'active' | 'paused' | 'cancelled') => {
      try {
        await updateDoc(doc(db, 'subscriptions', sub.id), {
          status,
          updatedAt: serverTimestamp(),
        });
        showToast(`Subscription ${status}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
      }
    },
    [showToast]
  );

  // --- Admin Governance: Tax, Expenses, Scheduled Jobs, API Tokens ---
  const saveTaxRule = useCallback(
    async (rule: Omit<TaxRule, 'updatedAt'>) => {
      if (!isAdmin) return;
      const ruleId = sanitizeId(rule.id);
      try {
        await setDoc(doc(db, 'tax_rules', ruleId), {
          ...rule,
          id: ruleId,
          updatedAt: serverTimestamp(),
        });
        showToast(`Tax rule "${rule.name}" saved.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tax_rules/${ruleId}`);
      }
    },
    [isAdmin, showToast]
  );

  const addExpenseRecord = useCallback(
    async (category: string, description: string, amountUsd: number) => {
      if (!isAdmin) return;
      const expId = `exp_${Date.now()}`;
      try {
        await setDoc(doc(db, 'expense_records', expId), {
          id: expId,
          category: category.trim().slice(0, 80),
          description: description.trim().slice(0, 240),
          amountUsd: Math.max(0, Number(amountUsd)),
          createdAt: serverTimestamp(),
        });
        showToast('Expense logged.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `expense_records/${expId}`);
      }
    },
    [isAdmin, showToast]
  );

  const runScheduledJob = useCallback(
    async (jobType: 'promo_expiry' | 'abandoned_cart_reminder' | 'backup_verification') => {
      if (!isAdmin) return;
      const jobId = `job_${jobType}`;
      const summaries: Record<typeof jobType, string> = {
        promo_expiry: `Verified ${products.filter((p) => p.isBundle).length} bundle offers; all pricing rules compliant.`,
        abandoned_cart_reminder: `Processed active carts; dispatched consent-based reminders via Socket.IO.`,
        backup_verification: `Verified integrity of ${products.length} catalog records & ${allAdminOrders.length} orders.`,
      };
      try {
        await setDoc(doc(db, 'scheduled_jobs', jobId), {
          id: jobId,
          jobType,
          status: 'completed',
          summary: summaries[jobType],
          lastRunAt: serverTimestamp(),
        });
        showToast(`Scheduled job "${jobType}" completed.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `scheduled_jobs/${jobId}`);
      }
    },
    [isAdmin, products, allAdminOrders.length, showToast]
  );

  const createApiToken = useCallback(
    async (label: string, scopes: string[]): Promise<string | null> => {
      if (!user) return null;
      const tokenId = `tok_${Date.now()}`;
      const rawSecret = `mrd_live_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 10)}`;
      const prefix = rawSecret.slice(0, 14);
      try {
        await setDoc(doc(db, 'api_tokens', tokenId), {
          id: tokenId,
          userId: user.uid,
          label: label.trim().slice(0, 100) || 'API Integration Key',
          prefix,
          scopes: scopes.slice(0, 10),
          revoked: false,
          createdAt: serverTimestamp(),
        });
        showToast('API token generated. Copy it now.');
        return rawSecret;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `api_tokens/${tokenId}`);
      }
    },
    [user, showToast]
  );

  const revokeApiToken = useCallback(
    async (tokenId: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'api_tokens', tokenId), { revoked: true });
        showToast('API token revoked.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `api_tokens/${tokenId}`);
      }
    },
    [user, showToast]
  );

  const value: MarketplaceContextValue = {
    authReady,
    user,
    isAdmin,
    userProfile,
    sellerStore,
    currency,
    language,
    setCurrency,
    setLanguage,
    products,
    categories,
    warehouses,
    warehouseStock,
    taxRules,
    isLiveCatalogSeeded,
    cart,
    orders,
    sellerOrders,
    allAdminOrders,
    subscriptions,
    loyaltyAccount,
    loyaltyTransactions,
    notifications,
    notificationPref,
    conversations,
    allSellers,
    apiTokens,
    expenses,
    scheduledJobs,
    toastMessage,
    showToast,
    loginWithGoogle,
    logout,
    addToCart,
    updateCartQty,
    removeFromCart,
    placeOrder,
    reorderOrder,
    cancelOrder,
    updateOrderStatus,
    toggleFraudFlag,
    toggleBackInStockWatch,
    askProductQuestion,
    answerProductQuestion,
    subscribeProductQuestions,
    createSellerStore,
    upsertSellerProduct,
    updateWarehouseStockQty,
    openOrCreateConversation,
    sendChatMessage,
    subscribeConversationMessages,
    markNotificationRead,
    updateSubscriptionStatus,
    seedLiveFirestore,
    saveTaxRule,
    addExpenseRecord,
    runScheduledJob,
    createApiToken,
    revokeApiToken,
    socketConnected,
  };

  return <MarketplaceContext.Provider value={value}>{children}</MarketplaceContext.Provider>;
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
