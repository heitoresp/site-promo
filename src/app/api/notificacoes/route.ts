import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { pagination } from "@/lib/validation";

// GET /api/notificacoes — lista as do usuário logado + contagem de não-lidas
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ notificacoes: [], nao_lidas: 0 });

  const service = createServiceRoleClient();
  const pag = pagination(req.nextUrl.searchParams, 25);
  if (!pag) return NextResponse.json({ error: "Paginação inválida" }, { status: 400 });

  const { data, count: total } = await service
    .from("notificacoes")
    .select("id, tipo, titulo, corpo, promo_id, lida, criado_em", { count: "exact" })
    .eq("user_id", user.id)
    .order("criado_em", { ascending: false })
    .range(pag.offset, pag.offset + pag.limite - 1);

  const { count } = await service
    .from("notificacoes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("lida", false);

  return NextResponse.json({ notificacoes: data ?? [], nao_lidas: count ?? 0, total: total ?? 0,
    proxima: pag.offset + pag.limite < (total ?? 0) ? pag.pagina + 1 : null });
}
