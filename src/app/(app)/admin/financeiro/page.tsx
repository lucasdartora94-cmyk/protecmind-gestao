import type { Metadata } from "next";
import { Alertas, Cabecalho, Campo, Cartao, Selo, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda } from "@/lib/formato";
import { alternarAtivoFinanceiro, salvarCategoria, salvarContaBancaria } from "../actions";

export const metadata: Metadata = { title: "Contas e categorias" };

export default async function AdminFinanceiro({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil("admin", "financeiro");
  const sp = await searchParams;
  const supabase = await criarClienteServidor();
  const [{ data: contas }, { data: categorias }] = await Promise.all([
    supabase.from("contas_bancarias").select("*").order("nome"),
    supabase.from("categorias_financeiras").select("*").order("tipo").order("nome"),
  ]);

  return (
    <>
      <Cabecalho titulo="Contas e categorias" descricao="Contas bancárias com saldo inicial (ponto de partida do fluxo de caixa) e categorias de entrada e saída." />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Contas bancárias">
          <Tabela cabecalho={["Conta", "Banco", "Saldo inicial", "Em", ""]} vazio="Nenhuma conta cadastrada.">
            {(contas ?? []).map((c) => (
              <tr key={c.id}>
                <Td className="font-medium">
                  {c.nome} {!c.ativa && <Selo>Inativa</Selo>}
                </Td>
                <Td>{[c.banco, c.agencia && `ag. ${c.agencia}`, c.conta].filter(Boolean).join(" · ") || "—"}</Td>
                <Td>{moeda(c.saldo_inicial)}</Td>
                <Td>{data(c.data_saldo_inicial)}</Td>
                <Td>
                  <form action={alternarAtivoFinanceiro.bind(null, "contas_bancarias", c.id, !c.ativa)}>
                    <BotaoEnviar variante="fantasma">{c.ativa ? "Desativar" : "Reativar"}</BotaoEnviar>
                  </form>
                </Td>
              </tr>
            ))}
          </Tabela>
          <form action={salvarContaBancaria} className="mt-4 grid gap-3 sm:grid-cols-3">
            <Campo rotulo="Nome">
              <input name="nome" placeholder="ex.: Sicredi PJ" required />
            </Campo>
            <Campo rotulo="Banco">
              <input name="banco" />
            </Campo>
            <Campo rotulo="Agência">
              <input name="agencia" />
            </Campo>
            <Campo rotulo="Conta">
              <input name="conta" />
            </Campo>
            <Campo rotulo="Saldo inicial (R$)">
              <input name="saldo_inicial" inputMode="decimal" defaultValue="0" />
            </Campo>
            <Campo rotulo="Data do saldo">
              <input type="date" name="data_saldo_inicial" defaultValue={hojeISO()} />
            </Campo>
            <div>
              <BotaoEnviar>Cadastrar conta</BotaoEnviar>
            </div>
          </form>
        </Cartao>

        <Cartao titulo="Categorias financeiras">
          <Tabela cabecalho={["Categoria", "Tipo", ""]}>
            {(categorias ?? []).map((c) => (
              <tr key={c.id}>
                <Td>
                  {c.nome} {!c.ativa && <Selo>Inativa</Selo>}
                </Td>
                <Td>{c.tipo === "entrada" ? <Selo cor="verde">Entrada</Selo> : <Selo cor="vermelho">Saída</Selo>}</Td>
                <Td>
                  <form action={alternarAtivoFinanceiro.bind(null, "categorias_financeiras", c.id, !c.ativa)}>
                    <BotaoEnviar variante="fantasma">{c.ativa ? "Desativar" : "Reativar"}</BotaoEnviar>
                  </form>
                </Td>
              </tr>
            ))}
          </Tabela>
          <form action={salvarCategoria} className="mt-4 flex flex-wrap items-end gap-2">
            <Campo rotulo="Nome" className="flex-1">
              <input name="nome" required />
            </Campo>
            <Campo rotulo="Tipo">
              <select name="tipo">
                <option value="saida">Saída</option>
                <option value="entrada">Entrada</option>
              </select>
            </Campo>
            <BotaoEnviar variante="secundario">Adicionar</BotaoEnviar>
          </form>
        </Cartao>
      </div>
    </>
  );
}
