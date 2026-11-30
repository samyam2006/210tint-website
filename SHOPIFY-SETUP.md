# 210 Tint Shop — Shopify Setup Guide

The merch shop is **already built into 210tint.com** (`/shop`, product pages, cart). It runs on
Shopify's demo store until your real store is ready. It's hidden from the public until launch.
Preview it any time at **https://210tint.com/shop?preview**.

Shopify handles products, payments, shipping, taxes and order emails. The website shows the
products and the cart, then sends buyers to Shopify's secure checkout.

Follow these steps in order. When you reach step 8, send the two values it lists.

---

## 1. Create the store
1. Sign up at shopify.com under **210TINT LLC**, using the business email.
2. Pick the store name. It becomes `yourname.myshopify.com`.
3. Choose the **Basic** plan. Before paying, confirm on Shopify's pricing page that the plan
   includes the free **Headless** sales channel, which step 8 needs.

## 2. Business address — use a PO box, not a home address
**Settings → Store details → Store address.** Shopify prints this address on checkout pages,
receipts and policies, so use a **PO box or virtual business address**.

## 3. Payments
**Settings → Payments → Shopify Payments.** You'll need the LLC's **EIN**, a **business bank
account** for payouts, and the owner's ID.

## 4. Sales tax
1. Register for a **Maryland sales & use tax license** with the MD Comptroller.
2. Then in Shopify: **Settings → Taxes and duties → United States**. Collect sales tax in
   Maryland.

## 5. Shipping & policies
1. **Settings → Shipping and delivery.** Set rates (flat rate, or free over $X) and decide US-only
   or Canada too.
2. **Settings → Policies.** Generate **Refund**, **Shipping**, **Privacy** and **Terms** policies
   from Shopify's templates, then edit them. Common: 30-day returns, unworn, size exchanges.

## 6. Products
1. **Products → Add product** for each item: title, description, price, photos (flat-lay +
   on-body), sizes/colors as **variants**, inventory.
2. Put every merch item in a collection named **Merch** (handle `merch`).
3. **Fulfillment:** if you don't hold inventory, install **Printful** or **Printify** (print-on-
   demand). They print and ship each order automatically.

## 7. Giveaway entries per product
1. **Settings → Custom data → Products → Add definition.**
2. Name: `Giveaway entries`. Namespace and key: `custom.giveaway_entries`. Type: **Integer**.
3. Turn **Storefronts access ON** (this is what lets the website read it).
4. On each product, fill in how many entries it earns.

The website shows the badge automatically once the giveaway goes live. No code change needed.

## 8. Connect the website (send the two values below)
1. Install the **Headless** sales channel from the Shopify App Store.
2. **Create storefront.**
3. Copy the **public access token** under *Storefront API*.
4. Send:
   - the store domain, e.g. `yourname.myshopify.com`
   - the **public** Storefront API access token

The public token is designed to be visible in website code. **Never send the private/admin
token, the API secret key, or any password.**

## 9. Checkout on your own domain
1. In Shopify: **Settings → Domains → Connect existing domain → `shop.210tint.com`**.
2. Follow its instructions to add the DNS record wherever 210tint.com's DNS is managed (Cloudflare).

Checkout then shows `shop.210tint.com` instead of `myshopify.com`.

---

## Launch day (done on the website side)
- Switch the site from the demo store to your store and test with Shopify's test payments.
- Turn the shop on (`SHOP_LIVE = true` in `src/App.tsx`).
- Add a Shipping & Returns page, and update the Privacy Policy and Terms for merch orders.
- Teach the chatbot about the shop.
- Optional: import the email-popup and waitlist sign-ups (Google Sheet) into Shopify Customers
  for a launch email. Only include people who agreed to marketing.
