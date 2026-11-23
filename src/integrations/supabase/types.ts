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
      agenda_google_vinculos: {
        Row: {
          compromisso_id: string
          estado: string
          etag: string | null
          evento_id: string
          operacao_id: string | null
          reservado_ate: string | null
          updated_at: string
        }
        Insert: {
          compromisso_id: string
          estado?: string
          etag?: string | null
          evento_id: string
          operacao_id?: string | null
          reservado_ate?: string | null
          updated_at?: string
        }
        Update: {
          compromisso_id?: string
          estado?: string
          etag?: string | null
          evento_id?: string
          operacao_id?: string | null
          reservado_ate?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_google_vinculos_compromisso_id_fkey"
            columns: ["compromisso_id"]
            isOneToOne: true
            referencedRelation: "compromissos"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_push_dispositivos: {
        Row: {
          endpoint: string
          id: string
          p256dh: string
          segredo: string
          usuario_id: string
        }
        Insert: {
          endpoint: string
          id?: string
          p256dh: string
          segredo: string
          usuario_id: string
        }
        Update: {
          endpoint?: string
          id?: string
          p256dh?: string
          segredo?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_push_dispositivos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_push_envios: {
        Row: {
          compromisso_id: string
          concluido: boolean
          dispositivo_id: string
          id: string
          inicio: string
          retentar_em: string
          tentativas: number
          token: string
        }
        Insert: {
          compromisso_id: string
          concluido?: boolean
          dispositivo_id: string
          id?: string
          inicio: string
          retentar_em: string
          tentativas?: number
          token: string
        }
        Update: {
          compromisso_id?: string
          concluido?: boolean
          dispositivo_id?: string
          id?: string
          inicio?: string
          retentar_em?: string
          tentativas?: number
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_push_envios_compromisso_id_fkey"
            columns: ["compromisso_id"]
            isOneToOne: false
            referencedRelation: "compromissos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_push_envios_dispositivo_id_fkey"
            columns: ["dispositivo_id"]
            isOneToOne: false
            referencedRelation: "agenda_push_dispositivos"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_push_estado: {
        Row: {
          id: boolean
          ultimo_ciclo: string
        }
        Insert: {
          id?: boolean
          ultimo_ciclo: string
        }
        Update: {
          id?: boolean
          ultimo_ciclo?: string
        }
        Relationships: []
      }
      checklist_itens: {
        Row: {
          anotacao: string | null
          concluido: boolean
          concluido_em: string | null
          created_at: string
          id: string
          titulo: string
          updated_at: string
          urgente: boolean
          usuario_id: string
        }
        Insert: {
          anotacao?: string | null
          concluido?: boolean
          concluido_em?: string | null
          created_at?: string
          id?: string
          titulo: string
          updated_at?: string
          urgente?: boolean
          usuario_id?: string
        }
        Update: {
          anotacao?: string | null
          concluido?: boolean
          concluido_em?: string | null
          created_at?: string
          id?: string
          titulo?: string
          updated_at?: string
          urgente?: boolean
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_itens_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente_documentos: {
        Row: {
          cliente_id: string
          created_at: string
          enviado_por: string | null
          id: string
          nome: string
          storage_path: string
          tamanho: number
          tipo_mime: string | null
        }
        Insert: {
          cliente_id: string
          created_at?: string
          enviado_por?: string | null
          id: string
          nome: string
          storage_path: string
          tamanho: number
          tipo_mime?: string | null
        }
        Update: {
          cliente_id?: string
          created_at?: string
          enviado_por?: string | null
          id?: string
          nome?: string
          storage_path?: string
          tamanho?: number
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cliente_documentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente_participantes: {
        Row: {
          cliente_id: string
          created_at: string
          usuario_id: string
        }
        Insert: {
          cliente_id: string
          created_at?: string
          usuario_id: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cliente_participantes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cliente_participantes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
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
          proprietario_id: string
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
          proprietario_id?: string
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
          proprietario_id?: string
          telefone?: string | null
          tipo?: Database["public"]["Enums"]["tipo_pessoa"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_proprietario_id_fkey"
            columns: ["proprietario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
          participantes: string[]
          prazo_id: string | null
          processo_id: string | null
          proprietario_id: string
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
          participantes?: string[]
          prazo_id?: string | null
          processo_id?: string | null
          proprietario_id?: string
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
          participantes?: string[]
          prazo_id?: string | null
          processo_id?: string | null
          proprietario_id?: string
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
            foreignKeyName: "compromissos_proprietario_id_fkey"
            columns: ["proprietario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      fin_edicoes: {
        Row: {
          antes: Json
          autor: string
          criado_em: string
          depois: Json
          lancamento_id: string
          operacao_id: string
          pedido: Json
        }
        Insert: {
          antes: Json
          autor: string
          criado_em?: string
          depois: Json
          lancamento_id: string
          operacao_id: string
          pedido: Json
        }
        Update: {
          antes?: Json
          autor?: string
          criado_em?: string
          depois?: Json
          lancamento_id?: string
          operacao_id?: string
          pedido?: Json
        }
        Relationships: [
          {
            foreignKeyName: "fin_edicoes_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "fin_lancamentos"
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
          proprietario_id: string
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
          proprietario_id?: string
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
          proprietario_id?: string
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
            foreignKeyName: "fin_lancamentos_proprietario_id_fkey"
            columns: ["proprietario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      google_evento_observacoes: {
        Row: {
          calendario_id: string
          created_at: string
          created_by: string | null
          evento_id: string
          observacoes: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          calendario_id?: string
          created_at?: string
          created_by?: string | null
          evento_id: string
          observacoes?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          calendario_id?: string
          created_at?: string
          created_by?: string | null
          evento_id?: string
          observacoes?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      hub_config_privada: {
        Row: {
          google_proprietario: string
          id: boolean
        }
        Insert: {
          google_proprietario: string
          id?: boolean
        }
        Update: {
          google_proprietario?: string
          id?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "hub_config_privada_google_proprietario_fkey"
            columns: ["google_proprietario"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_notificacoes: {
        Row: {
          autor_nome: string | null
          compromisso_id: string | null
          criada_em: string
          destinatario_id: string
          evento_dia_inteiro: boolean | null
          evento_google_id: string | null
          evento_titulo: string | null
          id: string
          inicio: string | null
          lida_em: string | null
          processo_id: string | null
          tipo: string
        }
        Insert: {
          autor_nome?: string | null
          compromisso_id?: string | null
          criada_em?: string
          destinatario_id: string
          evento_dia_inteiro?: boolean | null
          evento_google_id?: string | null
          evento_titulo?: string | null
          id?: string
          inicio?: string | null
          lida_em?: string | null
          processo_id?: string | null
          tipo?: string
        }
        Update: {
          autor_nome?: string | null
          compromisso_id?: string | null
          criada_em?: string
          destinatario_id?: string
          evento_dia_inteiro?: boolean | null
          evento_google_id?: string | null
          evento_titulo?: string | null
          id?: string
          inicio?: string | null
          lida_em?: string | null
          processo_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_notificacoes_compromisso_id_fkey"
            columns: ["compromisso_id"]
            isOneToOne: false
            referencedRelation: "compromissos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_notificacoes_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_notificacoes_processo_id_destinatario_id_fkey"
            columns: ["processo_id", "destinatario_id"]
            isOneToOne: false
            referencedRelation: "processo_participantes"
            referencedColumns: ["processo_id", "usuario_id"]
          },
        ]
      }
      hub_push_envios: {
        Row: {
          concluido: boolean
          dispositivo_id: string
          id: string
          notificacao_id: string
          retentar_em: string
          tentativas: number
          token: string
        }
        Insert: {
          concluido?: boolean
          dispositivo_id: string
          id?: string
          notificacao_id: string
          retentar_em: string
          tentativas?: number
          token: string
        }
        Update: {
          concluido?: boolean
          dispositivo_id?: string
          id?: string
          notificacao_id?: string
          retentar_em?: string
          tentativas?: number
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_push_envios_dispositivo_id_fkey"
            columns: ["dispositivo_id"]
            isOneToOne: false
            referencedRelation: "agenda_push_dispositivos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_push_envios_notificacao_id_fkey"
            columns: ["notificacao_id"]
            isOneToOne: false
            referencedRelation: "hub_notificacoes"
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
          proprietario_id: string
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
          proprietario_id?: string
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
          proprietario_id?: string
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
            foreignKeyName: "prazos_proprietario_id_fkey"
            columns: ["proprietario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      processo_participantes: {
        Row: {
          processo_id: string
          usuario_id: string
        }
        Insert: {
          processo_id: string
          usuario_id: string
        }
        Update: {
          processo_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processo_participantes_processo_id_fkey"
            columns: ["processo_id"]
            isOneToOne: false
            referencedRelation: "processos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processo_participantes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
          proprietario_id: string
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
          proprietario_id?: string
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
          proprietario_id?: string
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
            foreignKeyName: "processos_proprietario_id_fkey"
            columns: ["proprietario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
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
      agenda_google_finalizar: {
        Args: {
          p_estado: string
          p_etag?: string
          p_evento?: Json
          p_id: string
          p_operacao: string
        }
        Returns: boolean
      }
      agenda_google_preparar: {
        Args: {
          p_dados: Json
          p_etag?: string
          p_google_id?: string
          p_id: string
        }
        Returns: Json
      }
      agenda_google_preparar_com_participantes: {
        Args: {
          p_dados: Json
          p_etag: string
          p_google_id: string
          p_id: string
          p_participantes: string[]
        }
        Returns: Json
      }
      agenda_push_ainda_valido: {
        Args: { p_id: string; p_token: string; p_usuario: string }
        Returns: boolean
      }
      agenda_push_finalizar: {
        Args: { p_id: string; p_resultado: string; p_token: string }
        Returns: undefined
      }
      agenda_push_inscrever: {
        Args: {
          p_endpoint: string
          p_p256dh: string
          p_segredo: string
          p_usuario: string
        }
        Returns: boolean
      }
      agenda_push_operacional: { Args: never; Returns: boolean }
      agenda_push_registrar_ciclo: { Args: never; Returns: undefined }
      agenda_push_reservar: {
        Args: never
        Returns: {
          audiencia: boolean
          dia_inteiro: boolean
          endpoint: string
          id: string
          minutos: number
          p256dh: string
          segredo: string
          token: string
          usuario_id: string
        }[]
      }
      agenda_push_situacao: {
        Args: { p_endpoint: string; p_remover: boolean; p_usuario: string }
        Returns: boolean
      }
      cliente_documento_caminho_valido: {
        Args: { caminho: string }
        Returns: boolean
      }
      fin_alterar_vencimento: {
        Args: { p_data: string; p_id: string }
        Returns: undefined
      }
      fin_atualizar_lancamento: {
        Args: {
          p_dados: Json
          p_id: string
          p_operacao: string
          p_parcelas: Json
          p_versao: string
        }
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
      hub_admin_completar_perfil: {
        Args: {
          p_nome: string
          p_oab_numero: string
          p_oab_uf: string
          p_telefone: string
          p_usuario: string
        }
        Returns: undefined
      }
      hub_admin_membros: {
        Args: never
        Returns: {
          ativo: boolean
          email: string
          id: string
          nome_completo: string
          oab_numero: string
          oab_uf: string
          papel: Database["public"]["Enums"]["app_role"]
          telefone: string
        }[]
      }
      hub_clientes_compartilhados: {
        Args: never
        Returns: {
          id: string
          nome: string
        }[]
      }
      hub_definir_participantes_cliente: {
        Args: { p_cliente: string; p_participantes: string[] }
        Returns: undefined
      }
      hub_dono: { Args: { registro: string; tabela: string }; Returns: boolean }
      hub_equipe: {
        Args: never
        Returns: {
          ativo: boolean
          id: string
          nome_completo: string
        }[]
      }
      hub_exigir_dono: {
        Args: { registro: string; tabela: string }
        Returns: undefined
      }
      hub_exigir_google: { Args: never; Returns: undefined }
      hub_google_permitido: { Args: never; Returns: boolean }
      hub_impedimentos_exclusao: {
        Args: { p_id: string; p_tabela: string }
        Returns: Json
      }
      hub_listar_notificacoes: {
        Args: never
        Returns: {
          autor_nome: string
          compromisso_id: string
          criada_em: string
          dia_inteiro: boolean
          evento_google_id: string
          id: string
          inicio: string
          lida_em: string
          nao_lidas: number
          processo_id: string
          tipo: string
          titulo: string
        }[]
      }
      hub_pode_arquivo: {
        Args: { bucket: string; caminho: string; escrita: boolean }
        Returns: boolean
      }
      hub_pode_cliente: { Args: { registro: string }; Returns: boolean }
      hub_pode_financeiro: { Args: { registro: string }; Returns: boolean }
      hub_pode_processo: { Args: { registro: string }; Returns: boolean }
      hub_push_ainda_valido: {
        Args: { p_id: string; p_token: string; p_usuario: string }
        Returns: boolean
      }
      hub_push_finalizar: {
        Args: { p_id: string; p_resultado: string; p_token: string }
        Returns: undefined
      }
      hub_push_lembretes_google: { Args: { p_eventos: Json }; Returns: number }
      hub_push_reservar: {
        Args: never
        Returns: {
          alvo: string
          assunto: string
          audiencia: boolean
          dia_inteiro: boolean
          endpoint: string
          id: string
          minutos: number
          notificacao_id: string
          p256dh: string
          segredo: string
          tipo: string
          token: string
          usuario_id: string
        }[]
      }
      is_active_member: { Args: { _user_id: string }; Returns: boolean }
      salvar_processo_compartilhado: {
        Args: {
          p_clientes: string[]
          p_dados: Json
          p_id: string
          p_participantes: string[]
        }
        Returns: string
      }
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
