import { redirect } from "next/navigation";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { AdminDashboard } from "./AdminDashboard";
import type { Promo, Categoria, Loja, Badge } from "@/types/promo";
import { isAdmin } from "@/lib/admin";

// Perfil com badges para o painel admin
export interface PerfilAdmin {
  user_id: string;
  nome: string | null;
  avatar_url: string | null;
  xp: number;
  xp_bonus: number;
  xp_total: number;
  badges: string[]; // slugs concedidos
}

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ aba?: string; promos_page?: string; pendentes_page?: string; usuarios_page?: string }>;
}) {
  const queryParams = await searchParams;
  const pagina = (valor?: string) => Math.max(1, Number(valor ?? 1) || 1);
  const paginas = {
    promos: pagina(queryParams.promos_page), pendentes: pagina(queryParams.pendentes_page),
    usuarios: pagina(queryParams.usuarios_page),
  };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin/login");
  if (!isAdmin(user.email)) redirect("/");

  const service = createServiceRoleClient();

  const [promosData, pendentesData, categoriasData, lojasData, statsData, perfisData, badgesData] = await Promise.all([
    service
      .from("promos")
      .select("*", { count: "exact" })
      .neq("status", "pendente")
      .order("criado_em", { ascending: false })
      .range((paginas.promos - 1) * 50, paginas.promos * 50 - 1),
    service
      .from("promos")
      .select("*", { count: "exact" })
      .eq("status", "pendente")
      .order("criado_em", { ascending: false })
      .range((paginas.pendentes - 1) * 50, paginas.pendentes * 50 - 1),
    service.from("categorias").select("*").order("ordem"),
    service.from("lojas").select("*").order("ordem"),
    service.rpc("estatisticas_admin"),
    service.from("perfis").select("user_id, nome, avatar_url, xp, xp_bonus, xp_total", { count: "exact" })
      .order("xp_total", { ascending: false }).range((paginas.usuarios - 1) * 50, paginas.usuarios * 50 - 1),
    service.from("badges").select("*").order("ordem"),
  ]);

  const promos     = (promosData.data     ?? []) as Promo[];
  const pendentes  = (pendentesData.data  ?? []) as Promo[];
  const categorias = (categoriasData.data ?? []) as Categoria[];
  const lojas      = (lojasData.data      ?? []) as Loja[];
  const catalogoBadges = (badgesData.data ?? []) as Badge[];
  const perfilIds = (perfisData.data ?? []).map((p) => p.user_id);
  const { data: ubData } = perfilIds.length
    ? await service.from("usuario_badges").select("user_id, badge_slug").in("user_id", perfilIds)
    : { data: [] };

  // Monta perfis com a lista de badges de cada um
  const badgesPorUser: Record<string, string[]> = {};
  for (const ub of ubData ?? []) {
    (badgesPorUser[ub.user_id] ??= []).push(ub.badge_slug);
  }
  const perfis: PerfilAdmin[] = (perfisData.data ?? []).map((p) => ({
    user_id: p.user_id,
    nome: p.nome,
    avatar_url: p.avatar_url,
    xp: p.xp,
    xp_bonus: p.xp_bonus,
    xp_total: p.xp_total ?? 0,
    badges: badgesPorUser[p.user_id] ?? [],
  }));

  const statsRow = statsData.data?.[0];
  const stats = {
    total: Number(statsRow?.total ?? 0), ativas: Number(statsRow?.ativas ?? 0),
    bot: Number(statsRow?.bot ?? 0), cliques: Number(statsRow?.cliques ?? 0),
  };

  return (
    <AdminDashboard
      user={user}
      promos={promos}
      pendentes={pendentes}
      categorias={categorias}
      lojas={lojas}
      stats={stats}
      perfis={perfis}
      catalogoBadges={catalogoBadges}
      abaInicial={queryParams.aba === "pendentes" || queryParams.aba === "usuarios" ? queryParams.aba : "promos"}
      paginas={{
        promos: { atual: paginas.promos, total: Math.max(1, Math.ceil((promosData.count ?? 0) / 50)) },
        pendentes: { atual: paginas.pendentes, total: Math.max(1, Math.ceil((pendentesData.count ?? 0) / 50)) },
        usuarios: { atual: paginas.usuarios, total: Math.max(1, Math.ceil((perfisData.count ?? 0) / 50)) },
      }}
    />
  );
}
