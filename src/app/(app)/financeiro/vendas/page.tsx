import type { Metadata } from "next";
import { Alertas, Cabecalho, Cartao, Indicador, Tabela, Td } from "@/components/ui";
import { exigirPerfil, pode, PAPEIS_ESCRITA_FINANCEIRO, PAPEIS_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataHora, moeda, hojeISO } from "@/lib/formato";
import { ticketMedio } from "@/lib/indicadores";
import { importarVendas } from "../actions";
import { ImportarVendas } from "./importar";

export const metadata: Metadata = { title: "Vendas de cursos" };

export default async function VendasCursos({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil(...PAPEIS_FINANCEIRO);
  const sp = await searchParams;
  const mes = sp.mes ?? hojeISO().slice(0, 7);
  const [a, m] = mes.split("-").map(Number);
  const inicio = `${mes}-01T00:00:00-03:00`;
  const fim = new Date(Date.UTC(a, m, 1, 3)).toISOString(); // 1º dia do mês seguinte, 00:00 em Brasília
  const supabase = await criarClienteServidor();
  const [{ data: vendas }, { data: lotes }] = await Promise.all([
    supabase.from("vendas_produtos").select("id, data_hora, preco, taxa, valor_liquido, produtos_digitais(nome)").gte("data_hora", inicio).lt("data_hora", fim).order("data_hora", { ascending: false }),
    supabase.from("lotes_importacao").select("*").eq("tipo", "vendas_produtos").order("created_at", { ascending: false }).limit(10),
  ]);
  const lista = vendas ?? [];
  const bruto = lista.reduce((s, v) => s + Number(v.preco), 0);
  const liquido = lista.reduce((s, v) => s + Number(v.valor_liquido), 0);

  // agrupado por produto
  const porProduto = new Map<string, { qtd: number; bruto: number; liquido: number }>();
  for (const v of lista) {
    const nome = (v.produtos_digitais as unknown as { nome: string }).nome;
    const p = porProduto.get(nome) ?? { qtd: 0, bruto: 0, liquido: 0 };
    p.qtd++;
    p.bruto += Number(v.preco);
    p.liquido += Number(v.valor_liquido);
    porProduto.set(nome, p);
  }

  return (
    <>
      <Cabecalho titulo="Vendas de cursos" descricao="Vendas de produtos digitais. Entram no fluxo de caixa como receita realizada." />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <form className="mb-4 flex items-center gap-2 text-sm">
        <input type="month" name="mes" defaultValue={mes} />
        <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Ver mês</button>
      </form>
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Indicador rotulo="Vendas no mês" valor={String(lista.length)} />
        <Indicador rotulo="Faturamento bruto" valor={moeda(bruto)} />
        <Indicador rotulo="Faturamento líquido" valor={moeda(liquido)} />
        <Indicador rotulo="Ticket médio" valor={moeda(ticketMedio(bruto, lista.length))} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Cartao titulo="Por produto">
            <Tabela cabecalho={["Produto", "Vendas", "Bruto", "Líquido"]} vazio="Nenhuma venda neste mês.">
              {[...porProduto.entries()].map(([nome, p]) => (
                <tr key={nome}>
                  <Td>{nome}</Td>
                  <Td>{p.qtd}</Td>
                  <Td>{moeda(p.bruto)}</Td>
                  <Td>{moeda(p.liquido)}</Td>
                </tr>
              ))}
            </Tabela>
          </Cartao>
          <Cartao titulo="Vendas">
            <Tabela cabecalho={["Data", "Produto", "Preço", "Taxa", "Líquido"]} vazio="Nenhuma venda neste mês.">
              {lista.map((v) => (
                <tr key={v.id}>
                  <Td>{dataHora(v.data_hora)}</Td>
                  <Td>{(v.produtos_digitais as unknown as { nome: string }).nome}</Td>
                  <Td>{moeda(v.preco)}</Td>
                  <Td>{moeda(v.taxa)}</Td>
                  <Td>{moeda(v.valor_liquido)}</Td>
                </tr>
              ))}
            </Tabela>
          </Cartao>
        </div>
        <div className="space-y-6">
          {pode(perfil, PAPEIS_ESCRITA_FINANCEIRO) && (
            <Cartao titulo="Importar CSV">
              <p className="mb-3 text-xs text-slate-600">
                Colunas: Nome do Produto; Preço do Produto; Valor Liquido; Data de Venda (como nas abas mensais da planilha). Importar o mesmo arquivo de novo não duplica.
              </p>
              <ImportarVendas acao={importarVendas} />
            </Cartao>
          )}
          <Cartao titulo="Últimas importações">
            <ul className="space-y-2 text-sm">
              {(lotes ?? []).map((l) => (
                <li key={l.id}>
                  <p className="font-medium">{l.nome_arquivo}</p>
                  <p className="text-xs text-slate-500">
                    {dataHora(l.created_at)} · {l.linhas_ok} importadas · {l.linhas_erro} com erro
                  </p>
                </li>
              ))}
              {!lotes?.length && <li className="text-slate-500">Nenhuma importação ainda.</li>}
            </ul>
          </Cartao>
        </div>
      </div>
    </>
  );
}
