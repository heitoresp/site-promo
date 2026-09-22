"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
// createClient ainda usado para logout
import type { User } from "@supabase/supabase-js";
import type { Promo, Categoria, Loja, CreatePromoPayload, Badge } from "@/types/promo";
import type { PerfilAdmin } from "./page";
import { formatarPreco, tempoRelativo } from "@/lib/utils";
import { nivelDoXp } from "@/lib/gamificacao";
import {
  Plus, LogOut, Flame, Zap, TrendingUp, Bot,
  Trash2, Eye, EyeOff, ExternalLink, X, Check, Flag,
  Clock, CheckCircle, XCircle, User as UserIcon, Pencil,
  Trophy, Minus,
} from "lucide-react";

interface Props {
  user: User;
  promos: Promo[];
  pendentes: Promo[];
  categorias: Categoria[];
  lojas: Loja[];
  stats: { total: number; ativas: number; bot: number; cliques: number };
  perfis: PerfilAdmin[];
  catalogoBadges: Badge[];
  abaInicial: "promos" | "pendentes" | "usuarios";
  paginas: Record<"promos" | "pendentes" | "usuarios", { atual: number; total: number }>;
}

const FORM_VAZIO: CreatePromoPayload = {
  titulo:         "",
  descricao:      "",
  preco_original: undefined,
  preco_promo:    0,
  link_afiliado:  "",
  link_afiliado_manual: "",
  loja:           "outros",
  categoria:      "geral",
  cupom:          "",
  imagem_url:     "",
  origem:         "manual",
};

export function AdminDashboard({ user, promos: promosIniciais, pendentes: pendentesIniciais, categorias, lojas, stats, perfis: perfisIniciais, catalogoBadges, abaInicial, paginas }: Props) {
  const router   = useRouter();
  const [promos, setPromos]       = useState(promosIniciais);
  const [pendentes, setPendentes] = useState(pendentesIniciais);
  const [perfis, setPerfis]       = useState(perfisIniciais);
  const [aba, setAba]             = useState<"promos" | "pendentes" | "usuarios">(abaInicial);
  const [form, setForm]     = useState<CreatePromoPayload>(FORM_VAZIO);
  const [loading, setLoading] = useState(false);
  const [erro, setErro]       = useState("");
  const [sucesso, setSucesso] = useState("");
  const [modal, setModal]     = useState(false);

  // Estado do modal de edição
  const [editModal, setEditModal]   = useState(false);
  const [editPromo, setEditPromo]   = useState<Promo | null>(null);
  const [editForm,  setEditForm]    = useState<Partial<Promo>>({});
  const [editLoading, setEditLoading] = useState(false);
  const [editErro, setEditErro]     = useState("");

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === "preco_promo" || name === "preco_original"
        ? value === "" ? undefined : parseFloat(value)
        : value,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro("");
    setSucesso("");

    try {
      // Rota autenticada por sessão de admin (sem token exposto no client)
      const res = await fetch("/api/admin/promos/criar", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, origem: "manual" }),
      });

      const json = await res.json();

      if (!res.ok) {
        setErro(json.erro ?? "Erro ao criar promo.");
      } else {
        setSucesso("Promo criada com sucesso!");
        setPromos((prev) => [json.promo, ...prev]);
        setForm(FORM_VAZIO);
        setModal(false);
      }
    } catch {
      setErro("Erro de rede.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleAtivo(promo: Promo) {
    const res = await fetch(`/api/admin/promos/${promo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: !promo.ativo }),
    });

    if (res.ok) {
      setPromos((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, ativo: !p.ativo } : p))
      );
    }
  }

  async function aprovar(id: string) {
    const res = await fetch(`/api/admin/promos/${id}/aprovar`, { method: "POST" });
    if (res.ok) {
      const aprovada = pendentes.find(p => p.id === id);
      setPendentes(prev => prev.filter(p => p.id !== id));
      if (aprovada) setPromos(prev => [{ ...aprovada, status: "ativo", ativo: true }, ...prev]);
      setSucesso("Promo aprovada e publicada!");
    }
  }

  async function rejeitar(id: string) {
    const res = await fetch(`/api/admin/promos/${id}/rejeitar`, { method: "POST" });
    if (res.ok) {
      setPendentes(prev => prev.filter(p => p.id !== id));
      setSucesso("Promo rejeitada.");
    }
  }

  function abrirEditar(promo: Promo) {
    setEditPromo(promo);
    setEditForm({
      titulo:         promo.titulo,
      descricao:      promo.descricao ?? "",
      preco_promo:    promo.preco_promo,
      preco_original: promo.preco_original ?? undefined,
      cupom:          promo.cupom ?? "",
      imagem_url:     promo.imagem_url ?? "",
      loja:           promo.loja ?? "",
      categoria:      promo.categoria ?? "",
      link_afiliado:  promo.link_afiliado ?? "",
      link_afiliado_manual: promo.link_afiliado_manual ?? "",
      expira_em:      promo.expira_em ?? undefined,
    });
    setEditErro("");
    setEditModal(true);
  }

  async function salvarEdicao() {
    if (!editPromo) return;
    setEditLoading(true);
    setEditErro("");
    try {
      const res = await fetch(`/api/admin/promos/${editPromo.id}/editar`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        const d = await res.json();
        setEditErro(d.error ?? "Erro ao salvar.");
        return;
      }
      // Atualiza lista local
      const atualizada = { ...editPromo, ...editForm } as Promo;
      setPromos(prev => prev.map(p => p.id === editPromo.id ? atualizada : p));
      setPendentes(prev => prev.map(p => p.id === editPromo.id ? atualizada : p));
      setSucesso("Promo atualizada com sucesso!");
      setEditModal(false);
    } catch {
      setEditErro("Erro de rede.");
    } finally {
      setEditLoading(false);
    }
  }

  async function deletar(id: string) {
    if (!confirm("Deletar esta promo?")) return;

    const res = await fetch(`/api/admin/promos/${id}`, { method: "DELETE" });

    if (res.ok) {
      setPromos((prev) => prev.filter((p) => p.id !== id));
    } else {
      alert("Erro ao deletar. Tente novamente.");
    }
  }

  // ── Gamificação (admin) ──
  async function ajustarXp(userId: string, delta: number) {
    const perfil = perfis.find(p => p.user_id === userId);
    if (!perfil) return;
    const novoBonus = perfil.xp_bonus + delta;

    const res = await fetch(`/api/admin/usuarios/${userId}/xp`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ xp_bonus: novoBonus }),
    });
    if (res.ok) {
      const { perfil: atualizado } = await res.json();
      setPerfis(prev => prev.map(p => p.user_id === userId
        ? { ...p, xp_bonus: atualizado.xp_bonus, xp_total: atualizado.xp_total }
        : p));
    } else {
      alert("Erro ao ajustar XP.");
    }
  }

  async function toggleBadge(userId: string, slug: string, tem: boolean) {
    const url = `/api/admin/usuarios/${userId}/badges`;
    const res = tem
      ? await fetch(`${url}?slug=${encodeURIComponent(slug)}`, { method: "DELETE" })
      : await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ badge_slug: slug }),
        });
    if (res.ok) {
      setPerfis(prev => prev.map(p => p.user_id === userId
        ? { ...p, badges: tem ? p.badges.filter(b => b !== slug) : [...p.badges, slug] }
        : p));
    } else {
      alert("Erro ao atualizar conquista.");
    }
  }

  return (
    <div className="min-h-screen">
      {/* Header Admin */}
      <header className="sticky top-0 z-50 border-b border-white/5 backdrop-blur-xl bg-black/40">
        <div className="glow-line" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center">
              <Flame size={14} className="text-white" />
            </div>
            <span className="font-bold text-white">Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-500 hidden sm:block">{user.email}</span>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-all"
            >
              <LogOut size={14} />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 relative z-10">

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total",   value: stats.total,   icon: TrendingUp, color: "text-blue-400" },
            { label: "Ativas",  value: stats.ativas,  icon: Zap,        color: "text-green-400" },
            { label: "Via Bot", value: stats.bot,     icon: Bot,        color: "text-purple-400" },
            { label: "Cliques", value: stats.cliques, icon: Flame,      color: "text-brand-400" },
          ].map((stat) => (
            <div key={stat.label} className="glass-card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-500">{stat.label}</p>
                <stat.icon size={14} className={stat.color} />
              </div>
              <p className={`text-2xl font-extrabold mt-1 ${stat.color}`}>
                {stat.value.toLocaleString("pt-BR")}
              </p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/5 w-fit">
          <button
            onClick={() => setAba("promos")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
              aba === "promos"
                ? "bg-white/10 text-white"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            Promos Ativas
          </button>
          <button
            onClick={() => setAba("pendentes")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              aba === "pendentes"
                ? "bg-white/10 text-white"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            <Clock size={13} />
            Pendentes
            {pendentes.length > 0 && (
              <span className="min-w-[18px] h-[18px] rounded-full bg-yellow-500 text-black text-xs font-extrabold flex items-center justify-center">
                {pendentes.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setAba("usuarios")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
              aba === "usuarios"
                ? "bg-white/10 text-white"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            <Trophy size={13} />
            Usuários
          </button>
        </div>

        {sucesso && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-green-500/10 border border-green-500/25 text-green-400 text-sm">
            <Check size={16} />
            {sucesso}
          </div>
        )}

        {/* ── ABA PENDENTES ── */}
        {aba === "pendentes" && (
          <div className="space-y-3">
            {pendentes.length === 0 ? (
              <div className="glass-card p-10 text-center text-gray-600">
                <CheckCircle size={32} className="text-green-500/40 mx-auto mb-3" />
                Nenhuma promo aguardando aprovação
              </div>
            ) : (
              pendentes.map(promo => (
                <div key={promo.id} className="glass-card p-5 flex gap-4 items-start">
                  {/* Info */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-gray-100 line-clamp-2">{promo.titulo}</p>
                      <span className="shrink-0 text-xs text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Clock size={10} /> Pendente
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                      <span className="font-bold text-brand-400 text-sm">{formatarPreco(promo.preco_promo)}</span>
                      <span>{promo.loja}</span>
                      <span>{promo.categoria}</span>
                      <span className="flex items-center gap-1"><UserIcon size={10} /> Usuário</span>
                      <span>{tempoRelativo(promo.criado_em)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-gray-600 break-all">{promo.link_afiliado}</span>
                      <a href={promo.link_afiliado} target="_blank" rel="noopener noreferrer"
                        className="shrink-0 text-brand-400 hover:text-brand-300">
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                  {/* Ações */}
                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      onClick={() => aprovar(promo.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500/15 border border-green-500/30 text-green-400 hover:bg-green-500/25 text-sm font-bold transition-all"
                    >
                      <CheckCircle size={14} /> Aprovar
                    </button>
                    <button
                      onClick={() => abrirEditar(promo)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-sm font-bold transition-all"
                    >
                      <Pencil size={14} /> Editar
                    </button>
                    <button
                      onClick={() => rejeitar(promo.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 text-sm font-bold transition-all"
                    >
                      <XCircle size={14} /> Rejeitar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── ABA USUÁRIOS (gamificação) ── */}
        {aba === "usuarios" && (
          <div className="space-y-3">
            {perfis.length === 0 ? (
              <div className="glass-card p-10 text-center text-gray-600">
                <Trophy size={32} className="text-gray-600 mx-auto mb-3" />
                Nenhum usuário cadastrado ainda
              </div>
            ) : (
              perfis.map((p) => {
                const { nivel } = nivelDoXp(p.xp_total);
                const nome = p.nome ?? "Caçador";
                return (
                  <div key={p.user_id} className="glass-card p-5 space-y-4">
                    {/* Cabeçalho do usuário */}
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-brand-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {nome.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <a href={`/usuario/${p.user_id}`} target="_blank" rel="noopener noreferrer"
                          className="font-semibold text-gray-100 hover:text-brand-400 transition-colors truncate block">
                          {nome}
                        </a>
                        <p className={`text-xs font-medium ${nivel.cor}`}>{nivel.emoji} {nivel.nome}</p>
                      </div>
                      {/* Controle de XP */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right mr-1">
                          <p className="text-lg font-extrabold text-amber-400 tabular-nums leading-none">{p.xp_total}</p>
                          <p className="text-[10px] text-gray-600">XP{p.xp_bonus !== 0 ? ` (bônus ${p.xp_bonus > 0 ? "+" : ""}${p.xp_bonus})` : ""}</p>
                        </div>
                        <button onClick={() => ajustarXp(p.user_id, -10)} title="-10 XP"
                          className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 flex items-center justify-center">
                          <Minus size={13} />
                        </button>
                        <button onClick={() => ajustarXp(p.user_id, 10)} title="+10 XP"
                          className="w-7 h-7 rounded-lg bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/20 flex items-center justify-center">
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Conquistas (toggle) */}
                    <div className="flex flex-wrap gap-1.5">
                      {catalogoBadges.map((b) => {
                        const tem = p.badges.includes(b.slug);
                        return (
                          <button
                            key={b.slug}
                            onClick={() => toggleBadge(p.user_id, b.slug, tem)}
                            title={b.descricao + (tem ? " (clique para remover)" : " (clique para conceder)")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs border transition-all ${
                              tem
                                ? "border-white/20 bg-white/10 text-white"
                                : "border-white/5 bg-transparent text-gray-600 hover:text-gray-400 hover:border-white/10"
                            }`}
                          >
                            <span className={tem ? "" : "grayscale opacity-60"}>{b.emoji}</span>
                            {b.nome}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ── ABA PROMOS ATIVAS ── */}
        {aba === "promos" && (
        <>
        {/* Botão Nova Promo */}
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-white text-lg">Promoções Ativas</h2>
          <button
            onClick={() => { setModal(true); setErro(""); setSucesso(""); }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition-all"
          >
            <Plus size={16} />
            Nova Promo
          </button>
        </div>

        {/* Tabela de promos */}
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-gray-500 text-xs uppercase tracking-wide">
                  <th className="px-4 py-3">Título</th>
                  <th className="px-4 py-3">Preço</th>
                  <th className="px-4 py-3">Loja</th>
                  <th className="px-4 py-3 hidden md:table-cell">Origem</th>
                  <th className="px-4 py-3 hidden md:table-cell">Cliques</th>
                  <th className="px-4 py-3 hidden md:table-cell">Denúncias</th>
                  <th className="px-4 py-3 hidden lg:table-cell">Criado</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {promos.map((promo) => (
                  <tr
                    key={promo.id}
                    className={`transition-colors hover:bg-white/2 ${
                      !promo.ativo ? "opacity-40" : ""
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-200 line-clamp-1 max-w-xs">
                        {promo.titulo}
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5">{promo.categoria}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-brand-400">
                      {formatarPreco(promo.preco_promo)}
                    </td>
                    <td className="px-4 py-3 text-gray-400">{promo.loja}</td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${
                          promo.origem === "whatsapp_bot"
                            ? "bg-purple-500/15 text-purple-400"
                            : "bg-blue-500/15 text-blue-400"
                        }`}
                      >
                        {promo.origem === "whatsapp_bot" ? <Bot size={10} /> : null}
                        {promo.origem === "whatsapp_bot" ? "Bot" : "Manual"}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-gray-400">
                      {promo.cliques}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {(promo.denuncias ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                          <Flag size={12} />
                          {promo.denuncias}
                        </span>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-gray-500 text-xs">
                      {tempoRelativo(promo.criado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <a
                          href={`/promo/${promo.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all"
                          title="Ver no site"
                        >
                          <ExternalLink size={14} />
                        </a>
                        <button
                          onClick={() => toggleAtivo(promo)}
                          className={`p-1.5 rounded-lg transition-all ${
                            promo.ativo
                              ? "text-green-400 hover:bg-green-500/10"
                              : "text-gray-600 hover:bg-white/5"
                          }`}
                          title={promo.ativo ? "Desativar" : "Ativar"}
                        >
                          {promo.ativo ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          onClick={() => abrirEditar(promo)}
                          className="p-1.5 rounded-lg text-gray-600 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
                          title="Editar"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => deletar(promo.id)}
                          className="p-1.5 rounded-lg text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-all"
                          title="Deletar"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {promos.length === 0 && (
              <div className="text-center py-12 text-gray-600">
                Nenhuma promo ainda. Crie a primeira!
              </div>
            )}
          </div>
        </div>
        </>
        )}
      </main>

      {paginas[aba].total > 1 && (
        <nav aria-label="Paginação do painel" className="max-w-7xl mx-auto px-4 pb-8 flex justify-center items-center gap-3">
          <button disabled={paginas[aba].atual <= 1} onClick={() => router.push(`/admin?aba=${aba}&${aba}_page=${paginas[aba].atual - 1}`)}
            className="px-4 py-2 rounded-xl border border-white/10 text-sm disabled:opacity-40">Anterior</button>
          <span className="text-sm text-gray-400">Página {paginas[aba].atual} de {paginas[aba].total}</span>
          <button disabled={paginas[aba].atual >= paginas[aba].total} onClick={() => router.push(`/admin?aba=${aba}&${aba}_page=${paginas[aba].atual + 1}`)}
            className="px-4 py-2 rounded-xl border border-white/10 text-sm disabled:opacity-40">Próxima</button>
        </nav>
      )}

      {/* Modal de edição */}
      {editModal && editPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="glass-card w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-white/5">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Pencil size={16} className="text-blue-400" />
                Editar Promo
              </h3>
              <button onClick={() => setEditModal(false)} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {/* Título */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">Título *</label>
                <input value={editForm.titulo ?? ""} onChange={e => setEditForm(p => ({ ...p, titulo: e.target.value }))}
                  className="search-input w-full" placeholder="Título do produto" />
              </div>
              {/* Preços */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Preço Promo (R$) *</label>
                  <input type="number" step="0.01" min="0"
                    value={editForm.preco_promo ?? ""}
                    onChange={e => setEditForm(p => ({ ...p, preco_promo: parseFloat(e.target.value) || 0 }))}
                    className="search-input w-full" placeholder="199.90" />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Preço Original (R$)</label>
                  <input type="number" step="0.01" min="0"
                    value={editForm.preco_original ?? ""}
                    onChange={e => setEditForm(p => ({ ...p, preco_original: e.target.value ? parseFloat(e.target.value) : undefined }))}
                    className="search-input w-full" placeholder="399.90" />
                </div>
              </div>
              {/* Link */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">Link do produto</label>
                <input type="url" value={editForm.link_afiliado ?? ""}
                  onChange={e => setEditForm(p => ({ ...p, link_afiliado: e.target.value }))}
                  className="search-input w-full" placeholder="https://..." />
              </div>
              {/* Link de afiliado manual (meli.la / shope.ee / link de rastreio) */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Link de afiliado <span className="text-gray-600 font-normal normal-case">(opcional — ex: meli.la do ML ou shope.ee da Shopee)</span>
                </label>
                <input type="url" value={editForm.link_afiliado_manual ?? ""}
                  onChange={e => setEditForm(p => ({ ...p, link_afiliado_manual: e.target.value }))}
                  className="search-input w-full" placeholder="https://meli.la/... ou https://shope.ee/..." />
                <p className="text-[11px] text-gray-600 mt-1">Se preenchido, é pra cá que o botão &quot;Pegar Promo&quot; manda.</p>
              </div>
              {/* Imagem */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">URL da Imagem</label>
                <input type="url" value={editForm.imagem_url ?? ""}
                  onChange={e => setEditForm(p => ({ ...p, imagem_url: e.target.value }))}
                  className="search-input w-full" placeholder="https://..." />
              </div>
              {/* Loja e Categoria */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Loja</label>
                  <select value={editForm.loja ?? ""} onChange={e => setEditForm(p => ({ ...p, loja: e.target.value }))} className="search-input w-full">
                    {lojas.map(l => <option key={l.slug} value={l.slug}>{l.nome}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Categoria</label>
                  <select value={editForm.categoria ?? ""} onChange={e => setEditForm(p => ({ ...p, categoria: e.target.value }))} className="search-input w-full">
                    {categorias.map(c => <option key={c.slug} value={c.slug}>{c.icone} {c.nome}</option>)}
                  </select>
                </div>
              </div>
              {/* Cupom + Expiração */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Cupom</label>
                  <input value={editForm.cupom ?? ""}
                    onChange={e => setEditForm(p => ({ ...p, cupom: e.target.value }))}
                    className="search-input w-full font-mono uppercase" placeholder="PROMO10" />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Expira em</label>
                  <input
                    type="datetime-local"
                    value={editForm.expira_em ? editForm.expira_em.slice(0, 16) : ""}
                    onChange={e => setEditForm(p => ({ ...p, expira_em: e.target.value ? new Date(e.target.value).toISOString() : undefined }))}
                    className="search-input w-full text-sm" />
                </div>
              </div>
              {/* Descrição */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">Descrição</label>
                <textarea rows={2} value={editForm.descricao ?? ""}
                  onChange={e => setEditForm(p => ({ ...p, descricao: e.target.value }))}
                  className="search-input w-full resize-none" placeholder="Detalhes da promo..." />
              </div>

              {editErro && (
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{editErro}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEditModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-white/10 text-sm text-gray-400 hover:text-white hover:border-white/20 transition-all">
                  Cancelar
                </button>
                <button onClick={salvarEdicao} disabled={editLoading}
                  className="flex-1 btn-promo flex items-center justify-center gap-2">
                  {editLoading
                    ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    : <><Check size={15} /> Salvar</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de criação */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="glass-card w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-white/5">
              <h3 className="font-bold text-white">Nova Promoção</h3>
              <button
                onClick={() => setModal(false)}
                className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Título */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Título *
                </label>
                <input
                  name="titulo"
                  value={form.titulo}
                  onChange={handleChange}
                  required
                  placeholder="Ex: Fone Sony WH-1000XM5 Bluetooth"
                  className="search-input w-full"
                />
              </div>

              {/* Preços */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">
                    Preço Promo (R$) *
                  </label>
                  <input
                    name="preco_promo"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.preco_promo || ""}
                    onChange={handleChange}
                    required
                    placeholder="199.90"
                    className="search-input w-full"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">
                    Preço Original (R$)
                  </label>
                  <input
                    name="preco_original"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.preco_original ?? ""}
                    onChange={handleChange}
                    placeholder="399.90"
                    className="search-input w-full"
                  />
                </div>
              </div>

              {/* Link */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Link do produto *
                </label>
                <input
                  name="link_afiliado"
                  type="url"
                  value={form.link_afiliado}
                  onChange={handleChange}
                  required
                  placeholder="https://www.amazon.com.br/..."
                  className="search-input w-full"
                />
              </div>

              {/* Link de afiliado manual (meli.la / shope.ee / link de rastreio) */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Link de afiliado{" "}
                  <span className="text-gray-600 font-normal normal-case">(opcional — ex: meli.la do ML ou shope.ee da Shopee)</span>
                </label>
                <input
                  name="link_afiliado_manual"
                  type="url"
                  value={form.link_afiliado_manual ?? ""}
                  onChange={handleChange}
                  placeholder="https://meli.la/... ou https://shope.ee/..."
                  className="search-input w-full"
                />
                <p className="text-[11px] text-gray-600 mt-1">Se preenchido, é pra cá que o botão &quot;Pegar Promo&quot; manda.</p>
              </div>

              {/* Imagem */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  URL da Imagem
                </label>
                <input
                  name="imagem_url"
                  type="url"
                  value={form.imagem_url ?? ""}
                  onChange={handleChange}
                  placeholder="https://..."
                  className="search-input w-full"
                />
              </div>

              {/* Loja e Categoria */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Loja</label>
                  <select
                    name="loja"
                    value={form.loja}
                    onChange={handleChange}
                    className="search-input w-full"
                  >
                    {lojas.map((l) => (
                      <option key={l.slug} value={l.slug}>{l.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">
                    Categoria
                  </label>
                  <select
                    name="categoria"
                    value={form.categoria}
                    onChange={handleChange}
                    className="search-input w-full"
                  >
                    {categorias.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.icone} {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cupom */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Cupom (opcional)
                </label>
                <input
                  name="cupom"
                  value={form.cupom ?? ""}
                  onChange={handleChange}
                  placeholder="PROMO10"
                  className="search-input w-full font-mono uppercase"
                />
              </div>

              {/* Descrição */}
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">
                  Descrição (opcional)
                </label>
                <textarea
                  name="descricao"
                  value={form.descricao ?? ""}
                  onChange={handleChange}
                  rows={2}
                  placeholder="Detalhes da promoção..."
                  className="search-input w-full resize-none"
                />
              </div>

              {erro && (
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  {erro}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-white/10 text-sm text-gray-400 hover:text-white hover:border-white/20 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 btn-promo"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    "Publicar Promo"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
