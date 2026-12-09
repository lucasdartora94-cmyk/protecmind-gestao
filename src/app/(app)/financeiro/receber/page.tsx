import type { Metadata } from "next";
import Link from "next/link";
import { Alertas, Cabecalho, Indicador, Tabela, Td } from "@/components/ui";
import { SeloParcela } from "@/components/selos";
import { exigirPerfil, pode, PAPEIS_COMERCIAL, PAPEIS_ESCRITA_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda } from "@/lib/formato";
import { ROTULO_MEIO, type ParcelaView } from "@/lib/tipos";

export const metadata: Metadata = { title: "Contas a receber" };

export default async function ContasReceber({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil(...PAPEIS_COMERCIAL);
  const sp = await searchParams;
  const situacao = sp.situacao ?? "abertas";
  const hoje = hojeISO();
  const supabase = await criarClienteServidor();

  let consulta = supabase.from("v_parcelas").select("*").order("vencimento").limit(500);
  if (situacao === "abertas") consulta = consulta.in("status", ["aberta", "parcial"]);
  if (situacao === "vencidas") consulta = consulta.in("status", ["aberta", "parcial"]).lt("vencimento", hoje);
  if (situacao === "pagas") consulta = consulta.eq("status", "paga");
  if (situacao === "canceladas") consulta = consulta.eq("status", "cancelada");
  if (sp.meio) consulta = consulta.eq("meio_pagamento", sp.meio);
  if (sp.de) consulta = consulta.gte("vencimento", sp.de);
  if (sp.ate) consulta = consulta.lte("vencimento", sp.ate);
  const { data: rows, error } = await consulta;
  const parcelas = (rows ?? []) as ParcelaView[];

  // Totais gerais (independentes do filtro) para os cartões
  const { data: abertas } = await supabase.from("v_parcelas").select("saldo, vencida, vencimento").in("status", ["aberta", "parcial"]);
  const totalAberto = (abertas ?? []).reduce((s, p) => s + Number(p.saldo), 0);
  const totalVencido = (abertas ?? []).filter((p) => p.vencida).reduce((s, p) => s + Number(p.saldo), 0);
  const proximos30 = (abertas ?? [])
    .filter((p) => !p.vencida && p.vencimento <= new Date(Date.parse(hoje) + 30 * 864e5).toISOString().slice(0, 10))
    .reduce((s, p) => s + Number(p.saldo), 0);
  const baixar = pode(perfil, PAPEIS_ESCRITA_FINANCEIRO);

  return (
    <>
      <Cabecalho titulo="Contas a receber" descricao="Parcelas dos contratos. Uma parcela fica vencida a partir do dia seguinte ao vencimento." />
      <Alertas erro={error ? "Não foi possível carregar as parcelas." : sp.erro} ok={sp.ok} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Indicador rotulo="Total em aberto" valor={moeda(totalAberto)} />
        <Indicador rotulo="Vencido (inadimplência)" valor={moeda(totalVencido)} tom={totalVencido > 0 ? "ruim" : "neutro"} />
        <Indicador rotulo="A vencer em 30 dias" valor={moeda(proximos30)} />
      </div>
      <form className="mb-4 flex flex-wrap items-end gap-2 text-sm">
        <select name="situacao" defaultValue={situacao}>
          <option value="abertas">Em aberto</option>
          <option value="vencidas">Vencidas</option>
          <option value="pagas">Pagas</option>
          <option value="canceladas">Canceladas</option>
          <option value="todas">Todas</option>
        </select>
        <select name="meio" defaultValue={sp.meio ?? ""}>
          <option value="">Todos os meios</option>
          {Object.entries(ROTULO_MEIO).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1">
          de <input type="date" name="de" defaultValue={sp.de} />
        </label>
        <label className="flex items-center gap-1">
          até <input type="date" name="ate" defaultValue={sp.ate} />
        </label>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Filtrar</button>
      </form>
      <Tabela cabecalho={["Vencimento", "Cliente", "Contrato", "Parcela", "Valor", "Saldo", "Meio", "Situação", ""]} vazio="Nenhuma parcela nesse filtro.">
        {parcelas.map((p) => (
          <tr key={p.id} className="hover:bg-slate-50">
            <Td>
              {data(p.vencimento)}
              {p.vencida && <span className="ml-1 text-xs text-red-700">({p.dias_atraso} d)</span>}
            </Td>
            <Td>
              <Link href={`/clientes/${p.cliente_id}`} className="hover:underline">
                {p.cliente_nome}
              </Link>
            </Td>
            <Td>
              <Link href={`/contratos/${p.contrato_id}`} className="text-marca-700 hover:underline">
                {p.contrato_numero}
              </Link>
            </Td>
            <Td>{p.numero}</Td>
            <Td>{moeda(p.valor)}</Td>
            <Td>{moeda(p.saldo)}</Td>
            <Td>{ROTULO_MEIO[p.meio_pagamento]}</Td>
            <Td>
              <SeloParcela status={p.status} vencida={p.vencida} />
            </Td>
            <Td>
              {baixar && (
                <Link href={`/financeiro/receber/${p.id}`} className="text-marca-700 hover:underline">
                  {p.status === "aberta" || p.status === "parcial" ? "Dar baixa" : "Ver"}
                </Link>
              )}
            </Td>
          </tr>
        ))}
      </Tabela>
    </>
  );
}
