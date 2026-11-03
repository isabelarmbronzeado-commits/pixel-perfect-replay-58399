export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      compromissos: {
        Row: {
          id: string;
          titulo: string;
          tipo: "audiencia" | "reuniao" | "atendimento" | "diligencia" | "prazo" | "outro";
          descricao: string | null;
          inicio_data: string;
          inicio_hora: string | null;
          fim_data: string;
          fim_hora: string | null;
          dia_inteiro: boolean;
          local: string | null;
          link: string | null;
          processo_id: string | null;
          cliente_id: string | null;
          responsavel_id: string | null;
          prazo_id: string | null;
          status: "agendado" | "realizado" | "cancelado";
          lembrete_minutos: number;
          created_by: string | null;
          created_at: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          titulo: string;
          tipo?: "audiencia" | "reuniao" | "atendimento" | "diligencia" | "prazo" | "outro";
          descricao?: string | null;
          inicio_data: string;
          inicio_hora?: string | null;
          fim_data: string;
          fim_hora?: string | null;
          dia_inteiro?: boolean;
          local?: string | null;
          link?: string | null;
          processo_id?: string | null;
          cliente_id?: string | null;
          responsavel_id?: string | null;
          prazo_id?: string | null;
          status?: "agendado" | "realizado" | "cancelado";
          lembrete_minutos?: number;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          titulo?: string;
          tipo?: "audiencia" | "reuniao" | "atendimento" | "diligencia" | "prazo" | "outro";
          descricao?: string | null;
          inicio_data?: string;
          inicio_hora?: string | null;
          fim_data?: string;
          fim_hora?: string | null;
          dia_inteiro?: boolean;
          local?: string | null;
          link?: string | null;
          processo_id?: string | null;
          cliente_id?: string | null;
          responsavel_id?: string | null;
          prazo_id?: string | null;
          status?: "agendado" | "realizado" | "cancelado";
          lembrete_minutos?: number;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compromissos_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compromissos_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "clientes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compromissos_responsavel_id_fkey";
            columns: ["responsavel_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compromissos_prazo_id_fkey";
            columns: ["prazo_id"];
            isOneToOne: true;
            referencedRelation: "prazos";
            referencedColumns: ["id"];
          },
        ];
      };
      fin_lancamentos: {
        Row: {
          id: string;
          descricao: string;
          origem: "honorarios" | "despesa" | "terceiros";
          natureza: "receber" | "pagar";
          tipo_honorario: "consulta" | "contratual" | "exito" | "outro" | null;
          cliente_id: string | null;
          processo_id: string | null;
          responsavel_id: string | null;
          valor_centavos: number;
          data_lancamento: string;
          observacoes: string | null;
          numero_parcelas: number;
          requisicao: Json;
          created_by: string | null;
          created_at: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          descricao?: string;
          origem?: "honorarios" | "despesa" | "terceiros";
          natureza?: "receber" | "pagar";
          tipo_honorario?: "consulta" | "contratual" | "exito" | "outro" | null;
          cliente_id?: string | null;
          processo_id?: string | null;
          responsavel_id?: string | null;
          valor_centavos?: number;
          data_lancamento?: string;
          observacoes?: string | null;
          numero_parcelas?: number;
          requisicao?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          descricao?: string;
          origem?: "honorarios" | "despesa" | "terceiros";
          natureza?: "receber" | "pagar";
          tipo_honorario?: "consulta" | "contratual" | "exito" | "outro" | null;
          cliente_id?: string | null;
          processo_id?: string | null;
          responsavel_id?: string | null;
          valor_centavos?: number;
          data_lancamento?: string;
          observacoes?: string | null;
          numero_parcelas?: number;
          requisicao?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fin_lancamentos_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "clientes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fin_lancamentos_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fin_lancamentos_responsavel_id_fkey";
            columns: ["responsavel_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      fin_parcelas: {
        Row: {
          id: string;
          lancamento_id: string;
          numero: number;
          valor_centavos: number;
          vencimento: string;
          cancelado_em: string | null;
          cancelado_por: string | null;
          motivo_cancelamento: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lancamento_id?: string;
          numero?: number;
          valor_centavos?: number;
          vencimento?: string;
          cancelado_em?: string | null;
          cancelado_por?: string | null;
          motivo_cancelamento?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          lancamento_id?: string;
          numero?: number;
          valor_centavos?: number;
          vencimento?: string;
          cancelado_em?: string | null;
          cancelado_por?: string | null;
          motivo_cancelamento?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fin_parcelas_lancamento_id_fkey";
            columns: ["lancamento_id"];
            isOneToOne: false;
            referencedRelation: "fin_lancamentos";
            referencedColumns: ["id"];
          },
        ];
      };
      fin_movimentos: {
        Row: {
          id: string;
          parcela_id: string;
          valor_centavos: number;
          data_efetiva: string;
          observacoes: string | null;
          estornado_em: string | null;
          estornado_por: string | null;
          motivo_estorno: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          parcela_id?: string;
          valor_centavos?: number;
          data_efetiva?: string;
          observacoes?: string | null;
          estornado_em?: string | null;
          estornado_por?: string | null;
          motivo_estorno?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          parcela_id?: string;
          valor_centavos?: number;
          data_efetiva?: string;
          observacoes?: string | null;
          estornado_em?: string | null;
          estornado_por?: string | null;
          motivo_estorno?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fin_movimentos_parcela_id_fkey";
            columns: ["parcela_id"];
            isOneToOne: false;
            referencedRelation: "fin_parcelas";
            referencedColumns: ["id"];
          },
        ];
      };
      prazos: {
        Row: {
          id: string;
          titulo: string;
          descricao: string | null;
          tipo: "prazo" | "tarefa";
          processo_id: string | null;
          responsavel_id: string | null;
          data_vencimento: string;
          hora_vencimento: string | null;
          prioridade: "baixa" | "normal" | "alta" | "urgente";
          status: "pendente" | "em_andamento" | "concluido" | "cancelado";
          lembrete_dias: number;
          concluido_em: string | null;
          concluido_por: string | null;
          created_by: string | null;
          created_at: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          titulo: string;
          descricao?: string | null;
          tipo?: "prazo" | "tarefa";
          processo_id?: string | null;
          responsavel_id?: string | null;
          data_vencimento: string;
          hora_vencimento?: string | null;
          prioridade?: "baixa" | "normal" | "alta" | "urgente";
          status?: "pendente" | "em_andamento" | "concluido" | "cancelado";
          lembrete_dias?: number;
          concluido_em?: string | null;
          concluido_por?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          titulo?: string;
          descricao?: string | null;
          tipo?: "prazo" | "tarefa";
          processo_id?: string | null;
          responsavel_id?: string | null;
          data_vencimento?: string;
          hora_vencimento?: string | null;
          prioridade?: "baixa" | "normal" | "alta" | "urgente";
          status?: "pendente" | "em_andamento" | "concluido" | "cancelado";
          lembrete_dias?: number;
          concluido_em?: string | null;
          concluido_por?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prazos_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prazos_responsavel_id_fkey";
            columns: ["responsavel_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      clientes: {
        Row: {
          created_at: string;
          created_by: string | null;
          documento: string | null;
          email: string | null;
          endereco: string | null;
          id: string;
          nome: string;
          observacoes: string | null;
          telefone: string | null;
          tipo: Database["public"]["Enums"]["tipo_pessoa"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          documento?: string | null;
          email?: string | null;
          endereco?: string | null;
          id?: string;
          nome: string;
          observacoes?: string | null;
          telefone?: string | null;
          tipo?: Database["public"]["Enums"]["tipo_pessoa"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          documento?: string | null;
          email?: string | null;
          endereco?: string | null;
          id?: string;
          nome?: string;
          observacoes?: string | null;
          telefone?: string | null;
          tipo?: Database["public"]["Enums"]["tipo_pessoa"];
          updated_at?: string;
        };
        Relationships: [];
      };
      processo_clientes: {
        Row: {
          cliente_id: string;
          processo_id: string;
        };
        Insert: {
          cliente_id: string;
          processo_id: string;
        };
        Update: {
          cliente_id?: string;
          processo_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "processo_clientes_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "clientes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "processo_clientes_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
        ];
      };
      processo_documentos: {
        Row: {
          created_at: string;
          enviado_por: string | null;
          id: string;
          nome: string;
          processo_id: string;
          storage_path: string;
          tamanho: number | null;
          tipo_mime: string | null;
        };
        Insert: {
          created_at?: string;
          enviado_por?: string | null;
          id?: string;
          nome: string;
          processo_id: string;
          storage_path: string;
          tamanho?: number | null;
          tipo_mime?: string | null;
        };
        Update: {
          created_at?: string;
          enviado_por?: string | null;
          id?: string;
          nome?: string;
          processo_id?: string;
          storage_path?: string;
          tamanho?: number | null;
          tipo_mime?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "processo_documentos_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
        ];
      };
      processo_historico: {
        Row: {
          autor_id: string | null;
          created_at: string;
          data: string;
          descricao: string;
          id: string;
          processo_id: string;
        };
        Insert: {
          autor_id?: string | null;
          created_at?: string;
          data?: string;
          descricao: string;
          id?: string;
          processo_id: string;
        };
        Update: {
          autor_id?: string | null;
          created_at?: string;
          data?: string;
          descricao?: string;
          id?: string;
          processo_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "processo_historico_processo_id_fkey";
            columns: ["processo_id"];
            isOneToOne: false;
            referencedRelation: "processos";
            referencedColumns: ["id"];
          },
        ];
      };
      processos: {
        Row: {
          area: string | null;
          arquivado: boolean;
          created_at: string;
          created_by: string | null;
          data_distribuicao: string | null;
          id: string;
          numero: string | null;
          observacoes: string | null;
          parte_contraria: string | null;
          responsavel_id: string | null;
          status: Database["public"]["Enums"]["status_processo"];
          titulo: string;
          tribunal: string | null;
          updated_at: string;
          valor_causa: number | null;
          vara: string | null;
        };
        Insert: {
          area?: string | null;
          arquivado?: boolean;
          created_at?: string;
          created_by?: string | null;
          data_distribuicao?: string | null;
          id?: string;
          numero?: string | null;
          observacoes?: string | null;
          parte_contraria?: string | null;
          responsavel_id?: string | null;
          status?: Database["public"]["Enums"]["status_processo"];
          titulo: string;
          tribunal?: string | null;
          updated_at?: string;
          valor_causa?: number | null;
          vara?: string | null;
        };
        Update: {
          area?: string | null;
          arquivado?: boolean;
          created_at?: string;
          created_by?: string | null;
          data_distribuicao?: string | null;
          id?: string;
          numero?: string | null;
          observacoes?: string | null;
          parte_contraria?: string | null;
          responsavel_id?: string | null;
          status?: Database["public"]["Enums"]["status_processo"];
          titulo?: string;
          tribunal?: string | null;
          updated_at?: string;
          valor_causa?: number | null;
          vara?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "processos_responsavel_id_fkey";
            columns: ["responsavel_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          ativo: boolean;
          created_at: string;
          email: string;
          foto_path: string | null;
          id: string;
          nome_completo: string;
          oab_numero: string | null;
          oab_uf: string | null;
          telefone: string | null;
          updated_at: string;
        };
        Insert: {
          ativo?: boolean;
          created_at?: string;
          email?: string;
          foto_path?: string | null;
          id: string;
          nome_completo?: string;
          oab_numero?: string | null;
          oab_uf?: string | null;
          telefone?: string | null;
          updated_at?: string;
        };
        Update: {
          ativo?: boolean;
          created_at?: string;
          email?: string;
          foto_path?: string | null;
          id?: string;
          nome_completo?: string;
          oab_numero?: string | null;
          oab_uf?: string | null;
          telefone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      agenda_criar_do_prazo: { Args: { p_prazo: string }; Returns: string };
      fin_criar_lancamento: {
        Args: { p_id: string; p_dados: Json; p_parcelas: Json };
        Returns: string;
      };
      fin_registrar_movimento: {
        Args: {
          p_id: string;
          p_parcela: string;
          p_valor: number;
          p_data: string;
          p_observacoes: string;
        };
        Returns: string;
      };
      fin_estornar_movimento: { Args: { p_id: string; p_motivo: string }; Returns: undefined };
      fin_cancelar_saldo: { Args: { p_id: string; p_motivo: string }; Returns: undefined };
      fin_alterar_vencimento: { Args: { p_id: string; p_data: string }; Returns: undefined };
      fin_editar_lancamento: {
        Args: {
          p_id: string;
          p_descricao: string;
          p_observacoes: string;
          p_responsavel: string | null;
        };
        Returns: undefined;
      };

      salvar_processo_hub: {
        Args: { p_id: string | null; p_dados: Json; p_clientes: string[] };
        Returns: string;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_active_member: { Args: { _user_id: string }; Returns: boolean };
    };
    Enums: {
      app_role: "admin" | "advogado";
      status_processo: "em_analise" | "em_andamento" | "suspenso" | "concluido" | "encerrado";
      tipo_pessoa: "PF" | "PJ";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "advogado"],
      status_processo: ["em_analise", "em_andamento", "suspenso", "concluido", "encerrado"],
      tipo_pessoa: ["PF", "PJ"],
    },
  },
} as const;
