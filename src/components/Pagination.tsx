import Link from "next/link";

export function Pagination({ atual, total, params = {} }: {
  atual: number; total: number; params?: Record<string, string | undefined>;
}) {
  if (total <= 1) return null;
  const href = (pagina: number) => {
    const q = new URLSearchParams();
    for (const [chave, valor] of Object.entries(params)) if (valor && chave !== "pagina") q.set(chave, valor);
    if (pagina > 1) q.set("pagina", String(pagina));
    return `?${q.toString()}`;
  };
  return (
    <nav aria-label="Paginação" className="flex items-center justify-center gap-3 pt-3">
      <Link aria-disabled={atual <= 1} href={atual > 1 ? href(atual - 1) : href(1)}
        className={`px-4 py-2 rounded-xl border text-sm ${atual <= 1 ? "pointer-events-none opacity-40 border-white/5" : "border-white/10 hover:border-brand-500/50"}`}>
        Anterior
      </Link>
      <span className="text-sm text-gray-400">Página {atual} de {total}</span>
      <Link aria-disabled={atual >= total} href={atual < total ? href(atual + 1) : href(total)}
        className={`px-4 py-2 rounded-xl border text-sm ${atual >= total ? "pointer-events-none opacity-40 border-white/5" : "border-white/10 hover:border-brand-500/50"}`}>
        Próxima
      </Link>
    </nav>
  );
}
