import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { transformarLinkAfiliado, nomeDaLoja } from "@/lib/afiliados";
import { calcularTemperatura } from "@/lib/temperatura";
import { detectarCategoria } from "@/lib/categoria";
import { rateLimit, idDoCliente } from "@/lib/rate-limit";
import { createPromoInput } from "@/lib/validation";
import { slugDaLoja } from "@/lib/lojas";

export async function POST(req: NextRequest) {
  // Verifica autenticação
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Faça login para enviar uma promo" }, { status: 401 });
  }

  // Rate limit: máx 10 submissões por hora por usuário
  const limite = await rateLimit(`submeter:${idDoCliente(req, user.id)}`, 10, 3_600_000);
  if (limite) return limite;

  const raw = await req.json().catch(() => null);
  const parsed = createPromoInput.safeParse(raw ? { ...raw, link_afiliado: raw.link, origem: "manual" } : null);
  if (!parsed.success) return NextResponse.json(
    { error: "Dados inválidos", detalhes: parsed.error.flatten().fieldErrors }, { status: 422 }
  );
  const body = parsed.data;
  const link = body.link_afiliado;

  // Transforma o link em link de afiliado
  const linkAfiliado = await transformarLinkAfiliado(link);

  // Detecta loja e categoria automaticamente se não informados
  const loja      = slugDaLoja(body.loja ?? nomeDaLoja(link));
  const categoria = body.categoria || detectarCategoria(body.titulo);

  // Calcula temperatura inicial
  const temperatura = await calcularTemperatura(body.titulo, body.preco_promo, body.preco_original ?? null);

  const serviceClient = createServiceRoleClient();
  const { data, error } = await serviceClient
    .from("promos")
    .insert({
      titulo:        body.titulo,
      descricao:     body.descricao,
      preco_promo:   body.preco_promo,
      preco_original: body.preco_original,
      link_afiliado: linkAfiliado,
      loja,
      categoria,
      cupom:         body.cupom,
      imagem_url:    body.imagem_url,
      expira_em:     body.expira_em,
      origem:        "manual",
      temperatura,
      status:        "pendente",   // Aguarda aprovação do admin
      ativo:         false,        // Não aparece no feed ainda
      enviado_por:   user.id,
      cliques:       0,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[Submeter promo]", error);
    return NextResponse.json({ error: "Não foi possível enviar a promoção" }, { status: 500 });
  }

  return NextResponse.json({ id: data.id, linkAfiliado }, { status: 201 });
}
