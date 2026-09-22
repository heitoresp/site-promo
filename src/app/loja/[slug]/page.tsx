import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { PromoFeedRealtime } from "@/components/PromoFeedRealtime";
import { CAMPOS_CARD } from "@/lib/promo-campos";
import type { Loja, Promo } from "@/types/promo";
import { Pagination } from "@/components/Pagination";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ pagina?: string }>;
}

async function getLoja(slug: string): Promise<Loja | null> {
  const supabase = createServiceRoleClient();
  const { data } = await supabase
    .from("lojas")
    .select("*")
    .eq("slug", slug)
    .single();
  return data as Loja | null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const loja = await getLoja(slug);
  if (!loja) return { title: "Loja não encontrada" };

  return {
    title: `Promos ${loja.nome} — Melhores Ofertas`,
    description: `Melhores promoções e descontos da ${loja.nome}. Atualizadas diariamente.`,
    alternates: { canonical: `/loja/${slug}` },
  };
}

export default async function LojaPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const pagina = Math.max(1, Number((await searchParams)?.pagina ?? 1) || 1);
  const inicio = (pagina - 1) * 24;
  const supabase = createServiceRoleClient();

  const [lojaData, promosData] = await Promise.all([
    getLoja(slug),
    supabase
      .from("promos")
      .select(CAMPOS_CARD, { count: "exact" })
      .eq("ativo", true)
      .eq("status", "ativo")
      .eq("loja", slug)
      .or("expira_em.is.null,expira_em.gt." + new Date().toISOString())
      .order("criado_em", { ascending: false })
      .range(inicio, inicio + 23),
  ]);

  if (!lojaData) notFound();

  const promos = (promosData.data ?? []) as Promo[];
  const total = promosData.count ?? 0;

  return (
    <div className="min-h-screen">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 relative z-10">
        <div className="flex items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-xl border border-white/10"
            style={{ backgroundColor: `${lojaData.cor_primaria}20` }}
          >
            🛒
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white">{lojaData.nome}</h1>
            <p className="text-sm text-gray-500">
              {total} {total === 1 ? "promoção ativa" : "promoções ativas"}
            </p>
          </div>
        </div>

        <PromoFeedRealtime promosIniciais={promos} />
        <Pagination atual={pagina} total={Math.max(1, Math.ceil(total / 24))} />
      </main>
    </div>
  );
}
