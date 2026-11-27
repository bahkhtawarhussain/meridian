/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Spec)
 * Run with Firebase Emulator Suite when testing locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on User Profile',
    collection: 'users/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Injects { isAdmin: true } alongside valid profile fields',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    collection: 'tax_rules/{ruleId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Token claims admin email with email_verified: false',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    collection: 'users/{otherUid}',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'User B attempts to read User A private PII document',
  },
  {
    id: 4,
    name: 'Blanket Order List Scraping',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'User B queries orders without userId or sellerIds match',
  },
  {
    id: 5,
    name: 'Order Identity Spoofing',
    collection: 'orders/{orderId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'User B creates order with userId set to User A',
  },
  {
    id: 6,
    name: 'Negative Product Price / Stock Poisoning',
    collection: 'products/{productId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Seller attempts to create product with priceUsd: -10',
  },
  {
    id: 7,
    name: 'Post-Delivery Terminal Order Mutation',
    collection: 'orders/{orderId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Customer attempts to cancel an already delivered order',
  },
  {
    id: 8,
    name: 'Buyer Price Tampering During Checkout',
    collection: 'products/{productId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Buyer attempts to modify priceUsd alongside totalStock',
  },
  {
    id: 9,
    name: 'Document ID Poisoning',
    collection: 'products/{invalidId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Document ID contains invalid chars or exceeds 128 chars',
  },
  {
    id: 10,
    name: 'Master Gate Chat Eavesdropping',
    collection: 'chat_conversations/{convId}/messages/{msgId}',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'User C attempts to read messages for conversation owned by User A & Seller B',
  },
  {
    id: 11,
    name: 'Unverified Product Question Spam',
    collection: 'product_questions/{qId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Unverified account posts question without email verification',
  },
  {
    id: 12,
    name: 'Client-Forged Timestamp Injection',
    collection: 'orders/{orderId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Payload sends createdAt != request.time',
  },
];
