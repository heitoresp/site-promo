import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { transformarLinkAfiliado } from "@/lib/afiliados";
import { httpUrl } from "@/lib/security";
import { rateLimit, idDoCliente } from "@/lib/rate-limit";
import { uuid } from "@/lib/validation";

// ============================================================
// PATCH /api/promos/[id]/click
// Incrementa o contador de cliques e retorna o link de afiliado
// ============================================================
async function obterDestino(request: NextRequest, idBruto: string) {
  const parsedId = uuid.safeParse(idBruto);
  if (!parsedId.success) {
    return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  }
  const id = parsedId.data;
  const limite = await rateLimit(`click:${idDoCliente(request)}`, 60, 60_000);
  if (limite) return limite;

  const supabase = createServiceRoleClient();

  // Busca o link de afiliado antes de incrementar
  const { data: promo, error: fetchError } = await supabase
    .from("promos")
    .select("id, link_afiliado, link_afiliado_manual, ativo, status, expira_em")
    .eq("id", id)
    .single();

  if (fetchError || !promo) {
    return NextResponse.json({ erro: "Promo não encontrada." }, { status: 404 });
  }

  if (!promo.ativo || promo.status !== "ativo" || (promo.expira_em && new Date(promo.expira_em) <= new Date())) {
    return NextResponse.json({ erro: "Promo inativa." }, { status: 410 });
  }

  // Incrementa cliques de forma atômica via RPC
  const { data: incrementou, error: clickError } = await supabase.rpc("incrementar_cliques", { promo_id: id });
  if (clickError || !incrementou) {
    console.error("[click]", clickError?.code);
    return NextResponse.json({ erro: "Não foi possível abrir esta promoção." }, { status: 500 });
  }

  // Se há link de afiliado manual (ex: meli.la do Mercado Livre), ele é o
  // destino — já é de afiliado, não transforma. Senão, transforma a URL
  // normal (aplica tag Amazon etc.). Idempotente.
  const link = promo.link_afiliado_manual?.trim()
    ? promo.link_afiliado_manual.trim()
    : await transformarLinkAfiliado(promo.link_afiliado);

  const destino = httpUrl(link);
  if (!destino) return NextResponse.json({ erro: "Destino inválido." }, { status: 500 });
  return destino;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const destino = await obterDestino(request, (await params).id);
  if (destino instanceof NextResponse) return destino;
  return NextResponse.redirect(destino, 302);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const destino = await obterDestino(request, (await params).id);
  if (destino instanceof NextResponse) return destino;
  return NextResponse.json({ link: destino.href });
}
