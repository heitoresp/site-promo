import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { z } from "zod";

// POST /api/promos/engajamento  { ids: string[] }
// Retorna, em LOTE, o engajamento de várias promos de uma vez —
// elimina o N+1 do feed (antes cada card fazia 2 fetches no mount).
//   { [promoId]: { quente, frio, meuVoto, favoritado } }
export async function POST(req: NextRequest) {
  const parsed = z.object({ ids: z.array(z.uuid()).max(100) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "IDs inválidos" }, { status: 400 });
  const ids = [...new Set(parsed.data.ids)];
  if (ids.length === 0) return NextResponse.json({ engajamento: {} });

  const service = createServiceRoleClient();

  // Usuário logado (pra meuVoto/favoritado) — opcional
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: linhas, error } = await service.rpc("contagens_engajamento", {
    p_promos: ids, ...(user ? { p_user: user.id } : {}),
  });
  if (error) {
    console.error("[engajamento]", error.code);
    return NextResponse.json({ erro: "Erro ao consultar engajamento" }, { status: 500 });
  }

  // Monta o mapa
  const mapa: Record<string, { quente: number; frio: number; meuVoto: string | null; favoritado: boolean }> = {};
  for (const id of ids) mapa[id] = { quente: 0, frio: 0, meuVoto: null, favoritado: false };

  for (const linha of linhas ?? []) {
    const e = mapa[linha.promo_id];
    if (!e) continue;
    e.quente = Number(linha.quente);
    e.frio = Number(linha.frio);
    e.meuVoto = linha.meu_voto;
    e.favoritado = !!linha.salvo;
  }

  return NextResponse.json({ engajamento: mapa });
}
