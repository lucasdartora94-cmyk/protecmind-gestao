import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho, Cartao, Indicador, Tabela, Td } from "@/components/ui";
import { GraficoFluxo } from "@/components/grafico-fluxo";
import { exigirPerfil, PAPEIS_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, dataHora, hojeISO, moeda, percentual } from "@/lib/formato";
import { dividir, margem, ticketMedio, variacao } from "@/lib/indicadores";
import { consolidarFluxo, type LinhaFluxo } from "@/lib/fluxo";

export const metadata: Metadata = { title: "Dashboard executivo" };

function mesRelativo(iso: string, n: number) {
  const [a, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
}
function somarDias(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function DashboardExecutivo({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  if (!PAPEIS_FINANCEIRO.includes(perfil.papel)) redirect(perfil.papel === "mentor" ? "/mentorias" : "/clientes");
  const sp = await searchParams;
  const hoje = hojeISO();
  const mes = (sp.mes ?? hoje.slice(0, 7)) + "-01";
  const proxMes = mesRelativo(mes, 1);
  const mesAnterior = mesRelativo(mes, -1);
  const inicio12 = mesRelativo(mes, -11);
  const supabase = await criarClienteServidor();

  const [{ data: fluxo }, { data: contratosMes }, { data: contratosAnt }, { data: vendasMes }, { data: abertas }, { count: mentoriasAtivas }, { count: contratosAtivos }, { data: vencendo }] =
    await Promise.all([
      supabase.from("v_fluxo_caixa").select("situacao, tipo, data_caixa, categoria, valor").eq("situacao", "realizado").gte("data_caixa", inicio12).lt("data_caixa", proxMes).limit(50000),
      supabase.from("contratos").select("valor_total").neq("status", "cancelado").gte("data_inicio", mes).lt("data_inicio", proxMes),
      supabase.from("contratos").select("valor_total").neq("status", "cancelado").gte("data_inicio", mesAnterior).lt("data_inicio", mes),
      supabase.from("vendas_produtos").select("preco").gte("data_hora", `${mes}T00:00:00-03:00`).lt("data_hora", `${proxMes}T00:00:00-03:00`),
      supabase.from("v_parcelas").select("saldo, vencida").in("status", ["aberta", "parcial"]),
      supabase.from("mentorias").select("id", { count: "exact", head: true }).eq("status", "ativa"),
      supabase.from("contratos").select("id", { count: "exact", head: true }).eq("status", "ativo"),
      supabase
        .from("contratos")
        .select("id, numero, data_fim, valor_total, clientes(nome)")
        .eq("status", "ativo")
        .gte("data_fim", hoje)
        .lte("data_fim", somarDias(hoje, 60))
        .order("data_fim"),
    ]);

  const linhas = (fluxo ?? []) as LinhaFluxo[];
  const doMes = linhas.filter((l) => l.data_caixa >= mes && l.data_caixa < proxMes);
  const entradas = doMes.filter((l) => l.tipo === "entrada").reduce((s, l) => s + Number(l.valor), 0);
  const despesas = doMes.filter((l) => l.tipo === "saida").reduce((s, l) => s + Number(l.valor), 0);
  const trafego = doMes.filter((l) => l.categoria === "Tráfego pago").reduce((s, l) => s + Number(l.valor), 0);
  const resultado = entradas + despesas;

  const vendidoContratos = (contratosMes ?? []).reduce((s, c) => s + Number(c.valor_total), 0);
  const vendidoCursos = (vendasMes ?? []).reduce((s, v) => s + Number(v.preco), 0);
  const faturamentoBruto = vendidoContratos + vendidoCursos;
  const vendidoAnterior = (contratosAnt ?? []).reduce((s, c) => s + Number(c.valor_total), 0);
  const aReceber = (abertas ?? []).reduce((s, p) => s + Number(p.saldo), 0);
  const vencido = (abertas ?? []).filter((p) => p.vencida).reduce((s, p) => s + Number(p.saldo), 0);

  const serie = consolidarFluxo(linhas, "mes", 0).map((p) => ({ ...p, saldoProjetado: p.resultadoRealizado, saldoRealizado: p.resultadoRealizado }));
  const var_ = variacao(vendidoContratos, vendidoAnterior);

  return (
    <>
      <Cabecalho
        titulo="Dashboard executivo"
        descricao={`Atualizado em ${dataHora(new Date())}`}
        acoes={
          <form className="flex gap-2 text-sm">
            <input type="month" name="mes" defaultValue={mes.slice(0, 7)} />
            <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Ver mês</button>
          </form>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador
          rotulo="Faturamento bruto (vendido)"
          valor={moeda(faturamentoBruto)}
          detalhe={`Contratos ${moeda(vendidoContratos)} · cursos ${moeda(vendidoCursos)}${var_ === null ? "" : ` · contratos ${var_ >= 0 ? "+" : ""}${percentual(var_)} vs. mês anterior`}`}
        />
        <Indicador rotulo="Entradas no caixa" valor={moeda(entradas)} detalhe="Recebimentos líquidos e vendas de cursos" tom="bom" />
        <Indicador rotulo="Despesas pagas" valor={moeda(despesas)} detalhe={`Tráfego pago: ${moeda(trafego)}`} tom="ruim" />
        <Indicador rotulo="Resultado do mês" valor={moeda(resultado)} detalhe={`Margem: ${percentual(margem(resultado, entradas))}`} tom={resultado < 0 ? "ruim" : "bom"} />
        <Indicador rotulo="Contas a receber" valor={moeda(aReceber)} />
        <Indicador
          rotulo="Inadimplência"
          valor={moeda(vencido)}
          detalhe={`${percentual(dividir(vencido, aReceber))} do total a receber`}
          tom={vencido > 0 ? "ruim" : "neutro"}
        />
        <Indicador rotulo="Mentorias ativas" valor={String(mentoriasAtivas ?? 0)} />
        <Indicador
          rotulo="Contratos ativos"
          valor={String(contratosAtivos ?? 0)}
          detalhe={`Ticket médio dos contratos do mês: ${moeda(ticketMedio(vendidoContratos, contratosMes?.length ?? 0))}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Entradas, despesas e resultado · últimos 12 meses" className="lg:col-span-2">
          {serie.length ? <GraficoFluxo periodos={serie} /> : <p className="text-sm text-slate-500">Sem movimentos realizados ainda.</p>}
          <p className="mt-2 text-xs text-slate-500">Nesta visão a linha azul é o resultado de cada mês (entradas menos despesas).</p>
        </Cartao>
        <Cartao titulo="Contratos vencendo em 60 dias" acoes={<Link href="/contratos?vencendo=1" className="text-xs text-marca-700 hover:underline">Ver todos</Link>}>
          <Tabela cabecalho={["Contrato", "Cliente", "Fim"]} vazio="Nenhum contrato vence nos próximos 60 dias.">
            {(vencendo ?? []).map((c) => (
              <tr key={c.id}>
                <Td>
                  <Link href={`/contratos/${c.id}`} className="text-marca-700 hover:underline">
                    {c.numero}
                  </Link>
                </Td>
                <Td>{(c.clientes as unknown as { nome: string } | null)?.nome}</Td>
                <Td>{data(c.data_fim)}</Td>
              </tr>
            ))}
          </Tabela>
        </Cartao>
      </div>
    </>
  );
}
