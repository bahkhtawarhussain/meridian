export type CurrencyCode = 'USD' | 'PKR' | 'EUR' | 'GBP';
export type LanguageCode = 'en' | 'ur';
export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'escalated';
export type PaymentMethod = 'card' | 'cod' | 'wallet';
export type PaymentStatus = 'paid' | 'cod_pending' | 'partially_refunded' | 'refunded';
export type PortalView = 'showroom' | 'storefront' | 'orders' | 'seller' | 'admin';

export const VALIDATION_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  MAX_ID_LEN: 128,
  MAX_TITLE_LEN: 160,
  MAX_DESC_LEN: 2000,
  MAX_NAME_LEN: 120,
  MAX_PHONE_LEN: 32,
  MAX_ADDRESS_LEN: 300,
  MAX_POSTAL_LEN: 24,
  MAX_QUESTION_LEN: 600,
  MAX_ANSWER_LEN: 800,
  MAX_CHAT_MSG_LEN: 1500,
  MAX_SUBJECT_LEN: 160,
  MAX_NOTES_LEN: 500,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  preferredCurrency: CurrencyCode;
  preferredLanguage: LanguageCode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SellerStore {
  sellerId: string;
  storeName: string;
  tagline?: string;
  commissionPct: number;
  status: 'active' | 'paused';
  rating?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  nameUr?: string;
  slug: string;
}

export interface Product {
  id: string;
  sku: string;
  title: string;
  titleUr?: string;
  description: string;
  category: string;
  vendorId: string;
  vendorName: string;
  priceUsd: number;
  costUsd?: number;
  totalStock: number;
  imageUrl: string;
  isBundle: boolean;
  subscriptionEligible: boolean;
  subscriptionDiscountPct?: number;
  rating?: number;
  reviewCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WarehouseLocation {
  id: string;
  name: string;
  city: string;
  code: string;
}

export interface WarehouseStock {
  id: string;
  productId: string;
  warehouseId: string;
  warehouseName: string;
  vendorId: string;
  quantity: number;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  title: string;
  vendorId: string;
  vendorName: string;
  priceUsd: number;
  imageUrl?: string;
  quantity: number;
  isSubscription: boolean;
  updatedAt?: unknown;
}

export interface OrderLineItem {
  productId: string;
  title: string;
  vendorId: string;
  vendorName: string;
  unitPriceUsd: number;
  quantity: number;
  isSubscription: boolean;
  fulfillmentStatus: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  warehouseCode?: string;
  trackingCode?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  postalCode: string;
  currency: CurrencyCode;
  subtotalUsd: number;
  taxUsd: number;
  discountUsd?: number;
  totalUsd: number;
  commissionUsd?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  fraudFlagged: boolean;
  fraudReason?: string;
  internalNotes?: string;
  sellerIds: string[];
  items: OrderLineItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  productId: string;
  productTitle: string;
  cadence: 'monthly' | 'quarterly';
  priceUsd: number;
  status: 'active' | 'paused' | 'cancelled';
  nextBillingDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  questionText: string;
  createdAt?: unknown;
}

export interface ProductAnswer {
  id: string;
  questionId: string;
  productId: string;
  responderId: string;
  responderName: string;
  answerText: string;
  createdAt?: unknown;
}

export interface LoyaltyAccount {
  userId: string;
  pointsBalance: number;
  lifetimeEarned: number;
  tier: 'Member' | 'Silver' | 'Gold';
  updatedAt?: unknown;
}

export interface LoyaltyTransaction {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  orderId?: string;
  createdAt?: unknown;
}

export interface ChatConversation {
  id: string;
  customerId: string;
  customerName: string;
  sellerId: string;
  channel: 'support' | 'seller';
  subject: string;
  status: 'open' | 'resolved';
  lastMessage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'seller' | 'support' | 'ai';
  body: string;
  createdAt?: unknown;
}

export interface NotificationPreference {
  userId: string;
  orderUpdates: boolean;
  backInStockAlerts: boolean;
  promotionalCampaigns: boolean;
  watchedProductIds: string[];
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  senderId: string;
  type: 'order' | 'stock' | 'chat' | 'promo';
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface TaxRule {
  id: string;
  name: string;
  region: string;
  ratePct: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface ApiTokenRecord {
  id: string;
  userId: string;
  label: string;
  prefix: string;
  scopes: string[];
  revoked: boolean;
  createdAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  category: string;
  description: string;
  amountUsd: number;
  createdAt?: unknown;
}

export interface ScheduledJobRecord {
  id: string;
  jobType: 'promo_expiry' | 'abandoned_cart_reminder' | 'backup_verification';
  status: 'scheduled' | 'running' | 'completed';
  summary: string;
  lastRunAt?: unknown;
}
