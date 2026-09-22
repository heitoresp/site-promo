import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { uuid } from "@/lib/validation";
import { z } from "zod";

// PATCH /api/admin/usuarios/[id]/xp  { xp_bonus: number }
// Ajusta o bônus de XP manual do admin (xp_total = xp + xp_bonus).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;
  const parsed = z.object({ xp_bonus: z.number().int().min(-1_000_000).max(1_000_000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "xp_bonus inválido" }, { status: 400 });
  }
  const bonus = parsed.data.xp_bonus;

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("perfis")
    .update({ xp_bonus: Math.round(bonus) })
    .eq("user_id", id)
    .select("user_id, xp, xp_bonus, xp_total")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true, perfil: data });
}
