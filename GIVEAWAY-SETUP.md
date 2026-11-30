# 210 Tint Giveaway #1: How the Website Handles It

The lawyer's **Official Rules** are the source of truth. The website just shows them.

## Who tracks entries
The website **does not count entries**. Entries come from:
- **Merch:** Shopify orders on 210tint.com, 20 entries per $1, not counting tax or shipping.
- **Services:** the service invoice. Per vehicle, per visit: $300–$599.99 = 7,500, $600–$899.99 =
  15,000, $900+ = 30,000.
- **Mail-in:** postcards, 500 entries each.

**The Social Media Law Firm** (the administrator) runs the random drawing. Shopify order data goes to
them; see `SHOPIFY-SETUP.md`, step 12.

The website only writes **waitlist and email-popup sign-ups** to the Google Sheet (see
`LEAD-CAPTURE-SETUP.md`).

## Where everything lives
**`src/giveaway.ts`** holds every date, address and entry number from the rules:
- the start and end dates, the mail-in deadline, the draw date and the winner-list dates
- the sponsor, the administrator and the **PO box** (`mailAddress`)
- the entry numbers: 20 per $1, the service tiers, 500 by mail
- **`PROMOS`:** multiplier promotions (2X–250X)
- `officialRules()`: the rules text, word for word

Change a date there and the homepage, giveaway page, shop badges, rules page and chatbot all update.

If the lawyer sends a **new version of the rules**, the rules text in `officialRules()` has to be
regenerated from the new document. Ask Claude to do it.

## Switches (top of `src/App.tsx`)
| Switch | What it does |
|---|---|
| `GIVEAWAY_TEASER = true` | Public "Coming Soon" page with a waitlist (live now) |
| `GIVEAWAY_LIVE = false` | Full giveaway page, `/rules`, homepage entry badges and countdown, giveaway answers in the chatbot |
| `SHOP_LIVE = false` | The merch shop |

## Preview before launch
Add **`?preview`** to any link, for example:
- 210tint.com/?preview
- 210tint.com/giveaway?preview
- 210tint.com/rules?preview
- 210tint.com/shop?preview

That browser tab then shows the shop and the full giveaway exactly as they'll look at launch. Nobody
else sees it, and search engines are told not to index it. Send the `/rules?preview` link to the lawyer
to check the rules page.

## Launch checklist
1. The lawyer confirms the **start date** and the **PO box**.
2. Put both in `src/giveaway.ts` (`start`, `mailAddress`).
3. Set `GIVEAWAY_LIVE = true` (and `SHOP_LIVE = true` if the shop launches the same day).
4. Check `/rules`: the yellow "Pre-launch preview" note disappears once the PO box is filled in.

## Running a multiplier promo
The rules say every promo must be announced on the website with the multiplier and its start and end.
Add one to `PROMOS` in `src/giveaway.ts`:

```ts
{ mult: 5, start: '2026-12-20T00:00:00-05:00', end: '2026-12-26T23:59:59-05:00',
  appliesTo: 'merch purchases, service purchases and mail-in entries' }
```

A banner then shows on the homepage, the giveaway page and the shop while the promo runs, and the
chatbot mentions it.
