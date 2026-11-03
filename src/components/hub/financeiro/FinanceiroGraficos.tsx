import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { dadosGraficos, moeda, type Lancamento, type PeriodoCaixa } from "@/lib/financeiro";
import { Panel } from "@/components/hub/kit";
const cores = ["var(--chart-1)", "var(--chart-2)"];
const reais = (value: unknown) => moeda(Number(value));
export default function FinanceiroGraficos({
  lancamentos,
  periodo,
  hoje,
}: {
  lancamentos: Lancamento[];
  periodo: PeriodoCaixa;
  hoje: string;
}) {
  const dados = dadosGraficos(lancamentos, periodo, hoje);
  const temHonorarios = dados.composicao.some((v) => v.valor > 0);
  const estilo = {
    background: "var(--popover)",
    color: "var(--popover-foreground)",
    border: "1px solid var(--border)",
    borderRadius: 8,
  };
  function comparativo(rows: { nome: string; recebido: number; aReceber: number }[]) {
    return rows.some((r) => r.recebido || r.aReceber) ? (
      <ResponsiveContainer width="100%" height={260} minWidth={0}>
        <BarChart data={rows} margin={{ left: 10, right: 10, bottom: 30 }} accessibilityLayer>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="nome"
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            interval={0}
            angle={-12}
            textAnchor="end"
            height={60}
          />
          <YAxis
            tickFormatter={(v) => moeda(Number(v))}
            tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
            width={100}
          />
          <Tooltip formatter={reais} contentStyle={estilo} />
          <Legend />
          <Bar name="Recebido" dataKey="recebido" fill={cores[0]} radius={[3, 3, 0, 0]} />
          <Bar name="A receber" dataKey="aReceber" fill={cores[1]} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    ) : (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Sem valores de honorários nesta seleção.
      </p>
    );
  }
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <Panel title="Honorários: recebido e a receber">
        <p className="mb-2 text-xs text-muted-foreground">
          Todos os vencimentos · respeita os filtros gerais e de área · exclui saldos cancelados.
        </p>
        {temHonorarios ? (
          <>
            <ResponsiveContainer width="100%" height={250} minWidth={0}>
              <PieChart accessibilityLayer>
                <Pie
                  data={dados.composicao.filter((v) => v.valor > 0)}
                  dataKey="valor"
                  nameKey="nome"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {dados.composicao
                    .filter((v) => v.valor > 0)
                    .map((v) => (
                      <Cell key={v.nome} fill={v.nome === "Recebido" ? cores[0] : cores[1]} />
                    ))}
                </Pie>
                <Tooltip formatter={reais} contentStyle={estilo} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-4 text-sm">
              {dados.composicao.map((v) => (
                <span key={v.nome}>
                  {v.nome}: <strong>{moeda(v.valor)}</strong>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Cadastre honorários para visualizar a composição.
          </p>
        )}
      </Panel>
      <Panel title="Recebido e a receber por área">{comparativo(dados.areas)}</Panel>
      <Panel title="Caixa mensal do escritório">
        <p className="mb-2 text-xs text-muted-foreground">
          Entradas e saídas efetivas no período de caixa. Valores de terceiros ficam separados.
        </p>
        <ResponsiveContainer width="100%" height={260} minWidth={0}>
          <BarChart data={dados.meses} accessibilityLayer>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="mes" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
            <YAxis
              width={100}
              tickFormatter={(v) => moeda(Number(v))}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
            />
            <Tooltip formatter={reais} contentStyle={estilo} />
            <Legend />
            <Bar name="Entradas efetivas" dataKey="entradas" fill={cores[0]} />
            <Bar name="Despesas pagas" dataKey="saidas" fill={cores[1]} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
      <Panel title="Honorários por tipo">{comparativo(dados.tipos)}</Panel>
    </div>
  );
}
