import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import type { Promo } from "@/types/promo";
import { pagination } from "@/lib/validation";

// GET /api/usuarios/me/salvos — promos salvas do usuário logado (ativas)
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const service = createServiceRoleClient();
  const pag = pagination(req.nextUrl.searchParams, 24);
  if (!pag) return NextResponse.json({ error: "Paginação inválida" }, { status: 400 });

  const { data: favs, count } = await service
    .from("favoritos")
    .select("promo_id, criado_em", { count: "exact" })
    .eq("user_id", user.id)
    .order("criado_em", { ascending: false })
    .range(pag.offset, pag.offset + pag.limite - 1);

  const ids = (favs ?? []).map((f) => f.promo_id);
  if (ids.length === 0) return NextResponse.json({ promos: [], total: count ?? 0, proxima: null });

  const { data: promosData } = await service
    .from("promos")
    .select("*")
    .in("id", ids)
    .eq("ativo", true)
    .eq("status", "ativo")
    .or("expira_em.is.null,expira_em.gt." + new Date().toISOString());

  // Mantém a ordem de "salvo mais recente primeiro"
  const ordem = new Map(ids.map((id, i) => [id, i]));
  const promos = ((promosData ?? []) as Promo[]).sort(
    (a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0)
  );

  return NextResponse.json({ promos, total: count ?? 0, proxima: pag.offset + pag.limite < (count ?? 0) ? pag.pagina + 1 : null });
}
