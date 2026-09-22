import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { detectarCategoria } from "@/lib/categoria";
import { calcularTemperatura } from "@/lib/temperatura";
import { transformarLinkAfiliado } from "@/lib/afiliados";

import { requireAdmin } from "@/lib/admin";
import { createPromoInput } from "@/lib/validation";
import { slugDaLoja } from "@/lib/lojas";

// POST /api/admin/promos/criar
// Criação de promo pelo admin — autenticada por SESSÃO (não por Bearer token).
// Substitui o antigo POST /api/promos com NEXT_PUBLIC_API_SECRET exposto no client.
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsed = createPromoInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Dados inválidos.", detalhes: parsed.error.flatten().fieldErrors }, { status: 422 });
  const body = parsed.data;

  const temperatura = await calcularTemperatura(
    body.titulo, Number(body.preco_promo), body.preco_original ?? null
  );

  // Transforma o link em link de afiliado (igual ao fluxo de submissão)
  const linkAfiliado = await transformarLinkAfiliado(body.link_afiliado);

  const { data, error } = await createServiceRoleClient()
    .from("promos")
    .insert({
      titulo:         String(body.titulo).trim().slice(0, 200),
      descricao:      body.descricao?.trim().slice(0, 1000) ?? null,
      preco_original: body.preco_original ? Number(body.preco_original) : null,
      preco_promo:    Number(body.preco_promo),
      link_afiliado:  linkAfiliado,
      link_afiliado_manual: body.link_afiliado_manual?.trim() || null,
      loja:           slugDaLoja(body.loja ?? body.link_afiliado),
      categoria:      body.categoria ?? detectarCategoria(body.titulo, body.descricao ?? undefined),
      cupom:          body.cupom?.trim() || null,
      imagem_url:     body.imagem_url || null,
      origem:         "manual",
      expira_em:      body.expira_em || null,
      status:         "ativo",
      ativo:          true,
      temperatura,
    })
    .select()
    .single();

  if (error) {
    console.error("[POST /api/admin/promos/criar]", error);
    return NextResponse.json({ erro: "Erro ao criar promo." }, { status: 500 });
  }

  return NextResponse.json({ promo: data }, { status: 201 });
}
