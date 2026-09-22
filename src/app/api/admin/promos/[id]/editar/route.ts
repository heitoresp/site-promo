import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { transformarLinkAfiliado } from "@/lib/afiliados";

import { requireAdmin } from "@/lib/admin";
import { editPromoInput, uuid } from "@/lib/validation";
import { slugDaLoja } from "@/lib/lojas";
import type { Database } from "@/types/database.generated";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;
  const parsed = editPromoInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", detalhes: parsed.error.flatten().fieldErrors }, { status: 422 });
  const body = parsed.data;

  if (body.preco_promo !== undefined || body.preco_original !== undefined) {
    const { data: atual, error: leituraError } = await createServiceRoleClient()
      .from("promos").select("preco_promo, preco_original").eq("id", id).maybeSingle();
    if (leituraError || !atual) return NextResponse.json({ error: "Promo não encontrada" }, { status: 404 });
    const promocional = body.preco_promo ?? Number(atual.preco_promo);
    const original = body.preco_original !== undefined ? body.preco_original : atual.preco_original;
    if (original != null && Number(original) < promocional) {
      return NextResponse.json({ error: "Preço original não pode ser menor que o promocional" }, { status: 422 });
    }
  }

  const {
    titulo, descricao, preco_promo, preco_original,
    cupom, imagem_url, loja, categoria, link_afiliado, expira_em,
    link_afiliado_manual,
  } = body;

  const update: Database["public"]["Tables"]["promos"]["Update"] = {};
  if (titulo       !== undefined) update.titulo        = String(titulo).trim().slice(0, 200);
  if (descricao    !== undefined) update.descricao     = descricao ? String(descricao).trim().slice(0, 1000) : null;
  if (preco_promo  !== undefined) update.preco_promo   = Number(preco_promo);
  if (preco_original !== undefined) update.preco_original = preco_original ? Number(preco_original) : null;
  if (cupom        !== undefined) update.cupom         = cupom ? String(cupom).trim() : null;
  if (imagem_url   !== undefined) update.imagem_url    = imagem_url || null;
  if (loja         !== undefined) update.loja          = slugDaLoja(loja);
  if (categoria    !== undefined) update.categoria     = categoria || null;
  if (link_afiliado !== undefined) {
    // Re-transforma em link de afiliado ao editar (idempotente: se já tem a tag, mantém)
    update.link_afiliado = await transformarLinkAfiliado(link_afiliado);
  }
  if (expira_em    !== undefined) update.expira_em     = expira_em || null;
  if (link_afiliado_manual !== undefined) update.link_afiliado_manual = link_afiliado_manual?.trim() || null;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nenhum campo para atualizar" }, { status: 400 });
  }

  const { error } = await createServiceRoleClient()
    .from("promos")
    .update(update)
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
