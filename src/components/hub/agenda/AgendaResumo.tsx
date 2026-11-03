import { Link } from "@tanstack/react-router";
import { useAgenda } from "@/hooks/use-agenda";
import { useRelogioSP } from "@/hooks/use-prazos";
import { ocorreNoDia, ordenarCompromissos, erroAgenda, lembreteCompromisso } from "@/lib/agenda";
import { Button } from "@/components/hub/forms";

export function AgendaResumo() {
  const q = useAgenda();
  const agora = useRelogioSP();
  if (q.isPending) return <p role="status">Carregando compromissos de hoje…</p>;
  if (q.isError)
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p>{erroAgenda(q.error)} Não foi possível consultar os compromissos.</p>
        <Button variant="outline" onClick={() => q.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  const hoje = q.data
    .filter((c) => c.status === "agendado" && ocorreNoDia(c, agora.dia))
    .sort(ordenarCompromissos);
  return (
    <div className="space-y-3">
      <p className="rounded-md bg-muted p-3 text-xs">Compromissos da agenda interna do hub.</p>
      <h3 className="font-medium">Compromissos de hoje ({hoje.length})</h3>
      {hoje.length ? (
        <ul className="divide-y divide-border">
          {hoje.slice(0, 5).map((c) => (
            <li key={c.id} className="py-3">
              <Link
                to="/agenda"
                search={{ compromisso: c.id }}
                className="text-sm font-medium text-copper hover:underline"
              >
                {c.dia_inteiro
                  ? "Dia inteiro"
                  : c.inicio_data === agora.dia
                    ? c.inicio_hora?.slice(0, 5)
                    : "Em andamento"}{" "}
                · {c.titulo}
              </Link>
              {c.local && <p className="break-words text-xs text-muted-foreground">{c.local}</p>}
              {lembreteCompromisso(c, agora) && (
                <p className="text-xs text-copper">Lembrete ativo</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum compromisso agendado para hoje na agenda interna.
        </p>
      )}
      {hoje.length > 5 && (
        <Link className="text-sm text-copper underline" to="/agenda">
          Ver os demais compromissos →
        </Link>
      )}
      <p className="text-xs text-muted-foreground">
        Lembretes internos aparecem no aplicativo aberto. Consulte os eventos da Agenda Jurídica na
        aba Google Agenda.
      </p>
    </div>
  );
}
