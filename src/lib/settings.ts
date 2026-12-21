/** Réglages boutique stockés dans la table D1 `settings`. */

export interface StoreSettings {
  storeName: string;
  tagline: string;
  currency: string;
  locale: string;
  announcement: string;
  shippingFlatCents: number;
  freeShippingThresholdCents: number;
  bundleDiscountPercent: number;
  paymentCod: boolean;
  paymentBank: boolean;
  paymentBankDetails: string;
  supportEmail: string;
  instagram: string;
  legalCompany: string;
  legalAddress: string;
  stockTracking: boolean;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "RUNWAY",
  tagline: "Try the look. Own the pieces.",
  currency: "EUR",
  locale: "fr-FR",
  announcement: "Livraison offerte dès 100 € · Retours gratuits sous 30 jours",
  shippingFlatCents: 590,
  freeShippingThresholdCents: 10000,
  bundleDiscountPercent: 10,
  paymentCod: true,
  paymentBank: true,
  paymentBankDetails: "RIB communiqué par e-mail après validation de la commande.",
  supportEmail: "bonjour@runway.store",
  instagram: "",
  legalCompany: "RUNWAY Studio",
  legalAddress: "",
  stockTracking: true,
};

type RawSettings = Record<string, string>;

const KEY_MAP: Record<keyof StoreSettings, string> = {
  storeName: "store_name",
  tagline: "tagline",
  currency: "currency",
  locale: "locale",
  announcement: "announcement",
  shippingFlatCents: "shipping_flat_cents",
  freeShippingThresholdCents: "free_shipping_threshold_cents",
  bundleDiscountPercent: "bundle_discount_percent",
  paymentCod: "payment_cod",
  paymentBank: "payment_bank",
  paymentBankDetails: "payment_bank_details",
  supportEmail: "support_email",
  instagram: "instagram",
  legalCompany: "legal_company",
  legalAddress: "legal_address",
  stockTracking: "stock_tracking",
};

function toInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function toBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value === "1" || value === "true";
}

export function parseSettings(raw: RawSettings): StoreSettings {
  const pick = (key: keyof StoreSettings): string | undefined => raw[KEY_MAP[key]];
  const str = (key: keyof StoreSettings, fallback: string): string => {
    const value = pick(key);
    return value === undefined || value === "" ? fallback : value;
  };
  return {
    storeName: str("storeName", DEFAULT_SETTINGS.storeName),
    tagline: str("tagline", DEFAULT_SETTINGS.tagline),
    currency: str("currency", DEFAULT_SETTINGS.currency).toUpperCase().slice(0, 3),
    locale: str("locale", DEFAULT_SETTINGS.locale),
    announcement: str("announcement", DEFAULT_SETTINGS.announcement),
    shippingFlatCents: toInt(pick("shippingFlatCents"), DEFAULT_SETTINGS.shippingFlatCents),
    freeShippingThresholdCents: toInt(
      pick("freeShippingThresholdCents"),
      DEFAULT_SETTINGS.freeShippingThresholdCents,
    ),
    bundleDiscountPercent: Math.min(
      50,
      toInt(pick("bundleDiscountPercent"), DEFAULT_SETTINGS.bundleDiscountPercent),
    ),
    paymentCod: toBool(pick("paymentCod"), DEFAULT_SETTINGS.paymentCod),
    paymentBank: toBool(pick("paymentBank"), DEFAULT_SETTINGS.paymentBank),
    paymentBankDetails: str("paymentBankDetails", DEFAULT_SETTINGS.paymentBankDetails),
    supportEmail: str("supportEmail", DEFAULT_SETTINGS.supportEmail),
    instagram: str("instagram", DEFAULT_SETTINGS.instagram),
    legalCompany: str("legalCompany", DEFAULT_SETTINGS.legalCompany),
    legalAddress: str("legalAddress", DEFAULT_SETTINGS.legalAddress),
    stockTracking: toBool(pick("stockTracking"), DEFAULT_SETTINGS.stockTracking),
  };
}

export async function loadSettings(db: D1Database): Promise<StoreSettings> {
  const { results } = await db.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  const raw: RawSettings = {};
  for (const row of results ?? []) raw[row.key] = row.value;
  return parseSettings(raw);
}

/** Réglages exposés au navigateur (aucune donnée sensible). */
export function publicSettings(settings: StoreSettings) {
  return {
    storeName: settings.storeName,
    tagline: settings.tagline,
    currency: settings.currency,
    locale: settings.locale,
    announcement: settings.announcement,
    shippingFlatCents: settings.shippingFlatCents,
    freeShippingThresholdCents: settings.freeShippingThresholdCents,
    bundleDiscountPercent: settings.bundleDiscountPercent,
    paymentMethods: paymentMethods(settings),
    supportEmail: settings.supportEmail,
    instagram: settings.instagram,
  };
}

export function paymentMethods(settings: StoreSettings): { id: string; label: string; note: string }[] {
  const methods: { id: string; label: string; note: string }[] = [];
  if (settings.paymentBank) {
    methods.push({
      id: "bank",
      label: "Virement bancaire",
      note: "Coordonnées envoyées après validation. Expédition à réception du paiement.",
    });
  }
  if (settings.paymentCod) {
    methods.push({
      id: "cod",
      label: "Paiement à la livraison",
      note: "Réglez le transporteur à la réception du colis.",
    });
  }
  return methods;
}

export async function saveSettings(db: D1Database, values: Partial<StoreSettings>): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const [key, dbKey] of Object.entries(KEY_MAP) as [keyof StoreSettings, string][]) {
    const value = values[key];
    if (value === undefined) continue;
    statements.push(
      db
        .prepare(
          "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        )
        .bind(dbKey, String(value)),
    );
  }
  if (statements.length) await db.batch(statements);
}
