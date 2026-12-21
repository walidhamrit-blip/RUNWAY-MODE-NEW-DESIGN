/** Commandes : création atomique dans D1, lecture et mise à jour. */

import type { Env } from "./http";
import type { StoreSettings } from "./settings";
import { paymentMethods } from "./settings";
import type { Quote } from "./pricing";

export interface CustomerInput {
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  country: string;
  notes: string;
}

export interface OrderItemRecord {
  id: number;
  handle: string | null;
  title: string;
  variantTitle: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  imageUrl: string | null;
}

export type OrderStatus = "pending" | "paid" | "fulfilled" | "cancelled" | "refunded";
export type PaymentStatus = "unpaid" | "paid" | "refunded";

export interface OrderRecord {
  id: string;
  number: string;
  token: string;
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  currency: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  shippingLine1: string;
  shippingLine2: string | null;
  shippingPostal: string;
  shippingCity: string;
  shippingCountry: string;
  notes: string | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
}

export const ORDER_STATUSES: { id: OrderStatus; label: string }[] = [
  { id: "pending", label: "En attente" },
  { id: "paid", label: "Payée" },
  { id: "fulfilled", label: "Expédiée" },
  { id: "cancelled", label: "Annulée" },
  { id: "refunded", label: "Remboursée" },
];

export const PAYMENT_STATUSES: { id: PaymentStatus; label: string }[] = [
  { id: "unpaid", label: "Non réglée" },
  { id: "paid", label: "Réglée" },
  { id: "refunded", label: "Remboursée" },
];

export class OrderError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "OrderError";
  }
}

export function validateCustomer(input: Partial<CustomerInput>): {
  value: CustomerInput;
  errors: Record<string, string>;
} {
  const countryInput = String(input.country ?? "FR").trim().toUpperCase();
  const value: CustomerInput = {
    name: String(input.name ?? "").trim().slice(0, 120),
    email: String(input.email ?? "").trim().slice(0, 180),
    phone: String(input.phone ?? "").trim().slice(0, 40),
    line1: String(input.line1 ?? "").trim().slice(0, 160),
    line2: String(input.line2 ?? "").trim().slice(0, 160),
    postalCode: String(input.postalCode ?? "").trim().slice(0, 20),
    city: String(input.city ?? "").trim().slice(0, 100),
    country: countryInput.slice(0, 2),
    notes: String(input.notes ?? "").trim().slice(0, 1000),
  };
  const errors: Record<string, string> = {};

  if (value.name.length < 2) errors.name = "Indiquez votre nom complet.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.email)) errors.email = "Adresse e-mail invalide.";
  if (value.line1.length < 4) errors.line1 = "Indiquez votre adresse.";
  if (value.postalCode.length < 3) errors.postalCode = "Code postal invalide.";
  if (value.city.length < 2) errors.city = "Indiquez votre ville.";
  if (!/^[A-Z]{2}$/.test(countryInput)) errors.country = "Pays invalide.";
  if (value.phone && !/^[+()\d\s.-]{6,40}$/.test(value.phone)) errors.phone = "Téléphone invalide.";

  return { value, errors };
}

function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function nextOrderNumber(db: D1Database): Promise<string> {
  let value: number | null = null;
  const updated = await db
    .prepare("UPDATE order_counter SET value = value + 1 WHERE id = 1 RETURNING value")
    .first<{ value: number }>();
  value = updated?.value ?? null;
  if (value === null) {
    await db
      .prepare("INSERT INTO order_counter (id, value) VALUES (1, 1001) ON CONFLICT (id) DO UPDATE SET value = value + 1")
      .run();
    value = 1001;
  }
  const year = new Date().getUTCFullYear();
  return `RW-${year}-${String(value).padStart(5, "0")}`;
}

export interface CreateOrderOptions {
  env: Env;
  settings: StoreSettings;
  quote: Quote;
  customer: CustomerInput;
  paymentMethod: string;
  idempotencyKey?: string | null;
}

export async function createOrder(options: CreateOrderOptions): Promise<OrderRecord> {
  const { env, settings, quote, customer, idempotencyKey } = options;
  const db = env.DB;

  const allowedMethods = paymentMethods(settings).map((method) => method.id);
  const paymentMethod = options.paymentMethod;
  if (!allowedMethods.includes(paymentMethod)) {
    throw new OrderError(400, "Choisissez un mode de paiement disponible.");
  }
  if (quote.lines.length === 0) throw new OrderError(400, "Votre panier est vide.");
  if (quote.issues.length > 0) throw new OrderError(409, quote.issues[0]?.message ?? "Panier indisponible.");

  const key = idempotencyKey?.trim().slice(0, 120) || null;
  if (key) {
    const existing = await db
      .prepare("SELECT id FROM orders WHERE idempotency_key = ?")
      .bind(key)
      .first<{ id: string }>();
    if (existing) {
      const order = await getOrderById(db, existing.id);
      if (order) return order;
    }
  }

  const id = crypto.randomUUID();
  const number = await nextOrderNumber(db);
  const token = randomToken();

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO orders (id, number, token, idempotency_key, status, payment_method, payment_status, currency,
                             customer_name, customer_email, customer_phone, shipping_line1, shipping_line2,
                             shipping_postal, shipping_city, shipping_country, notes,
                             subtotal_cents, discount_cents, shipping_cents, total_cents)
         VALUES (?, ?, ?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        number,
        token,
        key,
        paymentMethod,
        quote.currency,
        customer.name,
        customer.email,
        customer.phone || null,
        customer.line1,
        customer.line2 || null,
        customer.postalCode,
        customer.city,
        customer.country,
        customer.notes || null,
        quote.subtotalCents,
        quote.discountCents,
        quote.shippingCents,
        quote.totalCents,
      ),
  ];

  for (const line of quote.lines) {
    statements.push(
      db
        .prepare(
          `INSERT INTO order_items (order_id, product_id, variant_id, handle, title, variant_title,
                                    unit_price_cents, quantity, line_total_cents, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          line.productId,
          Number(line.variantId.replace(/^v/, "")),
          line.productHandle,
          line.title,
          line.variantTitle,
          line.unitPriceCents,
          line.quantity,
          line.lineTotalCents,
          line.imageUrl,
        ),
    );
  }

  if (settings.stockTracking) {
    for (const line of quote.lines) {
      statements.push(
        db
          .prepare("UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?")
          .bind(line.quantity, Number(line.variantId.replace(/^v/, "")), line.quantity),
      );
    }
  }

  const offset = statements.length - (settings.stockTracking ? quote.lines.length : 0);

  let results: D1Result[];
  try {
    results = await db.batch(statements);
  } catch (error) {
    if (key && String(error).includes("UNIQUE")) {
      const existing = await db
        .prepare("SELECT id FROM orders WHERE idempotency_key = ?")
        .bind(key)
        .first<{ id: string }>();
      if (existing) {
        const order = await getOrderById(db, existing.id);
        if (order) return order;
      }
    }
    throw error;
  }

  if (settings.stockTracking) {
    const failed = quote.lines.filter((line, idx) => {
      const result = results[offset + idx];
      const changes = (result?.meta as { changes?: number } | undefined)?.changes ?? 0;
      return changes < 1;
    });
    if (failed.length > 0) {
      // Compensation : on rend les stocks déjà décrémentés puis on annule la commande.
      const restoreStatements = quote.lines
        .filter((line) => !failed.some((failedLine) => failedLine.variantId === line.variantId))
        .map((line) =>
          db
            .prepare("UPDATE variants SET stock = stock + ? WHERE id = ?")
            .bind(line.quantity, Number(line.variantId.replace(/^v/, ""))),
        );
      restoreStatements.push(db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").bind(id));
      await db.batch(restoreStatements);
      throw new OrderError(409, "Stock insuffisant pour un article de votre panier.");
    }
  }

  const order = await getOrderById(db, id);
  if (!order) throw new Error("order_not_found_after_insert");

  if (env.ORDER_WEBHOOK_URL) {
    void notifyOrder(env, order);
  }

  return order;
}

async function notifyOrder(env: Env, order: OrderRecord): Promise<void> {
  const url = env.ORDER_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "order.created",
        number: order.number,
        status: order.status,
        total_cents: order.totalCents,
        currency: order.currency,
        customer: { name: order.customerName, email: order.customerEmail, phone: order.customerPhone },
        items: order.items.map((item) => ({
          title: item.title,
          variant: item.variantTitle,
          quantity: item.quantity,
          unit_price_cents: item.unitPriceCents,
        })),
        created_at: order.createdAt,
      }),
    });
  } catch {
    // Un webhook en échec ne doit jamais bloquer une commande.
  }
}

interface OrderRow {
  id: string;
  number: string;
  token: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: PaymentStatus;
  currency: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  shipping_line1: string;
  shipping_line2: string | null;
  shipping_postal: string;
  shipping_city: string;
  shipping_country: string;
  notes: string | null;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  total_cents: number;
  created_at: string;
  updated_at: string;
}

interface OrderItemRow {
  id: number;
  handle: string | null;
  title: string;
  variant_title: string | null;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
  image_url: string | null;
}

function mapOrder(row: OrderRow, items: OrderItemRecord[]): OrderRecord {
  return {
    id: row.id,
    number: row.number,
    token: row.token,
    status: row.status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    currency: row.currency,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    shippingLine1: row.shipping_line1,
    shippingLine2: row.shipping_line2,
    shippingPostal: row.shipping_postal,
    shippingCity: row.shipping_city,
    shippingCountry: row.shipping_country,
    notes: row.notes,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
}

async function loadItems(db: D1Database, orderIds: string[]): Promise<Map<string, OrderItemRecord[]>> {
  const map = new Map<string, OrderItemRecord[]>();
  if (orderIds.length === 0) return map;
  const placeholders = orderIds.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT id, order_id, handle, title, variant_title, unit_price_cents, quantity, line_total_cents, image_url
       FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
    )
    .bind(...orderIds)
    .all<OrderItemRow & { order_id: string }>();
  for (const row of results ?? []) {
    const list = map.get(row.order_id) ?? [];
    list.push({
      id: row.id,
      handle: row.handle,
      title: row.title,
      variantTitle: row.variant_title,
      unitPriceCents: row.unit_price_cents,
      quantity: row.quantity,
      lineTotalCents: row.line_total_cents,
      imageUrl: row.image_url,
    });
    map.set(row.order_id, list);
  }
  return map;
}

export async function getOrderById(db: D1Database, id: string): Promise<OrderRecord | null> {
  const row = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first<OrderRow>();
  if (!row) return null;
  const items = await loadItems(db, [row.id]);
  return mapOrder(row, items.get(row.id) ?? []);
}

export async function getOrderByNumber(db: D1Database, number: string): Promise<OrderRecord | null> {
  const row = await db.prepare("SELECT * FROM orders WHERE number = ?").bind(number).first<OrderRow>();
  if (!row) return null;
  const items = await loadItems(db, [row.id]);
  return mapOrder(row, items.get(row.id) ?? []);
}

export interface AdminOrderSummary {
  id: string;
  number: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerName: string;
  customerEmail: string;
  totalCents: number;
  currency: string;
  createdAt: string;
  itemCount: number;
}

export async function listOrders(
  db: D1Database,
  options: { status?: string; limit?: number } = {},
): Promise<AdminOrderSummary[]> {
  const limit = Math.min(200, Math.max(1, options.limit ?? 50));
  const status = options.status && options.status !== "all" ? options.status : null;
  const query = status
    ? `SELECT o.id, o.number, o.status, o.payment_status, o.customer_name, o.customer_email, o.total_cents,
              o.currency, o.created_at, COALESCE(SUM(i.quantity), 0) AS item_count
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
       WHERE o.status = ? GROUP BY o.id ORDER BY o.created_at DESC LIMIT ?`
    : `SELECT o.id, o.number, o.status, o.payment_status, o.customer_name, o.customer_email, o.total_cents,
              o.currency, o.created_at, COALESCE(SUM(i.quantity), 0) AS item_count
       FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
       GROUP BY o.id ORDER BY o.created_at DESC LIMIT ?`;
  const statement = db.prepare(query);
  const bound = status ? statement.bind(status, limit) : statement.bind(limit);
  const { results } = await bound.all<{
    id: string;
    number: string;
    status: OrderStatus;
    payment_status: PaymentStatus;
    customer_name: string;
    customer_email: string;
    total_cents: number;
    currency: string;
    created_at: string;
    item_count: number;
  }>();
  return (results ?? []).map((row) => ({
    id: row.id,
    number: row.number,
    status: row.status,
    paymentStatus: row.payment_status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    totalCents: row.total_cents,
    currency: row.currency,
    createdAt: row.created_at,
    itemCount: row.item_count,
  }));
}

export async function updateOrderStatus(
  db: D1Database,
  id: string,
  patch: { status?: OrderStatus; paymentStatus?: PaymentStatus },
): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  if (patch.status) {
    statements.push(
      db
        .prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(patch.status, id),
    );
  }
  if (patch.paymentStatus) {
    statements.push(
      db
        .prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(patch.paymentStatus, id),
    );
  }
  if (statements.length) await db.batch(statements);
}

