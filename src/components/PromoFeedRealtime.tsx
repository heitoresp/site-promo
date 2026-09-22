"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PromoCard } from "./PromoCard";
import { EngajamentoProvider } from "./EngajamentoProvider";
import type { Promo } from "@/types/promo";
import { Sparkles } from "lucide-react";

interface PromoFeedRealtimeProps {
  promosIniciais: Promo[];
  categoria?: string;
}

export function PromoFeedRealtime({ promosIniciais, categoria }: PromoFeedRealtimeProps) {
  const router = useRouter();
  const [novaPromo, setNovaPromo] = useState(false);

  // Sincroniza quando o filtro de categoria muda (navegação client-side)
  useEffect(() => {
    setNovaPromo(false);
  }, [promosIniciais]);

  useEffect(() => {
    const supabase = createClient();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel("promos-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "promos",
        },
        () => {
          setNovaPromo(true);
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => router.refresh(), 250);
        }
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [categoria, router]);

  return (
    <div>
      {/* Toast de nova promo */}
      {novaPromo && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl bg-brand-600 text-white text-sm font-semibold shadow-glow-orange animate-slide-up cursor-pointer"
          onClick={() => {
            setNovaPromo(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <Sparkles size={16} />
          Nova promo chegando! ↑
        </div>
      )}

      {/* Grid de promos — Provider faz 1 fetch de engajamento em lote */}
      <EngajamentoProvider>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {promosIniciais.map((promo) => (
            <PromoCard key={promo.id} promo={promo} />
          ))}
        </div>
      </EngajamentoProvider>

      {promosIniciais.length === 0 && (
        <div className="text-center py-24 text-gray-500">
          <p className="text-5xl mb-4">🔍</p>
          <p className="text-lg font-medium text-gray-400">Nenhuma promo encontrada</p>
          <p className="text-sm mt-1">Tente ajustar os filtros ou volte mais tarde</p>
        </div>
      )}
    </div>
  );
}
