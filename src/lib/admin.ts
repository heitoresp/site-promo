import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export function isAdmin(email: string | undefined): boolean {
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",")
    .map((value) => value.trim().toLowerCase()).filter(Boolean);
  return !!email && admins.includes(email.toLowerCase());
}

// Toda operação administrativa deve verificar a sessão E a autorização.
export async function requireAdmin() {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) {
    return { user: null, response: NextResponse.json({ error: "Faça login.", erro: "Faça login." }, { status: 401 }) };
  }
  if (!isAdmin(user.email)) {
    return { user: null, response: NextResponse.json({ error: "Acesso restrito.", erro: "Acesso restrito." }, { status: 403 }) };
  }
  return { user, response: null };
}
