import { describe, expect, it } from "vitest";
import { httpUrl, localRedirect, serializeJsonLd } from "./security";
import { isPublicAddress, publicUrl } from "./safe-fetch";
import { parsePreco, extrairPrecosJsonLd } from "./extrair-preco";
import { createPromoInput, pagination } from "./validation";

describe("proteções de URL e conteúdo", () => {
  it("neutraliza fechamento de script no JSON-LD", () => {
    const json = serializeJsonLd({ titulo: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json).titulo).toContain("</script>");
  });

  it("aceita apenas redirects internos", () => {
    expect(localRedirect("https://apenaspromo.com.br", "/ranking").href).toBe("https://apenaspromo.com.br/ranking");
    expect(localRedirect("https://apenaspromo.com.br", "//evil.example").href).toBe("https://apenaspromo.com.br/");
    expect(localRedirect("https://apenaspromo.com.br", "/\\evil.example").href).toBe("https://apenaspromo.com.br/");
  });

  it("bloqueia IPs privados, IPv6 local e credenciais em URLs", () => {
    for (const ip of ["127.0.0.1", "10.0.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:192.168.1.2"]) {
      expect(isPublicAddress(ip)).toBe(false);
    }
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(() => publicUrl("http://[::1]/admin")).toThrow();
    expect(() => publicUrl("https://user:pass@example.com")).toThrow();
    expect(httpUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("validação de preço e promo", () => {
  it("interpreta formatos BR/US e rejeita valores ambíguos", () => {
    expect(parsePreco("R$ 1.299,90")).toBe(1299.9);
    expect(parsePreco("1,299.90")).toBe(1299.9);
    expect(parsePreco("1.299")).toBe(1299);
    expect(parsePreco("preço 49 agora")).toBeNull();
  });

  it("considera apenas Product em BRL disponível no JSON-LD", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Product", name: "Produto", offers: { price: "99,90", priceCurrency: "BRL", availability: "https://schema.org/InStock" },
    })}</script>`;
    expect(extrairPrecosJsonLd(html)).toEqual({ preco: 99.9, referencia: null });
  });

  it("recusa preço negativo, protocolo inseguro e preço original menor", () => {
    const base = { titulo: "Produto", preco_promo: 100, link_afiliado: "https://example.com/p" };
    expect(createPromoInput.safeParse(base).success).toBe(true);
    expect(createPromoInput.safeParse({ ...base, preco_promo: -1 }).success).toBe(false);
    expect(createPromoInput.safeParse({ ...base, link_afiliado: "javascript:alert(1)" }).success).toBe(false);
    expect(createPromoInput.safeParse({ ...base, preco_original: 50 }).success).toBe(false);
  });

  it("valida paginação sem aceitar NaN ou negativos", () => {
    expect(pagination(new URLSearchParams("pagina=2&limite=25"))).toEqual({ pagina: 2, limite: 25, offset: 25 });
    expect(pagination(new URLSearchParams("pagina=abc"))).toBeNull();
    expect(pagination(new URLSearchParams("limite=-1"))).toBeNull();
  });
});
