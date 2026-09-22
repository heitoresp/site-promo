import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { z } from "zod";
import { uuid } from "@/lib/validation";
import { rateLimit, idDoCliente } from "@/lib/rate-limit";

// GET /api/alertas — palavras-chave do usuário
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ alertas: [] });

  const { data } = await createServiceRoleClient()
    .from("alertas_keyword")
    .select("id, termo, criado_em")
    .eq("user_id", user.id)
    .order("criado_em", { ascending: false });

  return NextResponse.json({ alertas: data ?? [] });
}

// POST /api/alertas  { termo } — adiciona uma palavra-chave
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Faça login" }, { status: 401 });
  const limite = await rateLimit(`alerta:${idDoCliente(req, user.id)}`, 20, 60_000);
  if (limite) return limite;

  const parsed = z.object({ termo: z.string().trim().min(2).max(60) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Digite ao menos 2 letras" }, { status: 400 });
  }
  const termo = parsed.data.termo;

  const { data, error } = await createServiceRoleClient()
    .from("alertas_keyword")
    .upsert({ user_id: user.id, termo }, { onConflict: "user_id,termo" })
    .select("id, termo, criado_em")
    .single();

  if (error?.code === "23505") return NextResponse.json({ error: "Esse alerta já existe" }, { status: 409 });
  if (error) {
    console.error("[alertas]", error.code);
    return NextResponse.json({ error: error.code === "P0001" ? "Limite de 20 alertas atingido" : "Erro ao criar alerta" }, { status: 500 });
  }
  return NextResponse.json({ alerta: data }, { status: 201 });
}

// DELETE /api/alertas?id=...
export async function DELETE(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Faça login" }, { status: 401 });

  const parsedId = uuid.safeParse(req.nextUrl.searchParams.get("id"));
  if (!parsedId.success) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const id = parsedId.data;

  const { error } = await createServiceRoleClient()
    .from("alertas_keyword")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) { console.error("[alertas:delete]", error.code); return NextResponse.json({ error: "Erro ao remover alerta" }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
