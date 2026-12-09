import type { Metadata } from "next";
import { Alertas, Cabecalho, Campo, Cartao, Grade, Indicador, Selo, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil, pode, PAPEIS_ESCRITA_FINANCEIRO, PAPEIS_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda } from "@/lib/formato";
import { cancelarConta, criarContaPagar, pagarConta } from "../actions";

export const metadata: Metadata = { title: "Contas a pagar" };

export default async function ContasPagar({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil(...PAPEIS_FINANCEIRO);
  const sp = await searchParams;
  const situacao = sp.situacao ?? "aberta";
  const hoje = hojeISO();
  const supabase = await criarClienteServidor();

  let consulta = supabase.from("contas_pagar").select("*, categorias_financeiras(nome)").order("vencimento").limit(500);
  if (situacao !== "todas") consulta = consulta.eq("status", situacao);
  if (sp.categoria) consulta = consulta.eq("categoria_id", sp.categoria);
  if (sp.de) consulta = consulta.gte("vencimento", sp.de);
  if (sp.ate) consulta = consulta.lte("vencimento", sp.ate);
  const [{ data: contas, error }, { data: categorias }, { data: bancos }, { data: abertas }] = await Promise.all([
    consulta,
    supabase.from("categorias_financeiras").select("id, nome").eq("tipo", "saida").eq("ativa", true).order("nome"),
    supabase.from("contas_bancarias").select("id, nome").eq("ativa", true).order("nome"),
    supabase.from("contas_pagar").select("valor, vencimento").eq("status", "aberta"),
  ]);
  const totalAberto = (abertas ?? []).reduce((s, c) => s + Number(c.valor), 0);
  const totalVencido = (abertas ?? []).filter((c) => c.vencimento < hoje).reduce((s, c) => s + Number(c.valor), 0);
  const escrever = pode(perfil, PAPEIS_ESCRITA_FINANCEIRO);

  return (
    <>
      <Cabecalho titulo="Contas a pagar" descricao="Despesas da empresa, incluindo o investimento em tráfego pago (categoria Tráfego pago)." />
      <Alertas erro={error ? "Não foi possível carregar as contas." : sp.erro} ok={sp.ok} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Indicador rotulo="Total em aberto" valor={moeda(totalAberto)} />
        <Indicador rotulo="Vencido" valor={moeda(totalVencido)} tom={totalVencido > 0 ? "ruim" : "neutro"} />
      </div>

      {escrever && (
        <Cartao titulo="Nova conta" className="mb-6">
          {!categorias?.length ? (
            <p className="text-sm text-slate-600">Cadastre categorias de saída em Administração › Contas e categorias.</p>
          ) : (
            <form action={criarContaPagar} className="space-y-4">
              <Grade colunas={4}>
                <Campo rotulo="Descrição">
                  <input name="descricao" required />
                </Campo>
                <Campo rotulo="Categoria">
                  <select name="categoria_id" required>
                    {categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Fornecedor">
                  <input name="fornecedor" />
                </Campo>
                <Campo rotulo="Valor (R$)">
                  <input name="valor" inputMode="decimal" required />
                </Campo>
                <Campo rotulo="Vencimento">
                  <input type="date" name="vencimento" defaultValue={hoje} required />
                </Campo>
                <label className="flex items-end gap-2 pb-2 text-sm">
                  <input type="checkbox" name="recorrente" /> Repetir todo mês
                </label>
                <Campo rotulo="Por quantos meses">
                  <input type="number" name="meses" min={1} max={60} defaultValue={12} />
                </Campo>
                <div className="flex items-end">
                  <BotaoEnviar>Cadastrar</BotaoEnviar>
                </div>
              </Grade>
            </form>
          )}
        </Cartao>
      )}

      <form className="mb-4 flex flex-wrap items-end gap-2 text-sm">
        <select name="situacao" defaultValue={situacao}>
          <option value="aberta">Em aberto</option>
          <option value="paga">Pagas</option>
          <option value="cancelada">Canceladas</option>
          <option value="todas">Todas</option>
        </select>
        <select name="categoria" defaultValue={sp.categoria ?? ""}>
          <option value="">Todas as categorias</option>
          {(categorias ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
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

      <Tabela cabecalho={["Vencimento", "Descrição", "Categoria", "Fornecedor", "Valor", "Situação", ""]} vazio="Nenhuma conta nesse filtro.">
        {(contas ?? []).map((c) => {
          const vencida = c.status === "aberta" && c.vencimento < hoje;
          return (
            <tr key={c.id} className="align-top">
              <Td>{data(c.vencimento)}</Td>
              <Td>
                {c.descricao}
                {c.grupo_recorrencia && <span className="ml-1 text-xs text-slate-500">(recorrente)</span>}
              </Td>
              <Td>{(c.categorias_financeiras as { nome: string } | null)?.nome}</Td>
              <Td>{c.fornecedor ?? "—"}</Td>
              <Td>
                {moeda(c.valor)}
                {c.valor_pago !== null && Number(c.valor_pago) !== Number(c.valor) && (
                  <span className="block text-xs text-slate-500">pago {moeda(c.valor_pago)}</span>
                )}
              </Td>
              <Td>
                {c.status === "paga" ? (
                  <Selo cor="verde">Paga em {data(c.data_pagamento)}</Selo>
                ) : c.status === "cancelada" ? (
                  <Selo>Cancelada</Selo>
                ) : vencida ? (
                  <Selo cor="vermelho">Vencida</Selo>
                ) : (
                  <Selo cor="azul">Em aberto</Selo>
                )}
                {c.comprovante_path && (
                  <a href={`/api/arquivo?caminho=${encodeURIComponent(c.comprovante_path)}`} target="_blank" className="ml-2 text-xs text-marca-700 hover:underline">
                    comprovante
                  </a>
                )}
              </Td>
              <Td>
                {escrever && c.status === "aberta" && (
                  <details>
                    <summary className="cursor-pointer text-marca-700">Pagar</summary>
                    <form action={pagarConta.bind(null, c.id)} className="mt-2 w-72 space-y-2 whitespace-normal">
                      <Campo rotulo="Data">
                        <input type="date" name="data_pagamento" defaultValue={hoje} required />
                      </Campo>
                      <Campo rotulo="Valor pago">
                        <input name="valor_pago" inputMode="decimal" defaultValue={String(c.valor).replace(".", ",")} required />
                      </Campo>
                      <Campo rotulo="Conta">
                        <select name="conta_bancaria_id" defaultValue="">
                          <option value="">Não informada</option>
                          {(bancos ?? []).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.nome}
                            </option>
                          ))}
                        </select>
                      </Campo>
                      <Campo rotulo="Comprovante">
                        <input type="file" name="comprovante" accept="application/pdf,image/png,image/jpeg,image/webp" />
                      </Campo>
                      <BotaoEnviar>Confirmar pagamento</BotaoEnviar>
                    </form>
                    <form action={cancelarConta.bind(null, c.id)} className="mt-3 flex w-72 gap-2">
                      <input name="motivo" placeholder="motivo para cancelar" required className="flex-1" />
                      <BotaoEnviar variante="fantasma">Cancelar</BotaoEnviar>
                    </form>
                  </details>
                )}
              </Td>
            </tr>
          );
        })}
      </Tabela>
    </>
  );
}
