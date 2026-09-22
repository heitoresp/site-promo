import { z } from "zod";
import { httpUrl } from "./security";

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null);
const url = z.string().trim().max(2048).refine(v => !!httpUrl(v), "Use uma URL http(s) válida, sem credenciais.");
const optionalUrl = z.union([url, z.literal(""), z.null()]).optional().transform(v => v || null);
const money = z.number().finite().positive().max(9_999_999).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use no máximo duas casas decimais.");
const optionalMoney = money.nullish();
export const uuid = z.string().uuid();
export const promoInput = z.object({
  titulo: z.string().trim().min(1).max(200),
  descricao: optionalText(1000),
  preco_promo: money,
  preco_original: optionalMoney,
  link_afiliado: url,
  link_afiliado_manual: optionalUrl,
  imagem_url: optionalUrl,
  cupom: optionalText(100),
  loja: z.string().trim().min(1).max(60).optional(),
  categoria: z.enum(["geral", "eletronicos", "informatica", "games", "casa", "moda", "beleza", "esportes", "alimentacao", "viagens", "livros", "saude", "bebes", "pets", "outros"]).optional(),
  expira_em: z.union([z.iso.datetime({ offset: true }), z.literal(""), z.null()]).optional().transform(v => v || null),
  origem: z.enum(["manual", "whatsapp_bot"]).optional(),
});

export function validPricePair(value: { preco_promo: number; preco_original?: number | null }) {
  return value.preco_original == null || value.preco_original >= value.preco_promo;
}

export const createPromoInput = promoInput.refine(validPricePair, "O preço original deve ser igual ou maior que o promocional.");
export const editPromoInput = promoInput.omit({ origem: true }).partial();

export function pagination(params: URLSearchParams, defaultLimit = 20) {
  const result = z.object({
    limite: z.coerce.number().int().min(1).max(100),
    pagina: z.coerce.number().int().min(1).max(10_000),
  }).safeParse({ limite: params.get("limite") ?? defaultLimit, pagina: params.get("pagina") ?? 1 });
  return result.success ? { ...result.data, offset: (result.data.pagina - 1) * result.data.limite } : null;
}
