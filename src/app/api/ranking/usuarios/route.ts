import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import type { RankingUsuario } from "@/types/promo";

// ============================================================
// GET /api/ranking/usuarios — top caçadores por XP
// ============================================================
export async function GET() {
  const supabase = createServiceRoleClient();

  const { data: perfis, error } = await supabase.rpc("ranking_usuarios", { p_limite: 50 });

  if (error) {
    console.error("[ranking]", error.code);
    return NextResponse.json({ error: "Erro ao consultar ranking" }, { status: 500 });
  }

  const ranking: RankingUsuario[] = ((perfis ?? []) as Array<{
    user_id: string; nome: string | null; avatar_url: string | null; xp_total: number; promos_aprovadas: number | string;
  }>).map((p) => ({
    user_id: p.user_id,
    nome: p.nome,
    avatar_url: p.avatar_url,
    xp_total: p.xp_total,
    promos_aprovadas: Number(p.promos_aprovadas),
  }));

  return NextResponse.json({ ranking });
}
