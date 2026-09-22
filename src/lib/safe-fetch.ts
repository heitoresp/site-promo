import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { httpUrl } from "./security";

export function isPublicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === "unicast";
  } catch { return false; }
}

export function publicUrl(raw: string): URL {
  const url = httpUrl(raw);
  if (!url || (url.port && !["80", "443"].includes(url.port))) throw new Error("URL não permitida");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || /\.(localhost|local|internal)$/.test(host)
    || (isIP(host) && !isPublicAddress(host))) throw new Error("Destino não público");
  return url;
}

type FetchOptions = { timeoutMs?: number; maxBytes?: number; signal?: AbortSignal };

// O IP resolvido é validado e fixado na conexão; redirects fazem nova validação.
// Evita DNS rebinding entre a verificação e o socket e nunca envia cookies/segredos.
export async function fetchPublicHtml(raw: string, options: FetchOptions = {}) {
  const maxBytes = options.maxBytes ?? 2_000_000;
  const signal = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs ?? 9000)])
    : AbortSignal.timeout(options.timeoutMs ?? 9000);
  let url = publicUrl(raw);
  for (let hop = 0; hop <= 5; hop++) {
    signal.throwIfAborted();
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const addresses = isIP(host)
      ? [{ address: host, family: isIP(host) }]
      : await Promise.race([
          lookup(host, { all: true }),
          new Promise<never>((_, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), { once: true });
          }),
        ]);
    if (!addresses.length || addresses.some((record) => !isPublicAddress(record.address))) {
      throw new Error("Destino não público");
    }
    const pinned = addresses[0];
    const result = await new Promise<{ status: number; location?: string; html: string }>((resolve, reject) => {
      const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, {
        signal,
        agent: false,
        // Não resolver novamente após validar. Mantém hostname/SNI originais para TLS.
        lookup: (_hostname, opts, callback) => {
          if (opts.all) callback(null, [pinned]);
          else callback(null, pinned.address, pinned.family);
        },
        headers: {
          "User-Agent": "ApenasPromo/1.0 (verificacao de ofertas)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "pt-BR,pt;q=0.9",
          "Accept-Encoding": "identity",
        },
      }, (response) => {
        const status = response.statusCode ?? 500;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = response.headers.location;
          response.destroy();
          resolve({ status, location, html: "" });
          return;
        }
        const type = response.headers["content-type"] ?? "";
        if (status < 200 || status >= 300 || !/^(text\/html|application\/xhtml\+xml)\b/i.test(type)
          || Number(response.headers["content-length"] ?? 0) > maxBytes) {
          response.destroy();
          reject(new Error(`Página indisponível ou resposta não permitida (${status})`));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) { response.destroy(new Error("Resposta muito grande")); return; }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () => resolve({ status, html: Buffer.concat(chunks).toString("utf8") }));
      });
      request.on("error", reject);
      request.end();
    });
    if (result.location) {
      url = publicUrl(new URL(result.location, url).href);
      continue;
    }
    if (result.status >= 300) throw new Error("Redirecionamento sem destino");
    return { html: result.html, url: url.href };
  }
  throw new Error("Muitos redirecionamentos");
}
