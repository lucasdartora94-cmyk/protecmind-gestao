import type { Metadata } from "next";
import { Alertas, Cabecalho, Campo, Cartao, Grade, Selo, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil, pode } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { moeda } from "@/lib/formato";
import { ROTULO_COBRANCA, ROTULO_TIPO_SERVICO } from "@/lib/tipos";
import { alternarAtivo, criarProduto, criarPrograma, criarServico } from "./actions";

export const metadata: Metadata = { title: "Catálogo" };

export default async function PaginaCatalogo({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const sp = await searchParams;
  const editar = pode(perfil, ["admin", "diretoria"]);
  const supabase = await criarClienteServidor();
  const [{ data: servicos }, { data: produtos }, { data: programas }] = await Promise.all([
    supabase.from("servicos").select("*").order("ativo", { ascending: false }).order("nome"),
    supabase.from("produtos_digitais").select("*").order("ativo", { ascending: false }).order("nome"),
    supabase.from("programas_mentoria").select("*, servicos(nome)").order("ativo", { ascending: false }).order("nome"),
  ]);

  const BotaoAtivo = ({ tabela, id, ativo }: { tabela: "servicos" | "produtos_digitais" | "programas_mentoria"; id: string; ativo: boolean }) =>
    editar ? (
      <form action={alternarAtivo.bind(null, tabela, id, !ativo)}>
        <BotaoEnviar variante="fantasma">{ativo ? "Desativar" : "Reativar"}</BotaoEnviar>
      </form>
    ) : null;

  return (
    <>
      <Cabecalho titulo="Catálogo" descricao="Serviços, programas de mentoria e produtos digitais. Mudar o preço não altera contratos já feitos." />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <div className="space-y-8">
        <Cartao titulo="Serviços">
          <Tabela cabecalho={["Serviço", "Tipo", "Cobrança", "Preço", "Sessões / horas", "Situação", ""]} vazio="Nenhum serviço cadastrado.">
            {(servicos ?? []).map((s) => (
              <tr key={s.id}>
                <Td className="font-medium">{s.nome}</Td>
                <Td>{ROTULO_TIPO_SERVICO[s.tipo]}</Td>
                <Td>{ROTULO_COBRANCA[s.tipo_cobranca]}</Td>
                <Td>{moeda(s.preco)}</Td>
                <Td>{[s.qtd_sessoes && `${s.qtd_sessoes} sessões`, s.qtd_horas && `${s.qtd_horas} h`].filter(Boolean).join(" · ") || "—"}</Td>
                <Td>{s.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo>Inativo</Selo>}</Td>
                <Td>
                  <BotaoAtivo tabela="servicos" id={s.id} ativo={s.ativo} />
                </Td>
              </tr>
            ))}
          </Tabela>
          {editar && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-marca-700">Novo serviço</summary>
              <form action={criarServico} className="mt-4 space-y-4">
                <Grade colunas={3}>
                  <Campo rotulo="Nome">
                    <input name="nome" required />
                  </Campo>
                  <Campo rotulo="Tipo">
                    <select name="tipo" required>
                      {Object.entries(ROTULO_TIPO_SERVICO).map(([v, r]) => (
                        <option key={v} value={v}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo="Cobrança">
                    <select name="tipo_cobranca" required>
                      {Object.entries(ROTULO_COBRANCA).map(([v, r]) => (
                        <option key={v} value={v}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo="Preço (R$)">
                    <input name="preco" inputMode="decimal" required placeholder="0,00" />
                  </Campo>
                  <Campo rotulo="Quantidade de sessões">
                    <input name="qtd_sessoes" type="number" min={1} />
                  </Campo>
                  <Campo rotulo="Quantidade de horas">
                    <input name="qtd_horas" inputMode="decimal" />
                  </Campo>
                  <Campo rotulo="Duração (meses)">
                    <input name="duracao_meses" type="number" min={1} />
                  </Campo>
                </Grade>
                <Grade>
                  <Campo rotulo="Escopo">
                    <textarea name="escopo" rows={2} />
                  </Campo>
                  <Campo rotulo="Entregáveis">
                    <textarea name="entregaveis" rows={2} />
                  </Campo>
                </Grade>
                <BotaoEnviar>Cadastrar serviço</BotaoEnviar>
              </form>
            </details>
          )}
        </Cartao>

        <Cartao titulo="Programas de mentoria">
          <Tabela cabecalho={["Programa", "Formato", "Serviço", "Situação", ""]} vazio="Nenhum programa cadastrado.">
            {(programas ?? []).map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.nome}</Td>
                <Td>{p.em_grupo ? "Em grupo" : "Individual"}</Td>
                <Td>{(p.servicos as { nome: string } | null)?.nome ?? "—"}</Td>
                <Td>{p.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo>Inativo</Selo>}</Td>
                <Td>
                  <BotaoAtivo tabela="programas_mentoria" id={p.id} ativo={p.ativo} />
                </Td>
              </tr>
            ))}
          </Tabela>
          {editar && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-marca-700">Novo programa</summary>
              <form action={criarPrograma} className="mt-4 space-y-4">
                <Grade colunas={3}>
                  <Campo rotulo="Nome">
                    <input name="nome" required />
                  </Campo>
                  <Campo rotulo="Serviço vinculado">
                    <select name="servico_id">
                      <option value="">Nenhum</option>
                      {(servicos ?? []).filter((s) => s.ativo).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nome}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input type="checkbox" name="em_grupo" /> Mentoria em grupo
                  </label>
                </Grade>
                <Campo rotulo="Descrição">
                  <textarea name="descricao" rows={2} />
                </Campo>
                <BotaoEnviar>Cadastrar programa</BotaoEnviar>
              </form>
            </details>
          )}
        </Cartao>

        <Cartao titulo="Produtos digitais (cursos)">
          <Tabela cabecalho={["Produto", "Preço", "Plataforma de venda", "Situação", ""]} vazio="Nenhum produto. Eles também são criados ao importar vendas.">
            {(produtos ?? []).map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.nome}</Td>
                <Td>{moeda(p.preco)}</Td>
                <Td>{p.plataforma ?? "—"}</Td>
                <Td>{p.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo>Inativo</Selo>}</Td>
                <Td>
                  <BotaoAtivo tabela="produtos_digitais" id={p.id} ativo={p.ativo} />
                </Td>
              </tr>
            ))}
          </Tabela>
          {editar && (
            <form action={criarProduto} className="mt-4 grid gap-3 sm:grid-cols-4">
              <Campo rotulo="Nome">
                <input name="nome" required />
              </Campo>
              <Campo rotulo="Preço (R$)">
                <input name="preco" inputMode="decimal" required />
              </Campo>
              <Campo rotulo="Plataforma">
                <input name="plataforma" />
              </Campo>
              <div className="flex items-end">
                <BotaoEnviar variante="secundario">Adicionar produto</BotaoEnviar>
              </div>
            </form>
          )}
        </Cartao>
      </div>
    </>
  );
}
