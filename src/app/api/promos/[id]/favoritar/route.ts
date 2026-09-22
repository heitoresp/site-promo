import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import { z } from "zod";

// GET /api/promos/[id]/favoritar — o usuário logado salvou esta promo?
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ favoritado: false }, { status: 400 });
  const promoId = parsedId.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ favoritado: false });

  const { data } = await createServiceRoleClient()
    .from("favoritos")
    .select("promo_id")
    .eq("promo_id", promoId)
    .eq("user_id", user.id)
    .maybeSingle();

  return NextResponse.json({ favoritado: !!data });
}

// POST /api/promos/[id]/favoritar — alterna (salva / remove)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const promoId = parsedId.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Faça login para salvar promos" }, { status: 401 });
  }

  const parsed = z.object({ salvo: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
  const { data, error } = await createServiceRoleClient().rpc("definir_favorito", {
    p_user: user.id, p_promo: promoId, p_salvo: parsed.data.salvo,
  });

  if (error) {
    console.error("[favoritar]", error.code);
    return NextResponse.json({ error: "Não foi possível atualizar a promoção salva" }, { status: 500 });
  }
  return NextResponse.json({ favoritado: !!data });
}
