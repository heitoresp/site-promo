import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { uuid } from "@/lib/validation";
import { z } from "zod";

// DELETE /api/admin/promos/[id] — deleta uma promo
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const id = parsedId.data;
  const supabase = createServiceRoleClient();
  const { error } = await supabase.from("promos").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ erro: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

// PATCH /api/admin/promos/[id] — alterna ativo/inativo
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ erro: "ID inválido." }, { status: 400 });
  const id = parsedId.data;
  const parsedBody = z.object({ ativo: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsedBody.success) return NextResponse.json({ erro: "Campo ativo inválido." }, { status: 400 });
  const supabase = createServiceRoleClient();

  const { data, error } = await supabase
    .from("promos")
    .update({ ativo: parsedBody.data.ativo, status: parsedBody.data.ativo ? "ativo" : "rejeitado" })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ erro: error.message }, { status: 500 });
  }

  return NextResponse.json({ promo: data });
}
