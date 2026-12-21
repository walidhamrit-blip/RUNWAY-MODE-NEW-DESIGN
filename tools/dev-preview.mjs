/**
 * Miroir HTTP de `wrangler dev` pour l'aperçu intégré.
 *
 * Certains proxys (aperçu de l'IDE, antivirus d'entreprise) rejettent les réponses
 * en `Transfer-Encoding: chunked` + gzip. Ce petit relais interroge le Worker sur
 * 8787, décompresse et renvoie chaque réponse avec un `Content-Length` explicite.
 *
 *   node tools/dev-preview.mjs            # http://0.0.0.0:8080 → 127.0.0.1:8787
 *   PORT=9000 TARGET=http://127.0.0.1:8787 node tools/dev-preview.mjs
 */
import http from "node:http";

const target = process.env.TARGET ?? "http://127.0.0.1:8787";
const port = Number(process.env.PORT ?? 8080);
const HOP_BY_HOP = new Set([
  "content-encoding",
  "transfer-encoding",
  "content-length",
  "connection",
  "keep-alive",
]);

http
  .createServer(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = { ...request.headers, host: new URL(target).host };
      delete headers["accept-encoding"];

      const upstream = await fetch(new URL(request.url ?? "/", target), {
        method: request.method,
        headers,
        body,
        redirect: "manual",
      });

      const payload = Buffer.from(await upstream.arrayBuffer());
      const out = {};
      for (const [key, value] of upstream.headers) {
        if (!HOP_BY_HOP.has(key.toLowerCase())) out[key] = value;
      }
      out["content-length"] = String(payload.length);
      response.writeHead(upstream.status, out);
      response.end(payload);
      console.log(
        `${request.method} ${request.url} → ${upstream.status} (${payload.length} o)`,
        `host=${request.headers.host ?? "-"}`,
        `ua=${(request.headers["user-agent"] ?? "-").slice(0, 40)}`,
      );
    } catch (error) {
      response.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      response.end(`relais indisponible: ${error instanceof Error ? error.message : error}`);
    }
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`aperçu: http://0.0.0.0:${port} → ${target}`);
  });
