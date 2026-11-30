/* ═══ SHOPIFY STOREFRONT API — products + cart for the built-in 210 Tint shop ═══
   Shopify runs products, payments, shipping, taxes and orders; this file only reads products
   and manages the cart, then hands the buyer to Shopify's hosted checkout (cart.checkoutUrl).
   The Storefront token is a PUBLIC, read-only key designed to ship in website code. */
import { useSyncExternalStore } from 'react';

export const SHOP = {
  // Until Omar's store exists we use mock.shop, Shopify's free demo Storefront API.
  // Swap to '<store>.myshopify.com' and paste the Headless channel's public token to go live.
  domain: 'mock.shop',
  token: '',
  apiVersion: '2026-01',
  collection: '',        // e.g. 'merch' — '' lists every product in the store
};

const ENDPOINT = SHOP.domain === 'mock.shop'
  ? 'https://mock.shop/api'
  : `https://${SHOP.domain}/api/${SHOP.apiVersion}/graphql.json`;

export type Money = { amount: string; currencyCode: string };
export type ShopImage = { url: string; altText: string | null; width?: number | null; height?: number | null };
export type ProductCard = {
  id: string; handle: string; title: string; availableForSale: boolean; description: string;
  featuredImage: ShopImage | null;
  priceRange: { minVariantPrice: Money };
  compareAtPriceRange: { minVariantPrice: Money } | null;
  entries: { value: string } | null;   // custom.giveaway_entries metafield (storefront access ON)
};
export type Variant = {
  id: string; title: string; availableForSale: boolean;
  price: Money; compareAtPrice: Money | null;
  selectedOptions: { name: string; value: string }[];
  image: ShopImage | null;
};
export type Product = ProductCard & {
  descriptionHtml: string;
  images: { nodes: ShopImage[] };
  options: { name: string; optionValues: { name: string }[] }[];
  variants: { nodes: Variant[] };
};
export type CartLine = {
  id: string; quantity: number;
  cost: { totalAmount: Money };
  merchandise: {
    id: string; title: string; image: ShopImage | null;
    selectedOptions: { name: string; value: string }[];
    product: { handle: string; title: string; featuredImage: ShopImage | null };
  };
};
export type Cart = {
  id: string; checkoutUrl: string; totalQuantity: number;
  cost: { subtotalAmount: Money };
  lines: { nodes: CartLine[] };
};

async function storefront<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (SHOP.token) headers['X-Shopify-Storefront-Access-Token'] = SHOP.token;
  const res = await fetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });
  if (!res.ok) throw new Error(`Shopify request failed (${res.status})`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json.data as T;
}

const CARD = `id handle title availableForSale description
  featuredImage { url altText width height }
  priceRange { minVariantPrice { amount currencyCode } }
  compareAtPriceRange { minVariantPrice { amount currencyCode } }
  entries: metafield(namespace: "custom", key: "giveaway_entries") { value }`;

const CART = `id checkoutUrl totalQuantity
  cost { subtotalAmount { amount currencyCode } }
  lines(first: 50) { nodes { id quantity
    cost { totalAmount { amount currencyCode } }
    merchandise { ... on ProductVariant { id title
      image { url altText }
      selectedOptions { name value }
      product { handle title featuredImage { url altText } } } } } }`;

export async function fetchProducts(first = 24): Promise<ProductCard[]> {
  if (SHOP.collection) {
    const d = await storefront<{ collection: { products: { nodes: ProductCard[] } } | null }>(
      `query($h: String!, $n: Int!) { collection(handle: $h) { products(first: $n) { nodes { ${CARD} } } } }`,
      { h: SHOP.collection, n: first });
    if (d.collection) return d.collection.products.nodes;
  }
  const d = await storefront<{ products: { nodes: ProductCard[] } }>(
    `query($n: Int!) { products(first: $n) { nodes { ${CARD} } } }`, { n: first });
  return d.products.nodes;
}

export async function fetchProduct(handle: string): Promise<Product | null> {
  const d = await storefront<{ product: Product | null }>(
    `query($h: String!) { product(handle: $h) { ${CARD} descriptionHtml
      images(first: 10) { nodes { url altText width height } }
      options { name optionValues { name } }
      variants(first: 100) { nodes { id title availableForSale
        price { amount currencyCode } compareAtPrice { amount currencyCode }
        selectedOptions { name value } image { url altText width height } } } } }`,
    { h: handle });
  return d.product;
}

/* ── Money + image helpers ── */
export const formatMoney = (m: Money | null | undefined): string => {
  if (!m) return '';
  const n = Number(m.amount);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: m.currencyCode, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
};
/** Ask Shopify's CDN for a resized image (keeps product photos light). */
export const sized = (url: string | undefined, width: number): string =>
  !url ? '' : url + (url.includes('?') ? '&' : '?') + 'width=' + width;

/* ── Cart store: one shared cart for the nav badge, drawer and product pages ── */
type CartState = { cart: Cart | null; open: boolean; busy: boolean; error: string };
const CART_KEY = '210-cart-id';
let state: CartState = { cart: null, open: false, busy: false, error: '' };
const listeners = new Set<() => void>();
const setState = (patch: Partial<CartState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCart = () => useSyncExternalStore(subscribe, () => state);

const savedId = (): string | null => { try { return localStorage.getItem(CART_KEY); } catch { return null; } };
const saveId = (id: string | null) => { try { if (id) localStorage.setItem(CART_KEY, id); else localStorage.removeItem(CART_KEY); } catch { /* storage blocked */ } };

type CartPayload = { cart: Cart | null; userErrors: { message: string }[] };
const applyPayload = (p: CartPayload) => {
  if (p.userErrors?.length) throw new Error(p.userErrors[0].message);
  if (p.cart) { saveId(p.cart.id); setState({ cart: p.cart }); }
};

async function run(work: () => Promise<void>) {
  setState({ busy: true, error: '' });
  try { await work(); }
  catch (e) { setState({ error: e instanceof Error ? e.message : 'Something went wrong — please try again.' }); }
  finally { setState({ busy: false }); }
}

export const cartActions = {
  /** Restore the visitor's cart from a previous visit (a stale/checked-out cart is dropped). */
  async load() {
    const id = savedId();
    if (!id) return;
    try {
      const d = await storefront<{ cart: Cart | null }>(`query($id: ID!) { cart(id: $id) { ${CART} } }`, { id });
      if (d.cart) setState({ cart: d.cart }); else saveId(null);
    } catch { /* shop unreachable — the cart just starts empty */ }
  },
  add(merchandiseId: string, quantity = 1) {
    return run(async () => {
      const lines = [{ merchandiseId, quantity }];
      const create = async () => applyPayload((await storefront<{ cartCreate: CartPayload }>(
        `mutation($lines: [CartLineInput!]) { cartCreate(input: { lines: $lines }) { cart { ${CART} } userErrors { message } } }`,
        { lines })).cartCreate);
      if (!state.cart) { await create(); }
      else {
        try {
          applyPayload((await storefront<{ cartLinesAdd: CartPayload }>(
            `mutation($id: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $id, lines: $lines) { cart { ${CART} } userErrors { message } } }`,
            { id: state.cart.id, lines })).cartLinesAdd);
        } catch { saveId(null); setState({ cart: null }); await create(); }   // expired cart → start fresh
      }
      setState({ open: true });
    });
  },
  update(lineId: string, quantity: number) {
    if (!state.cart) return Promise.resolve();
    const id = state.cart.id;
    return run(async () => {
      if (quantity <= 0) {
        applyPayload((await storefront<{ cartLinesRemove: CartPayload }>(
          `mutation($id: ID!, $ids: [ID!]!) { cartLinesRemove(cartId: $id, lineIds: $ids) { cart { ${CART} } userErrors { message } } }`,
          { id, ids: [lineId] })).cartLinesRemove);
      } else {
        applyPayload((await storefront<{ cartLinesUpdate: CartPayload }>(
          `mutation($id: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $id, lines: $lines) { cart { ${CART} } userErrors { message } } }`,
          { id, lines: [{ id: lineId, quantity }] })).cartLinesUpdate);
      }
    });
  },
  open() { setState({ open: true }); },
  close() { setState({ open: false }); },
};
