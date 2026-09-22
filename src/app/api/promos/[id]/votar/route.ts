import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { rateLimit, idDoCliente } from "@/lib/rate-limit";
import { uuid } from "@/lib/validation";
import { z } from "zod";

type Tipo = "quente" | "frio";
const TIPOS_VALIDOS = ["quente", "frio"] as const;

async function getContagens(promoId: string) {
  const supabase = createServiceRoleClient();
  const { data } = await supabase
    .from("votos")
    .select("tipo")
    .eq("promo_id", promoId);

  const contagens = { quente: 0, frio: 0 };
  for (const v of data ?? []) {
    if (v.tipo in contagens) contagens[v.tipo as Tipo]++;
  }
  return contagens;
}

// Lê a temperatura recalculada pelo trigger (desconto + votos)
async function getTemperatura(promoId: string): Promise<number | null> {
  const supabase = createServiceRoleClient();
  const { data } = await supabase
    .from("promos")
    .select("temperatura")
    .eq("id", promoId)
    .maybeSingle();
  return data?.temperatura ?? null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const promoId = parsedId.data;

  // Auth
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  // Rate limit: máx 20 votos por minuto por usuário
  const limite = await rateLimit(`votar:${idDoCliente(req, user.id)}`, 20, 60_000);
  if (limite) return limite;

  // Valida body
  const parsedBody = z.object({ tipo: z.enum(TIPOS_VALIDOS).nullable() }).safeParse(await req.json().catch(() => null));
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Tipo inválido" }, { status: 400 });
  }
  const tipo = parsedBody.data.tipo;

  const serviceClient = createServiceRoleClient();

  const { data: resultado, error } = await serviceClient.rpc("definir_voto", {
    p_user: user.id, p_promo: promoId, p_tipo: tipo as string,
  });
  if (error || !resultado?.[0]) {
    console.error("[votar]", error?.code);
    return NextResponse.json({ error: "Não foi possível registrar o voto" }, { status: 500 });
  }

  // O trigger no banco já recalculou a temperatura
  const contagens = { quente: Number(resultado[0].quente), frio: Number(resultado[0].frio) };
  const temperatura = await getTemperatura(promoId);

  return NextResponse.json({ voto: tipo, contagens, temperatura });
}

// Retorna contagens + voto do usuário logado (se houver) + temperatura atual
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsedId = uuid.safeParse((await params).id);
  if (!parsedId.success) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const promoId = parsedId.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const [contagens, temperatura, meuVotoRes] = await Promise.all([
    getContagens(promoId),
    getTemperatura(promoId),
    user
      ? createServiceRoleClient()
          .from("votos")
          .select("tipo")
          .eq("promo_id", promoId)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return NextResponse.json({
    contagens,
    temperatura,
    meuVoto: meuVotoRes.data?.tipo ?? null,
  });
}
