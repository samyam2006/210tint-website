# 210 Tint Shop: Shopify Setup Guide

The merch shop is **already built into 210tint.com**: the `/shop` page, product pages and the cart.
Shopify runs everything behind it: products, payments, shipping, sales tax and order emails. Buyers
check out on Shopify's secure checkout at `shop.210tint.com`.

The shop is hidden from the public until launch. Preview it any time at
**https://210tint.com/shop?preview**. Until your store is connected, it shows Shopify's demo products.

Follow the steps in order. **Step 10 is the only thing you send me:** two values. Everything else stays
in Shopify.

### What the Official Rules mean for the store
- **Merch entries:** 20 entries per $1, not counting tax or shipping. The website works out entries
  from the price, so nothing extra is needed in Shopify.
- **Refunds:** a refunded, canceled or charged-back order loses its entries. That goes in the refund
  policy (step 7).
- **Where purchases count:** only purchases on **210tint.com** earn entries, so no other sales channels
  for now (step 9).
- **Who's eligible:** U.S. + D.C., 18+, **not** Alaska, Florida, Hawaii, New York or U.S. territories.
  People there can still buy merch; they just don't earn entries. The site says this.
- **Order data:** The Social Media Law Firm (the administrator) needs it (step 12).

---

## 1. Create the store
1. Sign up at **shopify.com** with **210tints@gmail.com**, and set the business up as **210TINT LLC**.
2. Turn on **2-step verification**: your profile picture (top right) → **Manage account** →
   **Security**.
3. Pick the **Basic** plan. On Shopify's pricing page, check that Basic includes the free
   **Headless** sales channel. Step 10 needs it.
4. Give Omar his own login instead of sharing yours: **Settings → Users → Add staff**.

## 2. Store details
**Settings → General** (Store details)
- **Store name:** 210 Tint
- **Legal business name:** 210TINT LLC
- **Business address:** 116 Roesler Road Suite 116, Glen Burnie, MD 21060. It shows on receipts and
  policies. That's fine: it's a business suite, and it's the address in the Official Rules.
- **Currency:** USD
- **Time zone:** Eastern Time. Entry deadlines are in EST.

## 3. Payments
**Settings → Payments → Shopify Payments → Activate**
- You'll need the LLC's **EIN** and a **business bank account** for payouts.
- Shopify may also ask for the owner's personal details to verify identity. That stays private and is
  never shown to customers.

## 4. Sales tax
1. Register for a **Maryland sales and use tax license** with the Maryland Comptroller (free, online).
2. In Shopify: **Settings → Taxes and duties → United States → Maryland → Collect sales tax**, then enter
   the license number. Clothing is taxable in Maryland.

## 5. Where you ship
1. **Settings → Markets:** keep **United States** only.
2. **Settings → Shipping and delivery → Shipping → General shipping rates:**
   - Ship to all 50 states + D.C.
   - Set a rate, for example a flat rate, or free shipping over a set amount (your call).
   - Still ship to AK, FL, HI and NY. Those orders just don't earn entries.
3. Optional: **Local pickup** at the Glen Burnie shop. It shows the shop address to buyers at checkout.

## 6. Checkout settings
**Settings → Checkout**. These give the administrator a way to reach the winner.
- **Full name:** Require first and last name
- **Shipping address phone number:** Required
- **Marketing options → Email:** show a sign-up option at checkout. This builds your list.

## 7. Policies
**Settings → Policies**
- **Refund policy:** start from Shopify's template, then add this exact line:
  > Giveaway entries from an order are void if the order is refunded, canceled, or charged back.
- **Shipping policy:** start from the template and fill in your rates and processing time.
- **Contact information:** fill it in. Checkout needs it.
- **Privacy policy:** the Official Rules point to **210tint.com/privacy**. Put that link in Shopify's
  privacy policy. I'll update that page to cover shop orders before launch.

## 8. Products
1. **Make the collection:** **Products → Collections → Create collection**
   - Title: **Merch**, type **Manual**.
   - Under *Search engine listing → Edit*, make sure the URL handle is **`merch`**.
2. **Add each product:** **Products → Add product**
   - **Title and description.** Put the size chart in the description.
   - **Price: use whole dollars** ($35, not $34.99) so entries come out exact. Example: $35 = 700
     entries.
   - **Variants:** Size (and Color if needed), with a SKU for each.
   - **Photos:** square, at least a flat-lay and an on-body shot.
   - **Collections:** Merch
   - **Status:** Active
3. **Inventory**
   - **Print-on-demand:** install **Printful** or **Printify** from the Shopify App Store and connect
     the products. They print and ship each order.
   - **Stock in hand:** turn on **Track quantity**, and leave *Continue selling when out of stock*
     **off**.
4. **The #1 gotcha:** on each product, and on the Merch collection, open the **Publishing / Sales
   channels** box and turn on **Headless**. A product that isn't on Headless won't show up on
   210tint.com.

## 9. No other places to buy for now
- Only purchases on 210tint.com earn entries. So **don't** set up an Instagram, Facebook or TikTok shop,
  and don't publish products to the Shop app.
- Leave the Shopify **Online Store** theme alone. At launch I'll give you a small snippet that sends
  anyone who lands on it to 210tint.com/shop.
- Keep the store password **on** until launch day (**Online Store → Preferences → Password
  protection**). You'll type it in when you test checkout.

## 10. Connect the website: send me these two things
1. Install **Headless** from the Shopify App Store → **Create storefront**.
2. Leave the default Storefront API permissions as they are.
3. Copy the **public access token** under *Storefront API*.
4. **Send me:**
   - the store domain, like `your-store.myshopify.com`
   - the **public** Storefront API access token

The public token is made to be visible in website code, so it's safe to send. **Never send the private
access token, the API secret key, your password, or a staff login.** I don't need any of them.

## 11. Checkout on your own domain
1. **Settings → Domains → Connect existing domain** → enter **`shop.210tint.com`**.
2. In **Cloudflare** (where 210tint.com's DNS lives): add the **CNAME** record exactly as Shopify shows
   it (name `shop`, usually pointing to `shops.myshopify.com`). Set it to **DNS only** (grey cloud,
   not orange).
3. Back in Shopify, click **Verify**.

Checkout then shows `shop.210tint.com` instead of `myshopify.com`.

## 12. Order data for the administrator
Ask **The Social Media Law Firm** how they want Shopify orders. The usual options:
- **CSV export:** **Orders → Export → All orders → CSV for Excel**, sent on a schedule (for example,
  weekly). It includes name, email, phone, address, subtotal, discounts, shipping, tax and refund
  status.
- **Their own login:** **Settings → Users → Add staff** with **Orders** access only.

## 13. Test order
1. **Settings → Payments → Shopify Payments → Manage → Test mode** on.
2. Go to **210tint.com/shop?preview** (after I've connected your store), add a shirt to the cart and
   check out.
   - Card: **4242 4242 4242 4242**, any future date, any 3-digit code.
3. Check the order shows in Shopify and the confirmation email arrives.
4. **Refund** the test order, then export it (step 12) to see how a refund shows up.
5. Leave test mode on until launch day.

---

## Questions for the lawyer and the administrator
1. **New start date.** The rules still say entries start **November 28, 2026**. What's the real date?
   Purchases before it can't count.
2. **PO box** for mail-in entries. The rules still say "[insert PO box address]".
3. **Merch discounts.** For services, the rules say entries are counted *after* discounts. The merch
   section doesn't say. Do discount codes lower merch entries?
4. **Cents.** How are cents handled (for example, $34.99)? Whole-dollar prices avoid the question.
5. **Order data.** CSV on a schedule, or a staff login?
6. **"Online entry form."** Section 8 mentions "completing the online entry form" on 210tint.com, but
   there isn't one. Should that wording come out?
7. **Small typos** in the rules (the website shows the rules word for word, so fixes have to come
   from them):
   - "will **identity** the applicable Promotional Multiplier" → "identify"
   - "suspected **in** participating" → "of"
   - "YouTube X," → "YouTube, X,"

## Launch day
**You:**
- Turn **off** the store password and Shopify Payments test mode.

**Me:**
- Fill in the real start date and the PO box in `src/giveaway.ts`, then turn on the shop
  (`SHOP_LIVE`) and the giveaway (`GIVEAWAY_LIVE`).
- Add a Shipping & Returns page, update the Privacy and Terms pages for merch orders, and add `/shop`
  to the sitemap.
- Give you the redirect snippet for the Shopify theme, plus an optional line for the order
  confirmation email ("Merch purchases earn 20 entries per $1…").
- Optional: import the email-popup and waitlist sign-ups into Shopify Customers for a launch email.
  Only people who agreed to marketing.

**Running a multiplier promo later** (2X–250X): tell me the multiplier, start and end, and what it
applies to. The rules require it to be announced on the website, and a banner shows on the homepage,
giveaway page and shop while it runs.
