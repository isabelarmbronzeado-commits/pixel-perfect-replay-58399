import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  lerObservacaoGoogle,
  salvarObservacaoGoogle,
  erroObservacaoGoogle,
  linksObservacoes,
} from "@/lib/google-evento-observacoes";
import { OFFICE_CALENDAR_ID } from "@/lib/google-calendar-config";
export function ObservacoesEventoGoogle({
  eventoId,
  onAlterada,
  onGravando,
}: {
  eventoId: string;
  onAlterada: (alterada: boolean) => void;
  onGravando: (gravando: boolean) => void;
}) {
  const qc = useQueryClient();
  const chave = ["observacoes-google", OFFICE_CALENDAR_ID, eventoId];
  const q = useQuery({
    queryKey: chave,
    queryFn: () => lerObservacaoGoogle(eventoId),
    refetchOnWindowFocus: false,
    retry: false,
  });
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const texto = rascunho ?? q.data?.observacoes ?? "";
  const alterada = texto !== (q.data?.observacoes ?? "");
  const salvar = useMutation({
    mutationFn: () => salvarObservacaoGoogle(eventoId, texto),
    onMutate: () => onGravando(true),
    onSettled: () => onGravando(false),
    onSuccess: (data) => {
      qc.setQueryData(chave, data);
      setRascunho(null);
      setSalvo(true);
      onAlterada(false);
    },
  });
  const links = linksObservacoes(texto);
  return (
    <section
      className="space-y-3 border-t border-border pt-4"
      aria-label="Observações internas do evento"
    >
      <Field label="Observações">
        <textarea
          rows={4}
          maxLength={10000}
          className={inputCls}
          disabled={q.isPending || q.isFetching || q.isError || salvar.isPending}
          value={texto}
          placeholder="Anotações, orientações, link da audiência…"
          onChange={(e) => {
            setRascunho(e.target.value);
            setSalvo(false);
            salvar.reset();
            onAlterada(e.target.value !== (q.data?.observacoes ?? ""));
          }}
        />
      </Field>
      <p className="text-xs text-muted-foreground">
        Salvas no hub para este evento. Disponíveis às contas ativas do escritório.
      </p>
      {q.isPending && (
        <p role="status" className="text-sm">
          Carregando observações…
        </p>
      )}
      {q.isError && (
        <div role="alert" className="text-sm text-destructive">
          <p>
            {erroObservacaoGoogle(q.error)} O campo permanece bloqueado para não substituir uma
            anotação que não pôde ser carregada.
          </p>
          <Button variant="outline" onClick={() => q.refetch()}>
            Recarregar observações
          </Button>
        </div>
      )}
      {salvar.isError && (
        <p role="alert" className="text-sm text-destructive">
          {erroObservacaoGoogle(salvar.error)} Seu texto continua nesta janela para tentar salvar
          novamente.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-xs text-muted-foreground">
          {salvar.isPending
            ? "Salvando…"
            : alterada
              ? "Alterações não salvas"
              : salvo
                ? "Observações salvas."
                : ""}
        </span>
        <Button
          disabled={q.isPending || q.isFetching || q.isError || salvar.isPending || !alterada}
          onClick={() => salvar.mutate()}
        >
          {salvar.isPending ? "Salvando…" : "Salvar observações"}
        </Button>
      </div>
      {!!links.length && (
        <div className="space-y-1 text-xs">
          <p className="font-medium">Links nas observações</p>
          {links.map((link) => (
            <a
              key={link}
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="block break-all text-copper underline"
            >
              {link}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
