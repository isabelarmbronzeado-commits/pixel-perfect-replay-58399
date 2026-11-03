import { GoogleAgendaPanel } from "./GoogleAgendaPanel";
export function AgendaWorkspace({
  processoId,
  compromissoInicial,
}: {
  processoId?: string;
  compromissoInicial?: string | undefined;
}) {
  return (
    <GoogleAgendaPanel
      {...(processoId ? { processoId } : {})}
      compromissoInicial={compromissoInicial}
    />
  );
}
