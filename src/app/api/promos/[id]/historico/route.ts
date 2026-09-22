import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import type { HistoricoPreco, HistoricoPrecoStats } from "@/types/promo";
import { uuid } from "@/lib/validation";

// ============================================================
// GET /api/promos/[id]/historico
// Retorna a série de preços da promo + estatísticas para o gráfico.
// ============================================================
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;
  const supabase = createServiceRoleClient();

  const [serie, agregado] = await Promise.all([
    supabase.from("historico_precos").select("preco_promo, preco_original, registrado_em")
      .eq("promo_id", id).order("registrado_em", { ascending: false }).limit(365),
    supabase.rpc("estatisticas_historico", { p_promo: id }),
  ]);
  const { data, error } = serie;

  if (error) {
    console.error("[historico]", error.code);
    return NextResponse.json({ error: "Erro ao consultar histórico" }, { status: 500 });
  }

  const historico: HistoricoPreco[] = (data ?? []).reverse().map((h) => ({
    preco_promo: Number(h.preco_promo),
    preco_original: h.preco_original != null ? Number(h.preco_original) : null,
    registrado_em: h.registrado_em as string,
  }));

  let stats: HistoricoPrecoStats | null = null;
  if (historico.length > 0) {
    const row = agregado.data?.[0];
    const menor = Number(row?.menor ?? Math.min(...historico.map((h) => h.preco_promo)));
    const maior = Number(row?.maior ?? Math.max(...historico.map((h) => h.preco_promo)));
    const atual = Number(row?.atual ?? historico[historico.length - 1].preco_promo);
    const menorEm = row?.menor_em ?? historico.find((h) => h.preco_promo === menor)!.registrado_em;

    stats = {
      menor,
      maior,
      atual,
      menor_em: menorEm,
      eh_menor_preco: atual <= menor,
      economia_vs_maior:
        maior > 0 ? Math.round(((maior - atual) / maior) * 100) : 0,
    };
  }

  return NextResponse.json({ historico, stats });
}
