import { useAcesso } from "@/hooks/use-acesso";
import { Link } from "@tanstack/react-router";
import { useAgenda } from "@/hooks/use-agenda";
import { useGoogleAgenda } from "@/hooks/use-google-agenda";
import { useVinculosGoogle } from "@/hooks/use-vinculos-google";
import { useRelogioSP } from "@/hooks/use-prazos";
import { lembreteCompromisso } from "@/lib/agenda";
import { compromissoDoGoogle, pendentesNoPeriodo } from "@/lib/agenda-unificada";
import { somarDias } from "@/lib/prazos";
import { Button } from "@/components/hub/forms";
export function AgendaResumo() {
  const acesso = useAcesso();
  const agora = useRelogioSP(),
    q = useGoogleAgenda({ inicio: agora.dia, fim: somarDias(agora.dia, 1) }),
    locais = useAgenda(),
    vinculos = useVinculosGoogle();
  if (q.isPending || locais.isPending || vinculos.isPending)
    return <p role="status">Consultando agenda de hoje…</p>;
  if (q.isError || !q.data?.ok)
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p>
          {q.data && !q.data.ok ? q.data.mensagem : "Não foi possível consultar a agenda de hoje."}
        </p>
        <Button variant="outline" onClick={() => q.refetch()}>
          Atualizar agenda
        </Button>
      </div>
    );
  const eventos = q.data.eventos;
  const pendentes =
    locais.data && vinculos.data && !locais.isError && !vinculos.isError
      ? pendentesNoPeriodo(locais.data, vinculos.data, eventos, [agora.dia])
      : [];
  return (
    <div className="space-y-3">
      <h3 className="font-medium">Compromissos de hoje ({eventos.length + pendentes.length})</h3>
      {!!(locais.isError || vinculos.isError) && (
        <p role="alert" className="text-xs text-destructive">
          Os registros pendentes do hub não puderam ser conferidos.
        </p>
      )}
      {eventos.length || pendentes.length ? (
        <ul className="divide-y divide-border">
          {eventos.slice(0, 5).map((e) => (
            <li key={e.id} className="py-2 text-sm">
              <Link
                to="/agenda"
                search={{ evento: e.id, dia: e.inicio_data }}
                className="font-medium text-copper underline"
              >
                {e.dia_inteiro
                  ? "Dia inteiro"
                  : e.inicio_data < agora.dia
                    ? "Em andamento"
                    : e.inicio_hora?.slice(0, 5)}{" "}
                · {e.titulo}
              </Link>
              {e.local && <p className="text-xs text-muted-foreground">{e.local}</p>}
              {(() => {
                const v = vinculos.data?.find((v) => v.evento_id === e.id);
                const c = locais.data?.find((c) => c.id === v?.compromisso_id);
                return c && lembreteCompromisso(compromissoDoGoogle(e, c), agora) ? (
                  <p className="text-xs text-yellow-800 dark:text-yellow-200">Lembrete ativo</p>
                ) : null;
              })()}
            </li>
          ))}
          {pendentes.slice(0, 5).map((c) => (
            <li key={c.id} className="py-2 text-sm">
              <Link to="/agenda" search={{ compromisso: c.id }} className="text-copper underline">
                {c.titulo}
              </Link>
              <p className="text-xs text-yellow-800 dark:text-yellow-200">
                {!acesso.data?.google || c.proprietario_id !== acesso.data?.id
                  ? "Compromisso do hub"
                  : c.status === "cancelado"
                    ? "Cancelamento pendente no Google"
                    : "Pendente de envio ao Google"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum compromisso nesta consulta de hoje.</p>
      )}
      <Link to="/agenda" className="text-sm text-copper underline">
        Abrir agenda →
      </Link>
      <p className="text-xs text-muted-foreground">
        {acesso.data?.google
          ? "Sua Agenda Jurídica Google e os compromissos visíveis no hub."
          : "Sua agenda manual e os compromissos dos processos compartilhados."}
      </p>
    </div>
  );
}
