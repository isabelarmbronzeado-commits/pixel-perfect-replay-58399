import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { normalizarBusca } from "@/lib/processos";
import { SERVICOS_OAB, type ServicoOAB } from "@/lib/orcamentos";
export function SeletorServico({
  servicos,
  valor,
  onChange,
}: {
  servicos: ServicoOAB[];
  valor: string;
  onChange: (id: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const selecionado = SERVICOS_OAB.find((s) => s.id === valor);
  const termo = normalizarBusca(busca);
  const lista = servicos.filter(
    (s) => s.servico.trim() && normalizarBusca(`${s.servico} ${s.grupo} ${s.area}`).includes(termo),
  );
  return (
    <div className="min-w-0 space-y-1 text-sm">
      <p className="font-medium">Serviço da OAB/PB</p>
      <Dialog
        open={aberto}
        onOpenChange={(o) => {
          setAberto(o);
          if (!o) setBusca("");
        }}
      >
        <DialogTrigger asChild>
          <Button
            aria-label="Selecionar serviço da OAB/PB"
            variant="outline"
            className="w-full min-w-0 justify-between text-left whitespace-normal"
          >
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
              {selecionado ? selecionado.servico : "Escolher assunto / serviço"}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0" />
          </Button>
        </DialogTrigger>
        <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-3xl min-w-0 flex-col overflow-hidden p-4 sm:p-6">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Escolher assunto / serviço</DialogTitle>
            <DialogDescription>
              Pesquise e selecione o serviço. Os textos completos aparecem em linhas, com rolagem na
              lista.
            </DialogDescription>
          </DialogHeader>
          <input
            aria-label="Buscar serviço na lista"
            type="search"
            className={`${inputCls} shrink-0`}
            value={busca}
            placeholder="Digite o assunto, ato ou procedimento…"
            onChange={(e) => setBusca(e.target.value)}
          />
          <p role="status" className="shrink-0 text-xs text-muted-foreground">
            {lista.length} serviço(s) encontrado(s) nos filtros atuais
          </p>
          <div
            className="min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain"
            aria-label="Serviços encontrados"
          >
            {lista.length ? (
              lista.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={valor === s.id}
                  className={`flex w-full min-w-0 items-start gap-3 rounded-md border p-3 text-left text-sm whitespace-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${valor === s.id ? "border-copper bg-copper/10" : "border-border bg-card hover:bg-muted"}`}
                  onClick={() => {
                    onChange(s.id);
                    setAberto(false);
                    setBusca("");
                  }}
                >
                  <span className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                    <span className="block font-medium">{s.servico}</span>
                    {s.grupo && (
                      <span className="block text-xs text-muted-foreground">{s.grupo}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {s.area} · PDF, página {s.pagina}
                    </span>
                  </span>
                  {valor === s.id && (
                    <Check aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-copper" />
                  )}
                </button>
              ))
            ) : (
              <p className="py-6 text-sm text-muted-foreground">
                Nenhum serviço encontrado. Altere a busca ou os filtros de área e serviço da
                calculadora.
              </p>
            )}
          </div>
          <div className="flex shrink-0 justify-end">
            <Button variant="outline" onClick={() => setAberto(false)}>
              Voltar sem alterar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
