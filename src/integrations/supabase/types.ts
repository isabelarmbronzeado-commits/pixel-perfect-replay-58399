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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      clientes: {
        Row: {
          created_at: string
          created_by: string | null
          documento: string | null
          email: string | null
          endereco: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
          tipo: Database["public"]["Enums"]["tipo_pessoa"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          documento?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
          tipo?: Database["public"]["Enums"]["tipo_pessoa"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          documento?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
          tipo?: Database["public"]["Enums"]["tipo_pessoa"]
          updated_at?: string
        }
        Relationships: []
      }
      compromissos: {
        Row: {
          cliente_id: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          dia_inteiro: boolean
          fim_data: string
          fim_hora: string | null
          id: string
          inicio_data: string
          inicio_hora: string | null
          lembrete_minutos: number
          link: string | null
          local: string | null
          prazo_id: string | null
          processo_id: string | null
          responsavel_id: string | null
          status: string
          tipo: string
          titulo: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          dia_inteiro?: boolean
          fim_data: string
          fim_hora?: string | null
          id?: string
          inicio_data: string
          inicio_hora?: string | null
          lembrete_minutos?: number
          link?: string | null
          local?: string | null
          prazo_id?: string | null
          processo_id?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          titulo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          dia_inteiro?: boolean
          fim_data?: string
          fim_hora?: string | null
          id?: string
          inicio_data?: string
          inicio_hora?: string | null
          lembrete_minutos?: number
          link?: string | null
          local?: string | null
          prazo_id?: string | null
          processo_id?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          titulo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compromissos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compromissos_prazo_id_fkey"
            columns: ["prazo_id"]
            isOneToOne: true
            referencedRelation: "prazos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compromissos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compromissos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_lancamentos: {
        Row: {
          cliente_id: string | null
          created_at: string
          created_by: string | null
          data_lancamento: string
          descricao: string
          id: string
          natureza: string
          numero_parcelas: number
          observacoes: string | null
          origem: string
          processo_id: string | null
          requisicao: Json
          responsavel_id: string | null
          tipo_honorario: string | null
          updated_at: string
          updated_by: string | null
          valor_centavos: number
        }
        Insert: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          data_lancamento: string
          descricao: string
          id: string
          natureza: string
          numero_parcelas: number
          observacoes?: string | null
          origem: string
          processo_id?: string | null
          requisicao: Json
          responsavel_id?: string | null
          tipo_honorario?: string | null
          updated_at?: string
          updated_by?: string | null
          valor_centavos: number
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          data_lancamento?: string
          descricao?: string
          id?: string
          natureza?: string
          numero_parcelas?: number
          observacoes?: string | null
          origem?: string
          processo_id?: string | null
          requisicao?: Json
          responsavel_id?: string | null
          tipo_honorario?: string | null
          updated_at?: string
          updated_by?: string | null
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_lancamentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_lancamentos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_lancamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_movimentos: {
        Row: {
          created_at: string
          created_by: string | null
          data_efetiva: string
          estornado_em: string | null
          estornado_por: string | null
          id: string
          motivo_estorno: string | null
          observacoes: string | null
          parcela_id: string
          valor_centavos: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data_efetiva: string
          estornado_em?: string | null
          estornado_por?: string | null
          id: string
          motivo_estorno?: string | null
          observacoes?: string | null
          parcela_id: string
          valor_centavos: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_efetiva?: string
          estornado_em?: string | null
          estornado_por?: string | null
          id?: string
          motivo_estorno?: string | null
          observacoes?: string | null
          parcela_id?: string
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_movimentos_parcela_id_fkey"
            columns: ["parcela_id"]
            isOneToOne: false
            referencedRelation: "fin_parcelas"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_parcelas: {
        Row: {
          cancelado_em: string | null
          cancelado_por: string | null
          id: string
          lancamento_id: string
          motivo_cancelamento: string | null
          numero: number
          updated_at: string
          updated_by: string | null
          valor_centavos: number
          vencimento: string
        }
        Insert: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          id?: string
          lancamento_id: string
          motivo_cancelamento?: string | null
          numero: number
          updated_at?: string
          updated_by?: string | null
          valor_centavos: number
          vencimento: string
        }
        Update: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          id?: string
          lancamento_id?: string
          motivo_cancelamento?: string | null
          numero?: number
          updated_at?: string
          updated_by?: string | null
          valor_centavos?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_parcelas_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      prazos: {
        Row: {
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          created_by: string | null
          data_vencimento: string
          descricao: string | null
          hora_vencimento: string | null
          id: string
          lembrete_dias: number
          prioridade: string
          processo_id: string | null
          responsavel_id: string | null
          status: string
          tipo: string
          titulo: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          created_by?: string | null
          data_vencimento: string
          descricao?: string | null
          hora_vencimento?: string | null
          id?: string
          lembrete_dias?: number
          prioridade?: string
          processo_id?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          titulo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          created_by?: string | null
          data_vencimento?: string
          descricao?: string | null
          hora_vencimento?: string | null
          id?: string
          lembrete_dias?: number
          prioridade?: string
          processo_id?: string | null
          responsavel_id?: string | null
          status?: string
          tipo?: string
          titulo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prazos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prazos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      processo_clientes: {
        Row: {
          cliente_id: string
          processo_id: string
        }
        Insert: {
          cliente_id: string
          processo_id: string
        }
        Update: {
          cliente_id?: string
          processo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processo_clientes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processo_clientes_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      processo_documentos: {
        Row: {
          created_at: string
          enviado_por: string | null
          id: string
          nome: string
          processo_id: string
          storage_path: string
          tamanho: number | null
          tipo_mime: string | null
        }
        Insert: {
          created_at?: string
          enviado_por?: string | null
          id?: string
          nome: string
          processo_id: string
          storage_path: string
          tamanho?: number | null
          tipo_mime?: string | null
        }
        Update: {
          created_at?: string
          enviado_por?: string | null
          id?: string
          nome?: string
          processo_id?: string
          storage_path?: string
          tamanho?: number | null
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "processo_documentos_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      processo_historico: {
        Row: {
          autor_id: string | null
          created_at: string
          data: string
          descricao: string
          id: string
          processo_id: string
        }
        Insert: {
          autor_id?: string | null
          created_at?: string
          data?: string
          descricao: string
          id?: string
          processo_id: string
        }
        Update: {
          autor_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          processo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processo_historico_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
        ]
      }
      processos: {
        Row: {
          area: string | null
          arquivado: boolean
          created_at: string
          created_by: string | null
          data_distribuicao: string | null
          id: string
          numero: string | null
          observacoes: string | null
          parte_contraria: string | null
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_processo"]
          titulo: string
          tribunal: string | null
          updated_at: string
          valor_causa: number | null
          vara: string | null
        }
        Insert: {
          area?: string | null
          arquivado?: boolean
          created_at?: string
          created_by?: string | null
          data_distribuicao?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          parte_contraria?: string | null
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["status_processo"]
          titulo: string
          tribunal?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
        }
        Update: {
          area?: string | null
          arquivado?: boolean
          created_at?: string
          created_by?: string | null
          data_distribuicao?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          parte_contraria?: string | null
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["status_processo"]
          titulo?: string
          tribunal?: string | null
          updated_at?: string
          valor_causa?: number | null
          vara?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "processos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ativo: boolean
          created_at: string
          email: string
          foto_path: string | null
          id: string
          nome_completo: string
          oab_numero: string | null
          oab_uf: string | null
          telefone: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          email?: string
          foto_path?: string | null
          id: string
          nome_completo?: string
          oab_numero?: string | null
          oab_uf?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string
          foto_path?: string | null
          id?: string
          nome_completo?: string
          oab_numero?: string | null
          oab_uf?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      agenda_criar_do_prazo: { Args: { p_prazo: string }; Returns: string }
      fin_alterar_vencimento: {
        Args: { p_data: string; p_id: string }
        Returns: undefined
      }
      fin_cancelar_saldo: {
        Args: { p_id: string; p_motivo: string }
        Returns: undefined
      }
      fin_criar_lancamento: {
        Args: { p_dados: Json; p_id: string; p_parcelas: Json }
        Returns: string
      }
      fin_editar_lancamento: {
        Args: {
          p_descricao: string
          p_id: string
          p_observacoes: string
          p_responsavel: string
        }
        Returns: undefined
      }
      fin_estornar_movimento: {
        Args: { p_id: string; p_motivo: string }
        Returns: undefined
      }
      fin_exigir_admin: { Args: never; Returns: undefined }
      fin_registrar_movimento: {
        Args: {
          p_data: string
          p_id: string
          p_observacoes: string
          p_parcela: string
          p_valor: number
        }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_member: { Args: { _user_id: string }; Returns: boolean }
      salvar_processo_hub: {
        Args: { p_clientes: string[]; p_dados: Json; p_id: string }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "advogado"
      status_processo:
        | "em_analise"
        | "em_andamento"
        | "suspenso"
        | "concluido"
        | "encerrado"
      tipo_pessoa: "PF" | "PJ"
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
    Enums: {
      app_role: ["admin", "advogado"],
      status_processo: [
        "em_analise",
        "em_andamento",
        "suspenso",
        "concluido",
        "encerrado",
      ],
      tipo_pessoa: ["PF", "PJ"],
    },
  },
} as const
