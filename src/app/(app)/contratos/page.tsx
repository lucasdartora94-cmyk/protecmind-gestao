import type { Metadata } from "next";
import Link from "next/link";
import { Alertas, Cabecalho, LinkBotao, Tabela, Td, Selo } from "@/components/ui";
import { SeloContrato } from "@/components/selos";
import { exigirPerfil, pode, PAPEIS_COMERCIAL } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda } from "@/lib/formato";
import { ROTULO_MEIO, type MeioPagamento } from "@/lib/tipos";

export const metadata: Metadata = { title: "Contratos" };

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function PaginaContratos({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const sp = await searchParams;
  const status = sp.status ?? "ativo";
  const hoje = hojeISO();
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("contratos")
    .select("id, numero, descricao, valor_total, data_inicio, data_fim, status, meio_pagamento, num_parcelas, clientes(nome), servicos(nome)")
    .order("data_inicio", { ascending: false })
    .limit(200);
  if (status !== "todos") consulta = consulta.eq("status", status);
  if (sp.vencendo === "1") consulta = consulta.eq("status", "ativo").gte("data_fim", hoje).lte("data_fim", somarDias(hoje, 60));
  const { data: contratos, error } = await consulta;

  return (
    <>
      <Cabecalho
        titulo="Contratos"
        acoes={pode(perfil, PAPEIS_COMERCIAL) && <LinkBotao href="/contratos/novo">Novo contrato</LinkBotao>}
      />
      <Alertas erro={error ? "Não foi possível carregar os contratos." : sp.erro} ok={sp.ok} />
      <form className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <select name="status" defaultValue={status}>
          <option value="ativo">Ativos</option>
          <option value="encerrado">Encerrados</option>
          <option value="cancelado">Cancelados</option>
          <option value="todos">Todos</option>
        </select>
        <label className="flex items-center gap-1">
          <input type="checkbox" name="vencendo" value="1" defaultChecked={sp.vencendo === "1"} /> Vencendo em até 60 dias
        </label>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Filtrar</button>
      </form>
      <Tabela cabecalho={["Número", "Cliente", "Serviço", "Valor", "Pagamento", "Vigência", "Situação"]} vazio="Nenhum contrato nesse filtro.">
        {(contratos ?? []).map((c) => {
          const vencendo = c.status === "ativo" && c.data_fim && c.data_fim <= somarDias(hoje, 60);
          return (
            <tr key={c.id} className="hover:bg-slate-50">
              <Td>
                <Link href={`/contratos/${c.id}`} className="font-medium text-marca-700 hover:underline">
                  {c.numero}
                </Link>
              </Td>
              <Td>{(c.clientes as unknown as { nome: string } | null)?.nome}</Td>
              <Td>{(c.servicos as unknown as { nome: string } | null)?.nome ?? c.descricao ?? "—"}</Td>
              <Td>{moeda(c.valor_total)}</Td>
              <Td>
                {ROTULO_MEIO[c.meio_pagamento as MeioPagamento]} · {c.num_parcelas}x
              </Td>
              <Td>
                {data(c.data_inicio)} a {data(c.data_fim)} {vencendo && <Selo cor="amarelo">Vence em breve</Selo>}
              </Td>
              <Td>
                <SeloContrato status={c.status} />
              </Td>
            </tr>
          );
        })}
      </Tabela>
    </>
  );
}
