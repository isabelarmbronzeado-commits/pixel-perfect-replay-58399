import { podeEditarRegistro } from "@/lib/acesso-privado";
import { useAcesso } from "@/hooks/use-acesso";
import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { salvarAgendaUnificada } from "@/lib/agenda-unificada.functions";
import { useProcessos, useOpcoesProcesso } from "@/hooks/use-processos";
import { useProfile } from "@/hooks/use-profile";
import {
  formCompromisso,
  validarCompromisso,
  erroAgenda,
  TIPO_COMPROMISSO,
  STATUS_COMPROMISSO,
  type Compromisso,
  type FormCompromisso,
} from "@/lib/agenda";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
export function CompromissoEditor({
  compromisso,
  onClose,
  dia,
  processoId = "",
  googleId,
  etag,
}: {
  compromisso: Compromisso | null;
  onClose: () => void;
  dia?: string;
  processoId?: string;
  googleId?: string;
  etag?: string;
}) {
  const qc = useQueryClient();
  const acesso = useAcesso();
  const perfil = useProfile();
  const processos = useProcessos();
  const opcoes = useOpcoesProcesso();
  const chave = useRef(compromisso?.id ?? crypto.randomUUID());
  const [v, setV] = useState<FormCompromisso>(() => {
    const f = formCompromisso(compromisso ?? undefined, dia, processoId);
    if (!compromisso) f.responsavel_id = perfil.data?.profile?.id ?? "";
    return f;
  });
  const [participantes, setParticipantes] = useState<string[] | undefined>(undefined);
  const outrosMembros = opcoes.data?.pessoas.filter((p) => p.ativo && p.id !== acesso.data?.id);
  const marcados = participantes ?? compromisso?.participantes ?? [];
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: async () => {
      const resultado = await salvarAgendaUnificada({
        data: {
          id: chave.current,
          dados: v,
          ...(participantes !== undefined ? { participantes } : {}),
          ...(googleId ? { googleId } : {}),
          ...(etag ? { etag } : {}),
        },
      });
      if (!resultado.ok) {
        qc.invalidateQueries({ queryKey: ["agenda"] });
        qc.invalidateQueries({ queryKey: ["agenda-vinculos"] });
        throw new Error(resultado.mensagem);
      }
      return resultado;
    },
    onSuccess: (resultado) => {
      qc.invalidateQueries({ queryKey: ["agenda"] });
      qc.invalidateQueries({ queryKey: ["agenda-vinculos"] });
      qc.invalidateQueries({ queryKey: ["google-agenda"] });
      toast.success(resultado.mensagem);
      onClose();
    },
    onError: (e) => setErro(e instanceof Error ? e.message : erroAgenda(e)),
  });
  const set = (key: keyof FormCompromisso, value: string | number | boolean) =>
    setV((old) => ({ ...old, [key]: value }));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (salvar.isPending || !acesso.data) return;
    const msg = validarCompromisso(v);
    setErro(msg);
    if (msg) return;
    if (
      v.status === "cancelado" &&
      compromisso?.status !== "cancelado" &&
      !window.confirm(
        acesso.data?.google
          ? "Cancelar este compromisso também na Agenda Jurídica do Google? O histórico e as observações do hub serão preservados."
          : "Cancelar este compromisso na sua agenda?",
      )
    )
      return;
    salvar.mutate();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !salvar.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{compromisso ? "Editar compromisso" : "Novo compromisso"}</DialogTitle>
          <DialogDescription>
            {acesso.data?.google
              ? "Horários de São Paulo. Salvar também grava na sua Agenda Jurídica do Google. A descrição será visível no Google."
              : "Horários de São Paulo. Compromissos salvos na agenda do Hub."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <fieldset disabled={salvar.isPending} className="contents">
            <Field label="Título *" className="sm:col-span-2">
              <input
                required
                maxLength={250}
                className={inputCls}
                value={v.titulo}
                onChange={(e) => set("titulo", e.target.value)}
              />
            </Field>
            <Field label="Tipo">
              <select
                className={inputCls}
                value={v.tipo}
                onChange={(e) => set("tipo", e.target.value)}
              >
                {Object.entries(TIPO_COMPROMISSO).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select
                className={inputCls}
                value={v.status}
                onChange={(e) => set("status", e.target.value)}
              >
                {Object.entries(STATUS_COMPROMISSO).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={v.dia_inteiro}
                onChange={(e) =>
                  setV((old) => ({
                    ...old,
                    dia_inteiro: e.target.checked,
                    lembrete_minutos:
                      e.target.checked && old.lembrete_minutos !== 1440 ? 0 : old.lembrete_minutos,
                  }))
                }
              />
              Dia inteiro
            </label>
            <Field label="Data inicial *">
              <input
                required
                type="date"
                className={inputCls}
                value={v.inicio_data}
                onChange={(e) => {
                  const d = e.target.value;
                  setV((old) => ({
                    ...old,
                    inicio_data: d,
                    fim_data: old.fim_data < d ? d : old.fim_data,
                  }));
                }}
              />
            </Field>
            <Field label={v.dia_inteiro ? "Último dia (inclusive) *" : "Data final *"}>
              <input
                required
                type="date"
                className={inputCls}
                value={v.fim_data}
                onChange={(e) => set("fim_data", e.target.value)}
              />
            </Field>
            {!v.dia_inteiro && (
              <>
                <Field label="Horário inicial *">
                  <input
                    required
                    type="time"
                    step={60}
                    className={inputCls}
                    value={v.inicio_hora}
                    onChange={(e) => set("inicio_hora", e.target.value)}
                  />
                </Field>
                <Field label="Horário final *">
                  <input
                    required
                    type="time"
                    step={60}
                    className={inputCls}
                    value={v.fim_hora}
                    onChange={(e) => set("fim_hora", e.target.value)}
                  />
                </Field>
              </>
            )}
            <Field label="Local">
              <input
                maxLength={500}
                className={inputCls}
                value={v.local}
                onChange={(e) => set("local", e.target.value)}
                placeholder="Ex.: Fórum Criminal ou atendimento remoto"
              />
            </Field>
            <Field label="Link da reunião / audiência">
              <input
                type="url"
                className={inputCls}
                value={v.link}
                onChange={(e) => set("link", e.target.value)}
                placeholder="https://…"
              />
            </Field>
            <Field label="Processo (opcional)">
              <select
                className={inputCls}
                value={v.processo_id}
                onChange={(e) => set("processo_id", e.target.value)}
              >
                <option value="">Sem processo vinculado</option>
                {processos.data
                  ?.filter((p) => podeEditarRegistro(p, perfil.data?.profile?.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.numero || p.titulo}
                      {p.arquivado ? " (arquivado)" : ""}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Cliente (opcional)">
              <select
                className={inputCls}
                value={v.cliente_id}
                onChange={(e) => set("cliente_id", e.target.value)}
              >
                <option value="">Sem cliente vinculado</option>
                {opcoes.data?.clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Field>
            <fieldset className="rounded-md border border-border p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-medium">Compartilhar com</legend>
              <p className="mb-2 text-xs text-muted-foreground">
                Os colegas selecionados verão este compromisso na agenda do Hub, para consulta. Quem
                já tem acesso pelo processo vinculado continua vendo o compromisso.
              </p>
              {outrosMembros?.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Nenhum outro perfil ativo disponível.
                </p>
              )}
              {outrosMembros?.map((p) => (
                <label key={p.id} className="my-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={marcados.includes(p.id)}
                    onChange={(e) => {
                      const ids = outrosMembros
                        .filter((m) => (m.id === p.id ? e.target.checked : marcados.includes(m.id)))
                        .map((m) => m.id);
                      setParticipantes(ids);
                    }}
                  />
                  {p.nome_completo || p.email || "Perfil sem nome"}
                </label>
              ))}
            </fieldset>
            <Field label="Responsável">
              <select
                className={inputCls}
                value={v.responsavel_id}
                onChange={(e) => set("responsavel_id", e.target.value)}
              >
                <option value="">Não definido</option>
                {opcoes.data?.pessoas
                  .filter((p) => p.ativo || p.id === v.responsavel_id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome_completo || p.email}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Lembrete visual no hub">
              <select
                className={inputCls}
                value={v.dia_inteiro && v.lembrete_minutos !== 1440 ? 0 : v.lembrete_minutos}
                onChange={(e) => set("lembrete_minutos", Number(e.target.value))}
              >
                {(v.dia_inteiro
                  ? [
                      [0, "No próprio dia"],
                      [1440, "Um dia antes"],
                    ]
                  : [
                      [0, "Sem antecedência"],
                      [15, "15 minutos antes"],
                      [30, "30 minutos antes"],
                      [60, "Uma hora antes"],
                      [1440, "Um dia antes"],
                    ]
                ).map(([n, label]) => (
                  <option key={n} value={n}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Descrição (visível no Google Agenda)" className="sm:col-span-2">
              <textarea
                rows={3}
                maxLength={10000}
                className={inputCls}
                value={v.descricao}
                onChange={(e) => set("descricao", e.target.value)}
              />
            </Field>
            {compromisso?.prazo_id && (
              <p className="rounded-md bg-muted p-3 text-xs sm:col-span-2">
                Este compromisso foi criado a partir de um prazo. Alterar datas ou status aqui não
                altera o prazo original, e vice-versa.
              </p>
            )}
          </fieldset>
          {(opcoes.isError || processos.isError) && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              Não foi possível carregar vínculos.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  opcoes.refetch();
                  processos.refetch();
                }}
              >
                Tentar novamente
              </button>
            </p>
          )}
          {erro && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive sm:col-span-2"
            >
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="outline" disabled={salvar.isPending} onClick={onClose}>
              Voltar
            </Button>
            <Button
              type="submit"
              disabled={
                !acesso.data ||
                salvar.isPending ||
                !opcoes.data ||
                opcoes.isError ||
                processos.isPending ||
                processos.isError
              }
            >
              {salvar.isPending ? "Salvando…" : "Salvar compromisso"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
