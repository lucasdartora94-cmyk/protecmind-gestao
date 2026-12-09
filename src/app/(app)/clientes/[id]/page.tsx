import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alertas, Cabecalho, Campo, Cartao, Dado, LinkBotao, Selo, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil, pode, PAPEIS_COMERCIAL, PAPEIS_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, documento, moeda } from "@/lib/formato";
import { formatarCep } from "@/lib/cep";
import type { Cliente, MentoriaSaldo, ParcelaView } from "@/lib/tipos";
import { SeloContrato, SeloParcela, SeloMentoria } from "@/components/selos";
import { adicionarContato, removerContato } from "../actions";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente360({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await criarClienteServidor();
  const verFinanceiro = pode(perfil, [...PAPEIS_FINANCEIRO, "comercial"]);

  const [{ data: cliente }, { data: contatos }, { data: contratos }, { data: mentorias }, parcelasRes] = await Promise.all([
    supabase.from("clientes").select("*").eq("id", id).maybeSingle(),
    supabase.from("contatos").select("*").eq("cliente_id", id).order("principal", { ascending: false }),
    supabase.from("contratos").select("id, numero, descricao, valor_total, data_inicio, data_fim, status").eq("cliente_id", id).order("data_inicio", { ascending: false }),
    supabase.from("v_mentorias_saldo").select("*").eq("cliente_id", id).order("data_inicio", { ascending: false }),
    verFinanceiro
      ? supabase.from("v_parcelas").select("*").eq("cliente_id", id).order("vencimento")
      : Promise.resolve({ data: [] as ParcelaView[] }),
  ]);
  if (!cliente) notFound();
  const c = cliente as Cliente;
  const parcelas = (parcelasRes.data ?? []) as ParcelaView[];
  const aReceber = parcelas.filter((p) => p.status === "aberta" || p.status === "parcial").reduce((s, p) => s + Number(p.saldo), 0);
  const vencido = parcelas.filter((p) => p.vencida).reduce((s, p) => s + Number(p.saldo), 0);
  const recebido = parcelas.reduce((s, p) => s + Number(p.valor_recebido), 0);
  const editar = pode(perfil, PAPEIS_COMERCIAL);

  return (
    <>
      <Cabecalho
        titulo={c.nome}
        descricao={[c.tipo === "PJ" ? "Pessoa jurídica" : "Pessoa física", documento(c.documento)].join(" · ")}
        acoes={
          editar && (
            <>
              <LinkBotao href={`/contratos/novo?cliente=${c.id}`}>Novo contrato</LinkBotao>
              <LinkBotao href={`/clientes/${c.id}/editar`} variante="secundario">
                Editar
              </LinkBotao>
            </>
          )
        }
      />
      <Alertas erro={sp.erro} ok={sp.ok} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Dados" className="self-start lg:col-span-1">
          <dl className="grid grid-cols-2 gap-4">
            <Dado rotulo="Situação">{c.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo>Inativo</Selo>}</Dado>
            <Dado rotulo="Origem">{c.origem}</Dado>
            <Dado rotulo="E-mail">{c.email}</Dado>
            <Dado rotulo="Telefone">{c.telefone}</Dado>
            <Dado rotulo="Endereço">{enderecoCompleto(c) || null}</Dado>
            <Dado rotulo="Segmento">{c.segmento}</Dado>
            <Dado rotulo="Cliente desde">{data(c.created_at)}</Dado>
          </dl>
          {c.observacoes && <p className="mt-4 whitespace-pre-line text-sm text-slate-700">{c.observacoes}</p>}
        </Cartao>

        <div className="space-y-6 lg:col-span-2">
          {verFinanceiro && (
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">Recebido</p>
                <p className="text-lg font-semibold">{moeda(recebido)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">A receber</p>
                <p className="text-lg font-semibold">{moeda(aReceber)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">Vencido</p>
                <p className={`text-lg font-semibold ${vencido > 0 ? "text-red-700" : ""}`}>{moeda(vencido)}</p>
              </div>
            </div>
          )}

          <Cartao titulo="Contratos">
            <Tabela cabecalho={["Número", "Descrição", "Valor", "Vigência", "Situação"]} vazio="Nenhum contrato.">
              {(contratos ?? []).map((ct) => (
                <tr key={ct.id}>
                  <Td>
                    <Link href={`/contratos/${ct.id}`} className="font-medium text-marca-700 hover:underline">
                      {ct.numero}
                    </Link>
                  </Td>
                  <Td className="max-w-64 truncate">{ct.descricao ?? "—"}</Td>
                  <Td>{moeda(ct.valor_total)}</Td>
                  <Td>
                    {data(ct.data_inicio)} a {data(ct.data_fim)}
                  </Td>
                  <Td>
                    <SeloContrato status={ct.status} />
                  </Td>
                </tr>
              ))}
            </Tabela>
          </Cartao>

          <Cartao titulo="Mentorias">
            <Tabela cabecalho={["Mentorado", "Programa", "Mentor", "Saldo de sessões", "Situação"]} vazio="Nenhuma mentoria.">
              {((mentorias ?? []) as MentoriaSaldo[]).map((m) => (
                <tr key={m.id}>
                  <Td>
                    <Link href={`/mentorias/${m.id}`} className="font-medium text-marca-700 hover:underline">
                      {m.mentorado_nome}
                    </Link>
                  </Td>
                  <Td>{m.programa_nome ?? "—"}</Td>
                  <Td>{m.mentor_nome ?? "—"}</Td>
                  <Td>
                    {m.saldo_sessoes} de {m.sessoes_contratadas}
                  </Td>
                  <Td>
                    <SeloMentoria status={m.status} />
                  </Td>
                </tr>
              ))}
            </Tabela>
          </Cartao>

          {verFinanceiro && (
            <Cartao titulo="Cobranças">
              <Tabela cabecalho={["Contrato", "Parcela", "Vencimento", "Valor", "Saldo", "Situação"]} vazio="Nenhuma cobrança.">
                {parcelas.map((p) => (
                  <tr key={p.id}>
                    <Td>{p.contrato_numero}</Td>
                    <Td>{p.numero}</Td>
                    <Td>{data(p.vencimento)}</Td>
                    <Td>{moeda(p.valor)}</Td>
                    <Td>{moeda(p.saldo)}</Td>
                    <Td>
                      <SeloParcela status={p.status} vencida={p.vencida} />
                    </Td>
                  </tr>
                ))}
              </Tabela>
            </Cartao>
          )}

          <Cartao titulo="Contatos">
            <ul className="divide-y divide-slate-100 text-sm">
              {(contatos ?? []).map((ct) => (
                <li key={ct.id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-medium">
                      {ct.nome} {ct.principal && <Selo cor="azul">Principal</Selo>}
                    </p>
                    <p className="text-slate-600">{[ct.cargo, ct.email, ct.telefone].filter(Boolean).join(" · ")}</p>
                  </div>
                  {editar && (
                    <form action={removerContato.bind(null, c.id, ct.id)}>
                      <BotaoEnviar variante="fantasma" confirmar="Remover este contato?">
                        Remover
                      </BotaoEnviar>
                    </form>
                  )}
                </li>
              ))}
              {!contatos?.length && <li className="py-2 text-slate-500">Nenhum contato cadastrado.</li>}
            </ul>
            {editar && (
              <form action={adicionarContato.bind(null, c.id)} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
                <Campo rotulo="Nome">
                  <input name="nome" required />
                </Campo>
                <Campo rotulo="Cargo">
                  <input name="cargo" />
                </Campo>
                <Campo rotulo="E-mail">
                  <input name="email" type="email" />
                </Campo>
                <Campo rotulo="Telefone">
                  <input name="telefone" />
                </Campo>
                <div className="flex items-center justify-end gap-4 sm:col-span-4">
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" name="principal" /> Principal
                  </label>
                  <BotaoEnviar variante="secundario">Adicionar</BotaoEnviar>
                </div>
              </form>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}

function enderecoCompleto(c: Cliente) {
  return [
    [c.logradouro, c.numero].filter(Boolean).join(", "),
    c.complemento,
    c.bairro,
    [c.cidade, c.uf].filter(Boolean).join(" / "),
    c.cep ? `CEP ${formatarCep(c.cep)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
