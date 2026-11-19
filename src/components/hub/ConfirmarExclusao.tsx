import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/hub/forms";

/** Lixeira com aviso de confirmação antes de excluir definitivamente. */
export function ConfirmarExclusao({
  rotulo,
  titulo,
  texto,
  disabled,
  onConfirm,
}: {
  rotulo: string;
  titulo: string;
  texto: string;
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  return (
    <>
      <Button
        variant="danger"
        aria-label={rotulo}
        title={rotulo}
        disabled={disabled}
        onClick={() => setAberto(true)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
      <AlertDialog open={aberto} onOpenChange={(o) => !ocupado && setAberto(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{titulo}</AlertDialogTitle>
            <AlertDialogDescription>{texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado}>Cancelar</AlertDialogCancel>
            <Button
              variant="danger"
              disabled={ocupado}
              onClick={async () => {
                setOcupado(true);
                try {
                  await onConfirm();
                  setAberto(false);
                } catch {
                  // A mensagem de erro é exibida por quem chamou; o aviso fica aberto.
                } finally {
                  setOcupado(false);
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
              {ocupado ? "Excluindo…" : "Excluir"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
