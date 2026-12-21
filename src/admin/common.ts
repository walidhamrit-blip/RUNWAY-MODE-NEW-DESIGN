/** Helpers partagés de l'administration. */

import { redirect } from "../lib/http";

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function formStr(form: FormData, key: string, fallback = "", maxLength = 2000): string {
  const value = form.get(key);
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed === "" ? fallback : trimmed;
}

export function formInt(form: FormData, key: string, fallback: number, min = 0, max = 1_000_000): number {
  const raw = form.get(key);
  if (typeof raw !== "string" || raw.trim() === "") return fallback;
  const value = Number(raw.replace(",", "."));
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function formBool(form: FormData, key: string): boolean {
  const raw = form.get(key);
  return raw === "on" || raw === "1" || raw === "true";
}

export function formIds(form: FormData, key: string): number[] {
  const raw = form.get(key);
  if (typeof raw !== "string" || !raw.trim()) return [];
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  );
}

export function adminRedirect(path: string, params: Record<string, string | undefined> = {}): Response {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value.slice(0, 400));
  }
  const query = search.toString();
  return redirect(query ? `${path}?${query}` : path);
}

export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/UNIQUE constraint failed: products\.handle/i.test(message)) return "Ce handle est déjà utilisé.";
  if (/UNIQUE constraint failed: variants/i.test(message)) return "Cette taille existe déjà pour ce produit.";
  if (/FOREIGN KEY/i.test(message)) return "Référence invalide.";
  return "Enregistrement impossible. Vérifiez les champs saisis.";
}
