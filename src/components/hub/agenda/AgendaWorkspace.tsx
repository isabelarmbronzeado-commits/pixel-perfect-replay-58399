import { GoogleAgendaPanel } from "./GoogleAgendaPanel";
export function AgendaWorkspace({
  processoId,
  readOnly = false,
  compromissoInicial,
}: {
  processoId?: string;
  readOnly?: boolean;
  compromissoInicial?: string | undefined;
}) {
  return (
    <GoogleAgendaPanel
      readOnly={readOnly}
      {...(processoId ? { processoId } : {})}
      compromissoInicial={compromissoInicial}
    />
  );
}
