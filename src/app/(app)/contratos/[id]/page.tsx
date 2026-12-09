import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alertas, Cabecalho, Campo, Cartao, Dado, Grade, LinkBotao, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { SeloContrato, SeloParcela } from "@/components/selos";
import { exigirPerfil, pode, PAPEIS_COMERCIAL, PAPEIS_ESCRITA_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, moeda, numero } from "@/lib/formato";
import { ROTULO_MEIO, type Contrato, type ParcelaView } from "@/lib/tipos";
import { cancelarContrato, encerrarContrato, registrarAditivo, registrarNfse } from "../actions";

export const metadata: Metadata = { title: "Contrato" };

export default async function DetalheContrato({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await criarClienteServidor();
  const verParcelas = pode(perfil, [...PAPEIS_COMERCIAL]);
  const [{ data: contrato }, { data: aditivos }, parcelasRes, { data: mentorias }] = await Promise.all([
    supabase.from("contratos").select("*, clientes(id, nome), servicos(nome)").eq("id", id).maybeSingle(),
    supabase.from("aditivos").select("*").eq("contrato_id", id).order("created_at"),
    verParcelas ? supabase.from("v_parcelas").select("*").eq("contrato_id", id).order("numero") : Promise.resolve({ data: [] }),
    supabase.from("v_mentorias_saldo").select("id, mentorado_nome, saldo_sessoes, sessoes_contratadas").eq("contrato_id", id),
  ]);
  if (!contrato) notFound();
  const c = contrato as Contrato & { clientes: { id: string; nome: string }; servicos: { nome: string } | null };
  const parcelas = (parcelasRes.data ?? []) as ParcelaView[];
  const recebido = parcelas.reduce((s, p) => s + Number(p.valor_recebido), 0);
  const emAberto = parcelas.filter((p) => p.status === "aberta" || p.status === "parcial").reduce((s, p) => s + Number(p.saldo), 0);
  const editar = pode(perfil, PAPEIS_COMERCIAL) && c.status === "ativo";
  const baixar = pode(perfil, PAPEIS_ESCRITA_FINANCEIRO);

  return (
    <>
      <Cabecalho
        titulo={`Contrato ${c.numero}`}
        descricao={c.clientes.nome}
        acoes={
          <>
            <LinkBotao href={`/clientes/${c.clientes.id}`} variante="secundario">
              Ver cliente
            </LinkBotao>
            {pode(perfil, PAPEIS_COMERCIAL) && c.status !== "cancelado" && (
              <LinkBotao href={`/contratos/novo?renovar=${c.id}`} variante="secundario">
                Renovar
              </LinkBotao>
            )}
            {c.sessoes_contratadas && pode(perfil, ["admin", "diretoria", "comercial"]) && (
              <LinkBotao href={`/mentorias/nova?contrato=${c.id}`}>Iniciar mentoria</LinkBotao>
            )}
          </>
        }
      />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Dados do contrato">
          <dl className="grid grid-cols-2 gap-4">
            <Dado rotulo="Situação">
              <SeloContrato status={c.status} />
            </Dado>
            <Dado rotulo="Serviço">{c.servicos?.nome ?? "—"}</Dado>
            <Dado rotulo="Valor total">{moeda(c.valor_total)}</Dado>
            <Dado rotulo="Pagamento">
              {ROTULO_MEIO[c.meio_pagamento]} em {c.num_parcelas}x
            </Dado>
            <Dado rotulo="Início">{data(c.data_inicio)}</Dado>
            <Dado rotulo="Fim">{data(c.data_fim)}</Dado>
            <Dado rotulo="Sessões">{c.sessoes_contratadas ?? "—"}</Dado>
            <Dado rotulo="Horas">{c.horas_contratadas ? numero(Number(c.horas_contratadas)) : "—"}</Dado>
            {verParcelas && (
              <>
                <Dado rotulo="Recebido">{moeda(recebido)}</Dado>
                <Dado rotulo="Em aberto">{moeda(emAberto)}</Dado>
              </>
            )}
          </dl>
          {c.descricao && <p className="mt-4 whitespace-pre-line text-sm">{c.descricao}</p>}
          {c.motivo_cancelamento && <p className="mt-4 text-sm text-red-700">Motivo do cancelamento: {c.motivo_cancelamento}</p>}
          {!!mentorias?.length && (
            <div className="mt-4 border-t border-slate-100 pt-4 text-sm">
              <p className="mb-1 font-medium">Mentorias deste contrato</p>
              {mentorias.map((m) => (
                <Link key={m.id} href={`/mentorias/${m.id}`} className="block text-marca-700 hover:underline">
                  {m.mentorado_nome} · saldo {m.saldo_sessoes} de {m.sessoes_contratadas}
                </Link>
              ))}
            </div>
          )}
        </Cartao>

        <div className="space-y-6 lg:col-span-2">
          {verParcelas && (
            <Cartao titulo="Parcelas">
              <Tabela cabecalho={["#", "Vencimento", "Valor", "Recebido", "Meio", "NFS-e", "Situação", ""]} vazio="Sem parcelas.">
                {parcelas.map((p) => (
                  <tr key={p.id}>
                    <Td>{p.numero}</Td>
                    <Td>{data(p.vencimento)}</Td>
                    <Td>{moeda(p.valor)}</Td>
                    <Td>{moeda(p.valor_recebido)}</Td>
                    <Td>{ROTULO_MEIO[p.meio_pagamento]}</Td>
                    <Td>
                      {baixar ? (
                        <form action={registrarNfse.bind(null, p.id, c.id)} className="flex gap-1">
                          <input name="nfse_numero" defaultValue={p.nfse_numero ?? ""} className="w-24 py-1" aria-label="Número da NFS-e" />
                          <BotaoEnviar variante="fantasma">OK</BotaoEnviar>
                        </form>
                      ) : (
                        (p.nfse_numero ?? "—")
                      )}
                    </Td>
                    <Td>
                      <SeloParcela status={p.status} vencida={p.vencida} />
                    </Td>
                    <Td>
                      {baixar && p.status !== "cancelada" && (
                        <Link href={`/financeiro/receber/${p.id}`} className="text-marca-700 hover:underline">
                          {p.status === "paga" ? "Recebimentos" : "Dar baixa"}
                        </Link>
                      )}
                    </Td>
                  </tr>
                ))}
              </Tabela>
            </Cartao>
          )}

          <Cartao titulo="Aditivos">
            {aditivos?.length ? (
              <ul className="divide-y divide-slate-100 text-sm">
                {aditivos.map((a) => (
                  <li key={a.id} className="py-2">
                    <p className="font-medium">{a.descricao}</p>
                    <p className="text-slate-600">
                      {[
                        Number(a.valor) > 0 && `+ ${moeda(a.valor)}`,
                        a.nova_data_fim && `novo fim ${data(a.nova_data_fim)}`,
                        a.sessoes_adicionais > 0 && `+ ${a.sessoes_adicionais} sessões`,
                        Number(a.horas_adicionais) > 0 && `+ ${a.horas_adicionais} h`,
                        `em ${data(a.assinado_em)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nenhum aditivo.</p>
            )}
            {editar && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-marca-700">Registrar aditivo</summary>
                <form action={registrarAditivo.bind(null, c.id)} className="mt-4 space-y-4">
                  <Campo rotulo="Descrição">
                    <input name="descricao" required />
                  </Campo>
                  <Grade colunas={3}>
                    <Campo rotulo="Valor adicional (R$)">
                      <input name="valor" inputMode="decimal" placeholder="0,00" />
                    </Campo>
                    <Campo rotulo="Parcelas do aditivo">
                      <input name="num_parcelas" type="number" min={1} max={60} defaultValue={1} />
                    </Campo>
                    <Campo rotulo="1º vencimento do aditivo">
                      <input name="primeiro_vencimento" type="date" />
                    </Campo>
                    <Campo rotulo="Novo fim da vigência">
                      <input name="nova_data_fim" type="date" />
                    </Campo>
                    <Campo rotulo="Sessões adicionais">
                      <input name="sessoes_adicionais" type="number" min={0} />
                    </Campo>
                    <Campo rotulo="Horas adicionais">
                      <input name="horas_adicionais" inputMode="decimal" />
                    </Campo>
                  </Grade>
                  <BotaoEnviar>Registrar aditivo</BotaoEnviar>
                </form>
              </details>
            )}
          </Cartao>

          {editar && (
            <Cartao titulo="Encerrar ou cancelar">
              <div className="flex flex-wrap items-end gap-6">
                <form action={encerrarContrato.bind(null, c.id)}>
                  <BotaoEnviar variante="secundario" confirmar="Encerrar este contrato? Use quando o serviço foi concluído.">
                    Encerrar contrato
                  </BotaoEnviar>
                </form>
                <form action={cancelarContrato.bind(null, c.id)} className="flex flex-1 items-end gap-2">
                  <Campo rotulo="Motivo do cancelamento" className="flex-1">
                    <input name="motivo" required />
                  </Campo>
                  <BotaoEnviar variante="perigo" confirmar="Cancelar o contrato e as parcelas em aberto?">
                    Cancelar contrato
                  </BotaoEnviar>
                </form>
              </div>
            </Cartao>
          )}
        </div>
      </div>
    </>
  );
}
