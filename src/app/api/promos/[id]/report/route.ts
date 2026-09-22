import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { rateLimit, idDoCliente } from "@/lib/rate-limit";
import { uuid } from "@/lib/validation";

const LIMITE_DENUNCIAS = 5;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const promoId = parsedId.data;

  // Verifica autenticação do usuário
  const supabaseUser = await createClient();
  const { data: { user } } = await supabaseUser.auth.getUser();

  if (!user) {
    return NextResponse.json({ erro: "Você precisa estar logado para denunciar." }, { status: 401 });
  }

  // Rate limit: máx 10 denúncias por minuto por usuário
  const limite = await rateLimit(`report:${idDoCliente(_req, user.id)}`, 10, 60_000);
  if (limite) return limite;

  const supabase = createServiceRoleClient();

  const { data: total, error } = await supabase.rpc("denunciar_promo", { p_user: user.id, p_promo: promoId });
  if (error) {
    console.error("[POST /report]", error.code);
    return NextResponse.json({ erro: "Erro ao registrar denúncia." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    denuncias: Number(total),
    expirada: Number(total) >= LIMITE_DENUNCIAS,
  });
}
