import { useState } from "react";
import { ExternalLink, Unplug } from "lucide-react";
import { Button } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
export function GoogleAgendaPendente() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted p-3 text-sm">
        <div>
          <p className="flex items-center gap-2 font-medium">
            <Unplug className="h-4 w-4" />
            Google Agenda: integração pendente
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Os compromissos desta tela são internos e ainda não sincronizam com o Google.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setOpen(true)}>
            Como conectar
          </Button>
          <a
            href="https://calendar.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-input px-3 py-2 text-sm"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir Google Agenda
          </a>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Conectar o Google Agenda</DialogTitle>
            <DialogDescription>
              A agenda interna já funciona. Para sincronizar, ainda precisamos autorizar o conector
              e integrar seus eventos ao hub.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              No editor do projeto no Lovable, abra Conectores e procure Google Calendar / Google
              Agenda.
            </li>
            <li>
              Conecte a conta Google que terá acesso ao calendário do escritório e revise as
              permissões solicitadas.
            </li>
            <li>
              Vincule a conexão ao projeto. Em seguida, precisaremos configurar a sincronização com
              as tabelas deste hub e escolher o calendário.
            </li>
          </ol>
          <p className="rounded-md bg-muted p-3 text-sm">
            Conectar a conta no Lovable, sozinho, não ativa a sincronização desta versão. Não
            compartilhe senha, tokens ou chaves na conversa.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
