import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { uuid } from "@/lib/validation";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;

  const { error } = await createServiceRoleClient()
    .from("promos")
    .update({ status: "rejeitado", ativo: false })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
