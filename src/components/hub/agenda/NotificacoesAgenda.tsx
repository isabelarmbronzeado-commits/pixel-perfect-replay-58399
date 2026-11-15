import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/hub/forms";
import { useAlertasDispositivo } from "@/hooks/use-alertas-dispositivo";

export function textoAlertas(a: ReturnType<typeof useAlertasDispositivo>) {
  if (!a.suporta)
    return "No iPhone, adicione o Hub à Tela de Início pelo Safari e abra pelo ícone. Em outros aparelhos, use um navegador compatível.";
  if (!a.config) return "Consultando a configuração…";
  if (!a.config.chave) return "O envio de alertas ainda precisa ser configurado pelo escritório.";
  if (a.config.ativo) return "Ativados neste dispositivo.";
  return "Ative para receber alertas quando incluírem você em um processo ou compromisso e 30 minutos antes de cada compromisso.";
}

export function NotificacoesAgenda() {
  const alertas = useAlertasDispositivo();
  const { suporta, config, registro, ocupado, mensagem, alternar } = alertas;
  if (suporta === undefined) return null;
  return (
    <section
      aria-label="Notificações da agenda"
      className="mb-4 rounded-lg border border-border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Alertas neste dispositivo</p>
          <p className="text-xs text-muted-foreground">{textoAlertas(alertas)}</p>
          {config?.chave && !config.operacional && (
            <p className="text-xs text-muted-foreground">
              O serviço de envio ainda não confirmou o agendamento.
            </p>
          )}
        </div>
        {config?.chave && (
          <Button
            type="button"
            variant="outline"
            disabled={!registro || ocupado}
            onClick={alternar}
          >
            {config.ativo ? <BellOff className="size-4" /> : <Bell className="size-4" />}
            {ocupado ? "Aguarde…" : config.ativo ? "Desativar alertas" : "Ativar alertas"}
          </Button>
        )}
      </div>
      {mensagem && (
        <p role="status" className="mt-2 text-sm">
          {mensagem}
        </p>
      )}
    </section>
  );
}
