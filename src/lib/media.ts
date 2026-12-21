/** Visuels produits stockés dans R2 et servis sous /media/<clé>. */

import { SECURITY_HEADERS } from "./http";

export const MEDIA_PATH_PREFIX = "/media/";
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
};

export function mediaKeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const index = url.indexOf(MEDIA_PATH_PREFIX);
  if (index === -1) return null;
  const key = url.slice(index + MEDIA_PATH_PREFIX.length).split("?")[0] ?? "";
  return key || null;
}

export function isValidMediaKey(key: string): boolean {
  if (!key || key.length > 200) return false;
  if (key.includes("..") || key.startsWith("/")) return false;
  return /^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(key);
}

function contentTypeForKey(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

export async function serveMedia(request: Request, bucket: R2Bucket): Promise<Response> {
  const url = new URL(request.url);
  const key = decodeURIComponent(url.pathname.slice(MEDIA_PATH_PREFIX.length));
  if (!isValidMediaKey(key)) {
    return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
  }

  const object = await bucket.get(key);
  if (!object) {
    return new Response("Not found", {
      status: 404,
      headers: { ...SECURITY_HEADERS, "Cache-Control": "public, max-age=300" },
    });
  }

  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch.split(",").some((value) => value.trim() === object.httpEtag)) {
    return new Response(null, {
      status: 304,
      headers: {
        ...SECURITY_HEADERS,
        ETag: object.httpEtag,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", object.httpMetadata?.contentType ?? contentTypeForKey(key));
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("ETag", object.httpEtag);
  if (object.size) headers.set("Content-Length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
}

export async function putMedia(
  bucket: R2Bucket,
  file: File,
  options: { prefix?: string } = {},
): Promise<{ key: string; url: string; size: number; contentType: string }> {
  if (!file || typeof file === "string" || file.size === 0) {
    throw new Error("Aucun fichier reçu.");
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Fichier trop volumineux (8 Mo maximum).");
  const contentType = file.type || "application/octet-stream";
  if (!contentType.startsWith("image/")) throw new Error("Seules les images sont acceptées.");

  const nameExt = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : "";
  const ext = nameExt && CONTENT_TYPES[nameExt] ? nameExt : (Object.keys(CONTENT_TYPES).find((key) => CONTENT_TYPES[key] === contentType) ?? "bin");
  const prefix = (options.prefix ?? "products").replace(/^\/+|\/+$/g, "");
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  const buffer = await file.arrayBuffer();

  await bucket.put(key, buffer, {
    httpMetadata: {
      contentType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return { key, url: `${MEDIA_PATH_PREFIX}${key}`, size: file.size, contentType };
}

export async function deleteMedia(bucket: R2Bucket, key: string): Promise<void> {
  if (!isValidMediaKey(key)) throw new Error("Clé média invalide.");
  await bucket.delete(key);
}

export async function listMedia(bucket: R2Bucket, limit = 100): Promise<R2Object[]> {
  const listed = await bucket.list({ limit });
  return listed.objects;
}
