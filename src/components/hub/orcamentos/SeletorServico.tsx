import { useId, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button, inputCls } from "@/components/hub/forms";
import { normalizarBusca } from "@/lib/processos";
import { SERVICOS_OAB, type ServicoOAB } from "@/lib/orcamentos";
type Opcao = { id: string; titulo: string; detalhes: string[] };
const textoCompleto = {
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  wordBreak: "normal",
} as const;
function ListaExpansivel({
  opcoes,
  valor,
  onChange,
  label,
  nomeBotao,
  nomeBusca,
  vazio,
}: {
  opcoes: Opcao[];
  valor: string;
  onChange: (id: string) => void;
  label: string;
  nomeBotao: string;
  nomeBusca: string;
  vazio: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
  const botao = useRef<HTMLButtonElement>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  function mudarPagina(n: number) {
    setPagina(n);
    if (rolagem.current) rolagem.current.scrollTop = 0;
  }
  const id = useId();
  const selecionada = opcoes.find((s) => s.id === valor);
  const lista = opcoes.filter(
    (s) =>
      s.titulo.trim() &&
      normalizarBusca([s.titulo, ...s.detalhes].join(" ")).includes(normalizarBusca(busca)),
  );
  const porPagina = 20;
  const ultima = Math.max(0, Math.ceil(lista.length / porPagina) - 1);
  const atual = Math.min(pagina, ultima);
  const inicio = atual * porPagina;
  const visiveis = lista.slice(inicio, inicio + porPagina);
  function fechar() {
    setAberto(false);
    setBusca("");
    setPagina(0);
    botao.current?.focus();
  }
  return (
    <div className="min-w-0 space-y-2 text-sm" style={{ minWidth: 0, width: "100%" }}>
      <p className="font-medium">{label}</p>
      <button
        ref={botao}
        type="button"
        aria-label={nomeBotao}
        aria-expanded={aberto}
        aria-controls={id}
        className="flex w-full items-start justify-between gap-3 rounded-md border border-input bg-card px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ ...textoCompleto, minWidth: 0 }}
        onClick={() => (aberto ? fechar() : setAberto(true))}
      >
        <span style={{ ...textoCompleto, minWidth: 0, flex: 1 }}>
          {selecionada?.titulo ?? vazio}
        </span>
        <ChevronsUpDown className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      {aberto && (
        <section
          id={id}
          role="region"
          aria-label={`Lista de ${label.toLowerCase()}`}
          className="space-y-3 rounded-md border border-border bg-card p-3"
          style={{ minWidth: 0, width: "100%" }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              fechar();
            }
          }}
        >
          <input
            autoFocus
            type="search"
            aria-label={nomeBusca}
            placeholder="Digite para filtrar a lista…"
            className={inputCls}
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              mudarPagina(0);
            }}
          />
          <p role="status" className="text-xs text-muted-foreground">
            {lista.length
              ? `Exibindo ${inicio + 1}–${inicio + visiveis.length} de ${lista.length} opção(ões)`
              : "Nenhuma opção encontrada"}
          </p>
          {lista.length ? (
            <div
              ref={rolagem}
              style={{
                height: "20rem",
                overflowY: "auto",
                overflowX: "hidden",
                minWidth: 0,
                width: "100%",
                overscrollBehavior: "contain",
              }}
            >
              <ul className="space-y-2" style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {visiveis.map((s) => (
                  <li key={s.id} style={{ minWidth: 0 }}>
                    <button
                      type="button"
                      aria-pressed={valor === s.id}
                      className={`flex w-full items-start gap-3 rounded-md border p-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${valor === s.id ? "border-copper bg-copper/10" : "border-border bg-card hover:bg-muted"}`}
                      style={{ ...textoCompleto, minWidth: 0 }}
                      onClick={() => {
                        onChange(s.id);
                        fechar();
                      }}
                    >
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="block font-medium" style={textoCompleto}>
                          {s.titulo}
                        </span>
                        {s.detalhes.filter(Boolean).map((d, i) => (
                          <span
                            key={i}
                            className="mt-1 block text-xs text-muted-foreground"
                            style={textoCompleto}
                          >
                            {d}
                          </span>
                        ))}
                      </span>
                      {valor === s.id && (
                        <Check className="mt-1 h-4 w-4 shrink-0 text-copper" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="py-4 text-muted-foreground">
              Nenhum serviço encontrado para esta busca. Altere a busca ou os filtros.
            </p>
          )}
          {ultima > 0 && (
            <div
              className="flex flex-wrap items-center justify-between gap-2"
              aria-label="Páginas da lista"
            >
              <Button
                variant="outline"
                disabled={atual === 0}
                onClick={() => mudarPagina(atual - 1)}
              >
                Anterior
              </Button>
              <span className="text-xs">
                Página {atual + 1} de {ultima + 1}
              </span>
              <Button
                variant="outline"
                disabled={atual === ultima}
                onClick={() => mudarPagina(atual + 1)}
              >
                Próxima
              </Button>
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="outline" onClick={fechar}>
              Voltar sem alterar
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
export function SeletorServico({
  servicos,
  valor,
  onChange,
}: {
  servicos: ServicoOAB[];
  valor: string;
  onChange: (id: string) => void;
}) {
  const opcoes = servicos.map((s) => ({
    id: s.id,
    titulo: s.servico,
    detalhes: [s.grupo, s.area, `PDF, página ${s.pagina}`],
  }));
  // Preserva o nome da escolha mesmo se um filtro externo não a incluir.
  const selecionado = SERVICOS_OAB.find((s) => s.id === valor);
  return (
    <div>
      <ListaExpansivel
        opcoes={opcoes}
        valor={valor}
        onChange={onChange}
        label="Serviço da OAB/PB"
        nomeBotao="Selecionar serviço da OAB/PB"
        nomeBusca="Buscar serviço na lista"
        vazio={selecionado?.servico ?? "Escolher assunto / serviço"}
      />
      <p className="mt-1 text-xs text-muted-foreground">
        Lista de serviços com busca e páginas de 20 resultados.
      </p>
    </div>
  );
}
export function SeletorArea({
  areas,
  valor,
  onChange,
}: {
  areas: string[];
  valor: string;
  onChange: (area: string) => void;
}) {
  return (
    <ListaExpansivel
      opcoes={[
        { id: "", titulo: "Todas as áreas", detalhes: [] },
        ...areas.map((a) => ({ id: a, titulo: a, detalhes: [] })),
      ]}
      valor={valor}
      onChange={onChange}
      label="Área da tabela"
      nomeBotao="Selecionar área da tabela"
      nomeBusca="Buscar área na lista"
      vazio="Todas as áreas"
    />
  );
}
