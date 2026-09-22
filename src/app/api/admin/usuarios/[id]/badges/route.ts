import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { uuid } from "@/lib/validation";
import { z } from "zod";

const badgeSlug = z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/);

// POST /api/admin/usuarios/[id]/badges   { badge_slug }  → concede
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;
  const parsed = z.object({ badge_slug: badgeSlug }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "badge_slug inválido" }, { status: 400 });
  const slug = parsed.data.badge_slug;

  const service = createServiceRoleClient();
  const { error } = await service
    .from("usuario_badges")
    .upsert({ user_id: id, badge_slug: slug }, { onConflict: "user_id,badge_slug" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/admin/usuarios/[id]/badges?slug=...  → remove
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const id = parsedId.data;
  const parsedSlug = badgeSlug.safeParse(req.nextUrl.searchParams.get("slug"));
  if (!parsedSlug.success) return NextResponse.json({ error: "slug inválido" }, { status: 400 });
  const slug = parsedSlug.data;

  const service = createServiceRoleClient();
  const { error } = await service
    .from("usuario_badges")
    .delete()
    .eq("user_id", id)
    .eq("badge_slug", slug);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
