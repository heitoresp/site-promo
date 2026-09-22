export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      alertas_keyword: {
        Row: {
          criado_em: string
          id: string
          termo: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          id?: string
          termo: string
          user_id: string
        }
        Update: {
          criado_em?: string
          id?: string
          termo?: string
          user_id?: string
        }
        Relationships: []
      }
      badges: {
        Row: {
          cor: string
          descricao: string
          emoji: string
          nome: string
          ordem: number
          slug: string
        }
        Insert: {
          cor?: string
          descricao: string
          emoji?: string
          nome: string
          ordem?: number
          slug: string
        }
        Update: {
          cor?: string
          descricao?: string
          emoji?: string
          nome?: string
          ordem?: number
          slug?: string
        }
        Relationships: []
      }
      categorias: {
        Row: {
          icone: string | null
          nome: string
          ordem: number | null
          slug: string
        }
        Insert: {
          icone?: string | null
          nome: string
          ordem?: number | null
          slug: string
        }
        Update: {
          icone?: string | null
          nome?: string
          ordem?: number | null
          slug?: string
        }
        Relationships: []
      }
      comentarios: {
        Row: {
          ativo: boolean | null
          conteudo: string
          criado_em: string | null
          id: string
          promo_id: string
          user_avatar: string | null
          user_id: string
          user_nome: string
        }
        Insert: {
          ativo?: boolean | null
          conteudo: string
          criado_em?: string | null
          id?: string
          promo_id: string
          user_avatar?: string | null
          user_id: string
          user_nome: string
        }
        Update: {
          ativo?: boolean | null
          conteudo?: string
          criado_em?: string | null
          id?: string
          promo_id?: string
          user_avatar?: string | null
          user_id?: string
          user_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "comentarios_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comentarios_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
      denuncias: {
        Row: {
          criado_em: string | null
          id: string
          promo_id: string
          user_id: string
        }
        Insert: {
          criado_em?: string | null
          id?: string
          promo_id: string
          user_id: string
        }
        Update: {
          criado_em?: string | null
          id?: string
          promo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "denuncias_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denuncias_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
      favoritos: {
        Row: {
          criado_em: string
          promo_id: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          promo_id: string
          user_id: string
        }
        Update: {
          criado_em?: string
          promo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favoritos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favoritos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_precos: {
        Row: {
          id: string
          preco_original: number | null
          preco_promo: number
          promo_id: string
          registrado_em: string
        }
        Insert: {
          id?: string
          preco_original?: number | null
          preco_promo: number
          promo_id: string
          registrado_em?: string
        }
        Update: {
          id?: string
          preco_original?: number | null
          preco_promo?: number
          promo_id?: string
          registrado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_precos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_precos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
      lojas: {
        Row: {
          cor_primaria: string | null
          logo_url: string | null
          nome: string
          ordem: number | null
          slug: string
        }
        Insert: {
          cor_primaria?: string | null
          logo_url?: string | null
          nome: string
          ordem?: number | null
          slug: string
        }
        Update: {
          cor_primaria?: string | null
          logo_url?: string | null
          nome?: string
          ordem?: number | null
          slug?: string
        }
        Relationships: []
      }
      notificacoes: {
        Row: {
          corpo: string | null
          criado_em: string
          id: string
          lida: boolean
          promo_id: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        Insert: {
          corpo?: string | null
          criado_em?: string
          id?: string
          lida?: boolean
          promo_id?: string | null
          tipo?: string
          titulo: string
          user_id: string
        }
        Update: {
          corpo?: string | null
          criado_em?: string
          id?: string
          lida?: boolean
          promo_id?: string | null
          tipo?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
      perfis: {
        Row: {
          avatar_url: string | null
          criado_em: string
          nome: string | null
          user_id: string
          xp: number
          xp_bonus: number
          xp_total: number | null
        }
        Insert: {
          avatar_url?: string | null
          criado_em?: string
          nome?: string | null
          user_id: string
          xp?: number
          xp_bonus?: number
          xp_total?: number | null
        }
        Update: {
          avatar_url?: string | null
          criado_em?: string
          nome?: string | null
          user_id?: string
          xp?: number
          xp_bonus?: number
          xp_total?: number | null
        }
        Relationships: []
      }
      promos: {
        Row: {
          arquivada_em: string | null
          ativo: boolean
          atualizado_em: string
          categoria: string
          cliques: number
          criado_em: string
          cupom: string | null
          denuncias: number | null
          desconto_pct: number | null
          descricao: string | null
          enviado_por: string | null
          expira_em: string | null
          falhas_verificacao: number
          id: string
          imagem_url: string | null
          link_afiliado: string
          link_afiliado_manual: string | null
          loja: string
          origem: string
          preco_original: number | null
          preco_promo: number
          status: string | null
          temperatura: number | null
          titulo: string
          ultima_verificacao: string | null
          verificacao_status: string | null
        }
        Insert: {
          arquivada_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          categoria?: string
          cliques?: number
          criado_em?: string
          cupom?: string | null
          denuncias?: number | null
          desconto_pct?: number | null
          descricao?: string | null
          enviado_por?: string | null
          expira_em?: string | null
          falhas_verificacao?: number
          id?: string
          imagem_url?: string | null
          link_afiliado: string
          link_afiliado_manual?: string | null
          loja?: string
          origem?: string
          preco_original?: number | null
          preco_promo: number
          status?: string | null
          temperatura?: number | null
          titulo: string
          ultima_verificacao?: string | null
          verificacao_status?: string | null
        }
        Update: {
          arquivada_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          categoria?: string
          cliques?: number
          criado_em?: string
          cupom?: string | null
          denuncias?: number | null
          desconto_pct?: number | null
          descricao?: string | null
          enviado_por?: string | null
          expira_em?: string | null
          falhas_verificacao?: number
          id?: string
          imagem_url?: string | null
          link_afiliado?: string
          link_afiliado_manual?: string | null
          loja?: string
          origem?: string
          preco_original?: number | null
          preco_promo?: number
          status?: string | null
          temperatura?: number | null
          titulo?: string
          ultima_verificacao?: string | null
          verificacao_status?: string | null
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          chave_hash: string
          contador: number
          escopo: string
          expira_em: string
          janela_inicio: string
        }
        Insert: {
          chave_hash: string
          contador?: number
          escopo: string
          expira_em: string
          janela_inicio: string
        }
        Update: {
          chave_hash?: string
          contador?: number
          escopo?: string
          expira_em?: string
          janela_inicio?: string
        }
        Relationships: []
      }
      usuario_badges: {
        Row: {
          badge_slug: string
          concedido_em: string
          user_id: string
        }
        Insert: {
          badge_slug: string
          concedido_em?: string
          user_id: string
        }
        Update: {
          badge_slug?: string
          concedido_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_badges_badge_slug_fkey"
            columns: ["badge_slug"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["slug"]
          },
        ]
      }
      votos: {
        Row: {
          criado_em: string | null
          id: string
          promo_id: string
          tipo: string
          user_id: string
        }
        Insert: {
          criado_em?: string | null
          id?: string
          promo_id: string
          tipo: string
          user_id: string
        }
        Update: {
          criado_em?: string | null
          id?: string
          promo_id?: string
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "votos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votos_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos_hot"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      promos_hot: {
        Row: {
          arquivada_em: string | null
          ativo: boolean | null
          atualizado_em: string | null
          categoria: string | null
          cliques: number | null
          criado_em: string | null
          cupom: string | null
          denuncias: number | null
          desconto_pct: number | null
          descricao: string | null
          enviado_por: string | null
          expira_em: string | null
          falhas_verificacao: number | null
          id: string | null
          imagem_url: string | null
          is_hot: boolean | null
          is_nova: boolean | null
          link_afiliado: string | null
          link_afiliado_manual: string | null
          loja: string | null
          origem: string | null
          preco_original: number | null
          preco_promo: number | null
          status: string | null
          temperatura: number | null
          titulo: string | null
          ultima_verificacao: string | null
          verificacao_status: string | null
        }
        Insert: {
          arquivada_em?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          categoria?: string | null
          cliques?: number | null
          criado_em?: string | null
          cupom?: string | null
          denuncias?: number | null
          desconto_pct?: number | null
          descricao?: string | null
          enviado_por?: string | null
          expira_em?: string | null
          falhas_verificacao?: number | null
          id?: string | null
          imagem_url?: string | null
          is_hot?: never
          is_nova?: never
          link_afiliado?: string | null
          link_afiliado_manual?: string | null
          loja?: string | null
          origem?: string | null
          preco_original?: number | null
          preco_promo?: number | null
          status?: string | null
          temperatura?: number | null
          titulo?: string | null
          ultima_verificacao?: string | null
          verificacao_status?: string | null
        }
        Update: {
          arquivada_em?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          categoria?: string | null
          cliques?: number | null
          criado_em?: string | null
          cupom?: string | null
          denuncias?: number | null
          desconto_pct?: number | null
          descricao?: string | null
          enviado_por?: string | null
          expira_em?: string | null
          falhas_verificacao?: number | null
          id?: string | null
          imagem_url?: string | null
          is_hot?: never
          is_nova?: never
          link_afiliado?: string | null
          link_afiliado_manual?: string | null
          loja?: string | null
          origem?: string | null
          preco_original?: number | null
          preco_promo?: number | null
          status?: string | null
          temperatura?: number | null
          titulo?: string | null
          ultima_verificacao?: string | null
          verificacao_status?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      base_desconto: {
        Args: { p_orig: number; p_promo: number }
        Returns: number
      }
      conceder_badge: {
        Args: { p_badge: string; p_user: string }
        Returns: undefined
      }
      conceder_xp: {
        Args: { p_delta: number; p_user: string }
        Returns: undefined
      }
      consumir_rate_limit: {
        Args: {
          p_chave_hash: string
          p_escopo: string
          p_janela_segundos: number
          p_limite: number
        }
        Returns: {
          permitido: boolean
          retry_after: number
        }[]
      }
      contagens_engajamento: {
        Args: { p_promos: string[]; p_user?: string }
        Returns: {
          favoritos: number
          frio: number
          meu_voto: string
          promo_id: string
          quente: number
          salvo: boolean
        }[]
      }
      criar_notificacao: {
        Args: {
          p_corpo: string
          p_promo: string
          p_tipo: string
          p_titulo: string
          p_user: string
        }
        Returns: undefined
      }
      definir_favorito: {
        Args: { p_promo: string; p_salvo: boolean; p_user: string }
        Returns: boolean
      }
      definir_voto: {
        Args: { p_promo: string; p_tipo: string; p_user: string }
        Returns: {
          frio: number
          quente: number
          voto: string
        }[]
      }
      denunciar_promo: {
        Args: { p_promo: string; p_user: string }
        Returns: number
      }
      dono_da_promo: { Args: { p_promo: string }; Returns: string }
      estatisticas_admin: {
        Args: never
        Returns: {
          ativas: number
          bot: number
          cliques: number
          total: number
        }[]
      }
      estatisticas_historico: {
        Args: { p_promo: string }
        Returns: {
          atual: number
          maior: number
          menor: number
          menor_em: string
        }[]
      }
      garantir_perfil: { Args: { p_user: string }; Returns: undefined }
      incrementar_cliques: { Args: { promo_id: string }; Returns: boolean }
      limpar_rate_limits: { Args: never; Returns: number }
      normalizar_txt: { Args: { p: string }; Returns: string }
      ranking_usuarios: {
        Args: { p_limite?: number }
        Returns: {
          avatar_url: string
          nome: string
          promos_aprovadas: number
          user_id: string
          xp_total: number
        }[]
      }
      recalcular_temperatura: { Args: { p_id: string }; Returns: undefined }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      unaccent: { Args: { "": string }; Returns: string }
      xp_do_voto: { Args: { p_tipo: string }; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
