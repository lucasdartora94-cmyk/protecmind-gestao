import type { Metadata } from "next";
import Link from "next/link";
import { Alertas, Cabecalho, Cartao, Indicador, Selo, Tabela, Td } from "@/components/ui";
import { GraficoFluxo } from "@/components/grafico-fluxo";
import { exigirPerfil, PAPEIS_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda, dataHora } from "@/lib/formato";
import { chavePeriodo, consolidarFluxo, totaisPorCategoria, type Granularidade, type LinhaFluxo } from "@/lib/fluxo";

export const metadata: Metadata = { title: "Fluxo de caixa" };

function deslocarMes(iso: string, meses: number) {
  const [a, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + meses, 1));
  return d.toISOString().slice(0, 10);
}
function fimDoMes(iso: string) {
  const [a, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

interface LinhaDetalhe extends LinhaFluxo {
  origem: string;
  origem_id: string;
  descricao: string;
  data_competencia: string;
  valor_bruto: number;
  taxas: number;
}

export default async function FluxoDeCaixa({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil(...PAPEIS_FINANCEIRO);
  const sp = await searchParams;
  const hoje = hojeISO();
  const de = sp.de ?? deslocarMes(hoje, -5);
  const ate = sp.ate ?? fimDoMes(deslocarMes(hoje, 6));
  const g = (["dia", "semana", "mes"].includes(sp.g) ? sp.g : "mes") as Granularidade;
  const conta = sp.conta ?? "";
  const supabase = await criarClienteServidor();

  const { data: contas } = await supabase
    .from("contas_bancarias")
    .select("id, nome, saldo_inicial, data_saldo_inicial")
    .eq("ativa", true)
    .order("nome");
  const contasConsideradas = (contas ?? []).filter((c) => !conta || c.id === conta);
  const saldoInicialContas = contasConsideradas.reduce((s, c) => s + Number(c.saldo_inicial), 0);
  // o saldo inicial vale na data informada: só movimentos a partir dela entram na abertura
  const inicioSaldo = contasConsideradas.map((c) => c.data_saldo_inicial as string).sort()[0];

  let consulta = supabase
    .from("v_fluxo_caixa")
    .select("origem, origem_id, situacao, tipo, data_caixa, data_competencia, categoria, descricao, valor, valor_bruto, taxas, conta_bancaria_id")
    .gte("data_caixa", de)
    .lte("data_caixa", ate)
    .order("data_caixa")
    .limit(10000);
  let anteriores = supabase.from("v_fluxo_caixa").select("valor").eq("situacao", "realizado").lt("data_caixa", de).limit(100000);
  if (inicioSaldo) anteriores = anteriores.gte("data_caixa", inicioSaldo);
  if (conta) {
    consulta = consulta.eq("conta_bancaria_id", conta);
    anteriores = anteriores.eq("conta_bancaria_id", conta);
  }
  const [{ data: linhasRaw, error }, { data: ant }] = await Promise.all([consulta, anteriores]);
  const linhas = (linhasRaw ?? []) as LinhaDetalhe[];

  const saldoAbertura = saldoInicialContas + (ant ?? []).reduce((s, r) => s + Number(r.valor), 0);

  const periodos = consolidarFluxo(linhas, g, saldoAbertura);
  const categorias = totaisPorCategoria(linhas);
  const entradasReal = periodos.reduce((s, p) => s + p.entradasRealizadas, 0);
  const saidasReal = periodos.reduce((s, p) => s + p.saidasRealizadas, 0);
  const atrasadas = linhas.filter((l) => l.situacao === "projetado" && l.tipo === "entrada" && l.data_caixa < hoje);
  const detalhe = sp.detalhe ? linhas.filter((l) => chavePeriodo(l.data_caixa, g).chave === sp.detalhe) : null;
  const q = (extra: Record<string, string>) => ({ query: { de, ate, g, conta, ...extra } });

  return (
    <>
      <Cabecalho titulo="Fluxo de caixa" descricao="Realizado (o que entrou e saiu) e previsto (parcelas e contas em aberto), por data de caixa." />
      <Alertas erro={error ? "Não foi possível calcular o fluxo de caixa." : sp.erro} />
      <form className="mb-6 flex flex-wrap items-end gap-2 text-sm">
        <label className="flex items-center gap-1">
          de <input type="date" name="de" defaultValue={de} />
        </label>
        <label className="flex items-center gap-1">
          até <input type="date" name="ate" defaultValue={ate} />
        </label>
        <select name="g" defaultValue={g}>
          <option value="mes">Por mês</option>
          <option value="semana">Por semana</option>
          <option value="dia">Por dia</option>
        </select>
        <select name="conta" defaultValue={conta}>
          <option value="">Todas as contas</option>
          {(contas ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Atualizar</button>
        <span className="ml-auto text-xs text-slate-500">Calculado em {dataHora(new Date())}</span>
      </form>

      {!contas?.length && (
        <Alertas erro="Nenhuma conta bancária cadastrada: o saldo parte de zero. Cadastre as contas e o saldo inicial em Administração › Contas e categorias." />
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador rotulo={`Saldo em ${data(de)}`} valor={moeda(saldoAbertura)} />
        <Indicador rotulo="Entradas realizadas" valor={moeda(entradasReal)} tom="bom" />
        <Indicador rotulo="Saídas realizadas" valor={moeda(saidasReal)} tom="ruim" />
        <Indicador
          rotulo={`Saldo previsto em ${data(ate)}`}
          valor={moeda(periodos.at(-1)?.saldoProjetado ?? saldoAbertura)}
          tom={(periodos.at(-1)?.saldoProjetado ?? saldoAbertura) < 0 ? "ruim" : "neutro"}
        />
      </div>

      {atrasadas.length > 0 && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {atrasadas.length} parcela(s) vencida(s) ainda aparecem como previstas na data de vencimento ({moeda(atrasadas.reduce((s, l) => s + Number(l.valor), 0))}).{" "}
          <Link href="/financeiro/receber?situacao=vencidas" className="underline">
            Ver inadimplência
          </Link>
        </p>
      )}

      <Cartao titulo="Evolução" className="mb-6">
        {periodos.length ? <GraficoFluxo periodos={periodos} /> : <p className="text-sm text-slate-500">Sem movimentos no período.</p>}
      </Cartao>

      <div className="grid gap-6 2xl:grid-cols-3">
        <div className="2xl:col-span-2">
          <Tabela cabecalho={["Período", "Entradas", "Saídas", "Resultado", "Entradas previstas", "Saídas previstas", "Saldo realizado", "Saldo previsto"]} vazio="Sem movimentos no período.">
            {periodos.map((p) => (
              <tr key={p.chave} className={sp.detalhe === p.chave ? "bg-marca-50" : "hover:bg-slate-50"}>
                <Td>
                  <Link href={q({ detalhe: p.chave })} className="font-medium text-marca-700 hover:underline">
                    {p.rotulo}
                  </Link>
                </Td>
                <Td className="text-emerald-700">{moeda(p.entradasRealizadas)}</Td>
                <Td className="text-red-700">{moeda(p.saidasRealizadas)}</Td>
                <Td className={p.resultadoRealizado < 0 ? "text-red-700" : ""}>{moeda(p.resultadoRealizado)}</Td>
                <Td className="text-slate-500">{moeda(p.entradasProjetadas)}</Td>
                <Td className="text-slate-500">{moeda(p.saidasProjetadas)}</Td>
                <Td>{moeda(p.saldoRealizado)}</Td>
                <Td className={p.saldoProjetado < 0 ? "font-medium text-red-700" : "font-medium"}>{moeda(p.saldoProjetado)}</Td>
              </tr>
            ))}
          </Tabela>
        </div>
        <Cartao titulo="Por categoria">
          <Tabela cabecalho={["Categoria", "Realizado", "Previsto"]}>
            {categorias.map((c) => (
              <tr key={`${c.tipo}${c.categoria}`}>
                <Td>{c.categoria}</Td>
                <Td className={c.tipo === "entrada" ? "text-emerald-700" : "text-red-700"}>{moeda(c.realizado)}</Td>
                <Td className="text-slate-500">{moeda(c.projetado)}</Td>
              </tr>
            ))}
          </Tabela>
        </Cartao>
      </div>

      {detalhe && (
        <Cartao
          titulo={`Lançamentos de ${periodos.find((p) => p.chave === sp.detalhe)?.rotulo ?? sp.detalhe}`}
          acoes={
            <Link href={q({})} className="text-sm text-slate-600 hover:underline">
              Fechar
            </Link>
          }
          className="mt-6"
        >
          <Tabela cabecalho={["Data", "Situação", "Categoria", "Descrição", "Bruto", "Taxas", "Valor"]}>
            {detalhe.map((l) => (
              <tr key={`${l.origem}${l.origem_id}${l.situacao}`}>
                <Td>{data(l.data_caixa)}</Td>
                <Td>{l.situacao === "realizado" ? <Selo cor="verde">Realizado</Selo> : <Selo cor="azul">Previsto</Selo>}</Td>
                <Td>{l.categoria}</Td>
                <Td>
                  {l.origem === "parcela" ? (
                    <Link href={`/financeiro/receber/${l.origem_id}`} className="text-marca-700 hover:underline">
                      {l.descricao}
                    </Link>
                  ) : (
                    l.descricao
                  )}
                </Td>
                <Td>{moeda(l.valor_bruto)}</Td>
                <Td>{moeda(l.taxas)}</Td>
                <Td className={Number(l.valor) < 0 ? "text-red-700" : "text-emerald-700"}>{moeda(l.valor)}</Td>
              </tr>
            ))}
          </Tabela>
        </Cartao>
      )}
    </>
  );
}
