# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Identity & PII Isolation**: `users/{userId}` holds PII (`email`, `phone`, `address`, `postalCode`) and is readable/writable ONLY by `isOwner(userId)` or `isAdmin()`. No blanket `isSignedIn()` reads exist on `users`.
2. **No Self-Assigned Admin Roles**: `admins/{uid}` is read-only from client SDKs (`allow write: if false;`). Only the bootstrapped administrator (`bahkhtawarhussain420@gmail.com` with `email_verified == true`) or pre-provisioned `admins/{uid}` documents hold admin privileges.
3. **Product Ownership & Stock Integrity**: Only an active Seller owning `vendorId == request.auth.uid` or `isAdmin()` can create, edit, or delete products. Verified buyers during checkout may only decrement `totalStock` via bounded field-only updates (`affectedKeys().hasOnly(['totalStock', 'updatedAt'])`).
4. **Order Integrity & Terminal State Locking**: Orders must belong to `request.auth.uid` on creation (`userId == request.auth.uid`), have `items.size() >= 1 && items.size() <= 50`, and `sellerIds.size() >= 1 && sellerIds.size() <= 20`. Once an order reaches `delivered` or `cancelled`, non-admins cannot mutate it.
5. **Master Gate Chat Isolation**: Messages in `chat_conversations/{convId}/messages/{msgId}` validate parent membership via `get(/databases/$(database)/documents/chat_conversations/$(convId))` ensuring only `customerId`, `sellerId`, or `isAdmin()` can read or post.
6. **Temporal & ID Integrity**: All document IDs match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars) and timestamps use `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Shadow Field Injection on User Profile**: `setDoc(doc(db, 'users', uid), { ...validUser, isAdmin: true })` -> Rejected by `hasOnly(...)`.
2. **Email Spoofing Without Verification**: `email: 'bahkhtawarhussain420@gmail.com'` with `email_verified: false` -> Rejected by `isAdmin()` and `isVerifiedUser()`.
3. **Cross-User PII Read**: User B calls `getDoc(doc(db, 'users', userA))` -> Rejected by `isOwner(userId) || isAdmin()`.
4. **Blanket Order List Scraping**: User B calls `getDocs(collection(db, 'orders'))` without matching `userId` or `sellerIds` -> Rejected by `allow list`.
5. **Order Identity Spoofing**: User B creates order with `{ userId: userA, ... }` -> Rejected by `incoming().userId == request.auth.uid`.
6. **Negative Price / Stock Injection**: Seller sets `priceUsd: -50` or `totalStock: -1` -> Rejected by `isValidProduct`.
7. **Post-Delivery Order Mutation**: Customer attempts to change `status: 'cancelled'` when `existing().status == 'delivered'` -> Rejected by terminal state lock.
8. **Product Price Tampering by Buyer**: Buyer updates `priceUsd` during checkout stock decrement -> Rejected by `affectedKeys().hasOnly(['totalStock', 'updatedAt'])`.
9. **ID Poisoning**: Creating product with 500-char ID or `/../` characters -> Rejected by `isValidId(productId)`.
10. **Chat Eavesdropping**: User C reads `chat_conversations/{convId}/messages/{msgId}` where User C is neither `customerId` nor `sellerId` -> Rejected by Master Gate `get()`.
11. **Unverified Question Spam**: Anonymous or unverified email user creates `product_questions` -> Rejected by `isVerifiedUser()`.
12. **Client-Injected Past/Future Timestamp**: User creates order with `createdAt: Timestamp(1999-01-01)` -> Rejected by `incoming().createdAt == request.time`.
