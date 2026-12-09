import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alertas, Cabecalho, Campo, Cartao, Dado, Grade, Indicador, Selo, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { SeloMentoria, SeloSessao } from "@/components/selos";
import { exigirPerfil, pode } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, dataHora, instanteAtual } from "@/lib/formato";
import type { MentoriaSaldo } from "@/lib/tipos";
import {
  adicionarMeta,
  adicionarPlano,
  agendarSessao,
  atualizarMentoria,
  enviarMaterial,
  mudarStatusItem,
  registrarAvaliacao,
  registrarSessao,
} from "../actions";

export const metadata: Metadata = { title: "Mentoria" };

const ROTULO_ITEM: Record<string, string> = { pendente: "Pendente", em_andamento: "Em andamento", concluido: "Concluído", cancelado: "Cancelado" };
const COR_ITEM: Record<string, "cinza" | "azul" | "verde" | "vermelho"> = { pendente: "cinza", em_andamento: "azul", concluido: "verde", cancelado: "vermelho" };

function SeletorStatus({ acao, atual }: { acao: (fd: FormData) => Promise<void>; atual: string }) {
  return (
    <form action={acao} className="flex gap-1">
      <select name="status" defaultValue={atual} className="py-1 text-xs" aria-label="Situação">
        {Object.entries(ROTULO_ITEM).map(([v, r]) => (
          <option key={v} value={v}>
            {r}
          </option>
        ))}
      </select>
      <BotaoEnviar variante="fantasma">OK</BotaoEnviar>
    </form>
  );
}

export default async function DetalheMentoria({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await criarClienteServidor();
  const [{ data: mentoria }, { data: sessoes }, { data: planos }, { data: metas }, { data: avaliacoes }, { data: materiais }, { data: mentores }] = await Promise.all([
    supabase.from("v_mentorias_saldo").select("*").eq("id", id).maybeSingle(),
    supabase.from("sessoes_mentoria").select("*").eq("mentoria_id", id).order("inicio", { ascending: false }),
    supabase.from("planos_acao").select("*").eq("mentoria_id", id).order("created_at"),
    supabase.from("metas_mentorado").select("*").eq("mentoria_id", id).order("created_at"),
    supabase.from("avaliacoes_mentoria").select("*").eq("mentoria_id", id).order("created_at", { ascending: false }),
    supabase.from("documentos").select("*").eq("mentoria_id", id).order("created_at", { ascending: false }),
    supabase.from("perfis").select("id, nome").eq("papel", "mentor").eq("ativo", true).order("nome"),
  ]);
  if (!mentoria) notFound();
  const m = mentoria as MentoriaSaldo;
  const editar = pode(perfil, ["admin", "diretoria"]) || (perfil.papel === "mentor" && m.mentor_id === perfil.id);
  const autorizadoExcecao = pode(perfil, ["admin", "diretoria"]);
  const agora = instanteAtual();
  const mediaNotas = avaliacoes?.length ? avaliacoes.reduce((s, a) => s + a.nota, 0) / avaliacoes.length : null;

  return (
    <>
      <Cabecalho
        titulo={m.mentorado_nome}
        descricao={[m.programa_nome, m.cliente_nome].filter(Boolean).join(" · ")}
        acoes={
          <>
            <Link href={`/clientes/${m.cliente_id}`} className="text-sm text-marca-700 hover:underline">
              Ver cliente
            </Link>
            {m.contrato_id && (
              <Link href={`/contratos/${m.contrato_id}`} className="text-sm text-marca-700 hover:underline">
                Ver contrato
              </Link>
            )}
          </>
        }
      />
      <Alertas erro={sp.erro} ok={sp.ok} />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Indicador rotulo="Saldo de sessões" valor={`${m.saldo_sessoes} de ${m.sessoes_contratadas}`} tom={m.saldo_sessoes <= 0 ? "ruim" : "neutro"} />
        <Indicador rotulo="Sessões usadas" valor={String(m.sessoes_consumidas)} />
        <Indicador rotulo="Agendadas" valor={String(m.sessoes_agendadas)} detalhe={m.proxima_sessao ? `Próxima: ${dataHora(m.proxima_sessao)}` : undefined} />
        <Indicador rotulo="Avaliação média" valor={mediaNotas === null ? "não disponível" : mediaNotas.toFixed(1).replace(".", ",")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Cartao titulo="Mentoria">
            <dl className="grid grid-cols-2 gap-4">
              <Dado rotulo="Situação">
                <SeloMentoria status={m.status} />
              </Dado>
              <Dado rotulo="Mentor">{m.mentor_nome ?? "—"}</Dado>
              <Dado rotulo="Início">{data(m.data_inicio)}</Dado>
              <Dado rotulo="Fim previsto">{data(m.data_fim)}</Dado>
              <Dado rotulo="E-mail">{m.mentorado_email}</Dado>
            </dl>
            {m.objetivo && <p className="mt-4 whitespace-pre-line text-sm">{m.objetivo}</p>}
            {(editar || perfil.papel === "comercial") && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-marca-700">Editar</summary>
                <form action={atualizarMentoria.bind(null, m.id)} className="mt-3 space-y-3">
                  <Campo rotulo="Situação">
                    <select name="status" defaultValue={m.status}>
                      <option value="ativa">Ativa</option>
                      <option value="pausada">Pausada</option>
                      <option value="concluida">Concluída</option>
                      <option value="cancelada">Cancelada</option>
                    </select>
                  </Campo>
                  <Campo rotulo="Mentor">
                    <select name="mentor_id" defaultValue={m.mentor_id ?? ""}>
                      <option value="">Sem mentor</option>
                      {(mentores ?? []).map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nome}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo="Fim previsto">
                    <input type="date" name="data_fim" defaultValue={m.data_fim ?? ""} />
                  </Campo>
                  <Campo rotulo="Objetivo">
                    <textarea name="objetivo" rows={3} defaultValue={m.objetivo ?? ""} />
                  </Campo>
                  <BotaoEnviar>Salvar</BotaoEnviar>
                </form>
              </details>
            )}
          </Cartao>

          <Cartao titulo="Metas do mentorado">
            <ul className="space-y-3 text-sm">
              {(metas ?? []).map((g) => (
                <li key={g.id} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{g.descricao}</p>
                    <p className="text-xs text-slate-600">
                      {[g.indicador, g.valor_inicial && `de ${g.valor_inicial}`, g.valor_alvo && `para ${g.valor_alvo}`, g.prazo && `até ${data(g.prazo)}`]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                  </div>
                  {editar ? <SeletorStatus acao={mudarStatusItem.bind(null, "metas_mentorado", m.id, g.id)} atual={g.status} /> : <Selo cor={COR_ITEM[g.status]}>{ROTULO_ITEM[g.status]}</Selo>}
                </li>
              ))}
              {!metas?.length && <li className="text-slate-500">Nenhuma meta definida.</li>}
            </ul>
            {editar && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-marca-700">Nova meta</summary>
                <form action={adicionarMeta.bind(null, m.id)} className="mt-3 space-y-3">
                  <Campo rotulo="Meta">
                    <input name="descricao" required />
                  </Campo>
                  <Grade>
                    <Campo rotulo="Indicador">
                      <input name="indicador" placeholder="ex.: faturamento mensal" />
                    </Campo>
                    <Campo rotulo="Prazo">
                      <input type="date" name="prazo" />
                    </Campo>
                    <Campo rotulo="Valor inicial">
                      <input name="valor_inicial" />
                    </Campo>
                    <Campo rotulo="Valor alvo">
                      <input name="valor_alvo" />
                    </Campo>
                  </Grade>
                  <BotaoEnviar variante="secundario">Adicionar meta</BotaoEnviar>
                </form>
              </details>
            )}
          </Cartao>

          <Cartao titulo="Materiais">
            <ul className="space-y-2 text-sm">
              {(materiais ?? []).map((d) => (
                <li key={d.id}>
                  <a href={`/api/arquivo?caminho=${encodeURIComponent(d.storage_path)}`} target="_blank" className="text-marca-700 hover:underline">
                    {d.nome}
                  </a>
                  <span className="ml-2 text-xs text-slate-500">
                    {d.categoria} · {data(d.created_at)}
                  </span>
                </li>
              ))}
              {!materiais?.length && <li className="text-slate-500">Nenhum material.</li>}
            </ul>
            {editar && (
              <form action={enviarMaterial.bind(null, m.id, m.cliente_id)} className="mt-4 space-y-2">
                <input type="file" name="arquivo" accept="application/pdf,image/png,image/jpeg,image/webp" required />
                <div className="flex gap-2">
                  <input name="nome" placeholder="Nome (opcional)" className="flex-1" />
                  <BotaoEnviar variante="secundario">Enviar</BotaoEnviar>
                </div>
              </form>
            )}
          </Cartao>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Cartao titulo="Sessões">
            {editar && m.status === "ativa" && (
              <form action={agendarSessao.bind(null, m.id)} className="mb-4 grid gap-3 border-b border-slate-100 pb-4 sm:grid-cols-5">
                <Campo rotulo="Data e hora">
                  <input type="datetime-local" name="inicio" required />
                </Campo>
                <Campo rotulo="Duração (min)">
                  <input type="number" name="duracao_min" min={15} max={480} step={15} defaultValue={60} />
                </Campo>
                <Campo rotulo="Tema">
                  <input name="tema" />
                </Campo>
                <Campo rotulo="Link da reunião">
                  <input name="link_reuniao" type="url" />
                </Campo>
                <div className="flex flex-col justify-end gap-1">
                  {autorizadoExcecao && m.saldo_sessoes - m.sessoes_agendadas <= 0 && (
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name="excecao_saldo" /> Agendar sem saldo
                    </label>
                  )}
                  <BotaoEnviar>Agendar</BotaoEnviar>
                </div>
              </form>
            )}
            <ul className="divide-y divide-slate-100">
              {(sessoes ?? []).map((s) => {
                const comecou = Date.parse(s.inicio) <= agora;
                return (
                  <li key={s.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {dataHora(s.inicio)} · {s.duracao_min} min {s.tema && <span className="font-normal text-slate-600">· {s.tema}</span>}
                      </p>
                      <div className="flex items-center gap-2">
                        {s.consome_saldo && <span className="text-xs text-slate-500">consome saldo</span>}
                        {s.excecao_saldo && <Selo cor="amarelo">Exceção de saldo</Selo>}
                        <SeloSessao status={s.status} />
                      </div>
                    </div>
                    {s.link_reuniao && s.status === "agendada" && (
                      <a href={s.link_reuniao} target="_blank" rel="noreferrer" className="text-xs text-marca-700 hover:underline">
                        Link da reunião
                      </a>
                    )}
                    {s.resumo && <p className="mt-1 whitespace-pre-line text-slate-700">{s.resumo}</p>}
                    {s.motivo && <p className="mt-1 text-xs text-slate-500">Motivo: {s.motivo}</p>}
                    {editar && s.status === "agendada" && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-medium text-marca-700">Registrar resultado ou reagendar</summary>
                        <form action={registrarSessao.bind(null, m.id, s.id)} className="mt-3 space-y-3">
                          <Grade colunas={3}>
                            <Campo rotulo="Resultado">
                              <select name="status" defaultValue={comecou ? "realizada" : "agendada"}>
                                <option value="realizada" disabled={!comecou && !autorizadoExcecao}>
                                  Realizada
                                </option>
                                <option value="no_show">No-show (mentorado faltou)</option>
                                <option value="cancelada">Cancelada</option>
                                <option value="agendada">Reagendar</option>
                              </select>
                            </Campo>
                            <Campo rotulo="Nova data (reagendamento)">
                              <input type="datetime-local" name="novo_inicio" />
                            </Campo>
                            <Campo rotulo="Motivo (cancelamento, no-show ou reagendamento)">
                              <input name="motivo" />
                            </Campo>
                          </Grade>
                          <Campo rotulo="Tema">
                            <input name="tema" defaultValue={s.tema ?? ""} />
                          </Campo>
                          <Campo rotulo="Resumo da sessão">
                            <textarea name="resumo" rows={4} defaultValue={s.resumo ?? ""} />
                          </Campo>
                          <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" name="consome_saldo" /> No-show consome sessão do saldo
                          </label>
                          {!comecou && <p className="text-xs text-slate-500">A sessão só pode ser marcada como realizada depois do horário de início.</p>}
                          <BotaoEnviar>Salvar</BotaoEnviar>
                        </form>
                      </details>
                    )}
                    {editar && s.status === "realizada" && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-medium text-marca-700">Editar resumo</summary>
                        <form action={registrarSessao.bind(null, m.id, s.id)} className="mt-2 space-y-2">
                          <input type="hidden" name="status" value="realizada" />
                          <input name="tema" defaultValue={s.tema ?? ""} placeholder="Tema" className="w-full" />
                          <textarea name="resumo" rows={4} defaultValue={s.resumo ?? ""} className="w-full" />
                          <BotaoEnviar variante="secundario">Salvar resumo</BotaoEnviar>
                        </form>
                      </details>
                    )}
                  </li>
                );
              })}
              {!sessoes?.length && <li className="py-3 text-sm text-slate-500">Nenhuma sessão ainda.</li>}
            </ul>
          </Cartao>

          <Cartao titulo="Plano de ação">
            <Tabela cabecalho={["Ação", "Responsável", "Prazo", "Situação"]} vazio="Nenhuma ação no plano.">
              {(planos ?? []).map((p) => (
                <tr key={p.id}>
                  <Td className="whitespace-normal">{p.descricao}</Td>
                  <Td>{p.responsavel ?? "—"}</Td>
                  <Td className={p.prazo && p.status !== "concluido" && p.prazo < new Date().toISOString().slice(0, 10) ? "text-red-700" : ""}>{data(p.prazo)}</Td>
                  <Td>{editar ? <SeletorStatus acao={mudarStatusItem.bind(null, "planos_acao", m.id, p.id)} atual={p.status} /> : <Selo cor={COR_ITEM[p.status]}>{ROTULO_ITEM[p.status]}</Selo>}</Td>
                </tr>
              ))}
            </Tabela>
            {editar && (
              <form action={adicionarPlano.bind(null, m.id)} className="mt-4 grid gap-3 sm:grid-cols-5">
                <Campo rotulo="Ação" className="sm:col-span-2">
                  <input name="descricao" required />
                </Campo>
                <Campo rotulo="Responsável">
                  <input name="responsavel" defaultValue={m.mentorado_nome} />
                </Campo>
                <Campo rotulo="Prazo">
                  <input type="date" name="prazo" />
                </Campo>
                <div className="flex items-end">
                  <BotaoEnviar variante="secundario">Adicionar</BotaoEnviar>
                </div>
              </form>
            )}
          </Cartao>

          <Cartao titulo="Avaliações">
            <ul className="space-y-2 text-sm">
              {(avaliacoes ?? []).map((a) => (
                <li key={a.id}>
                  <span className="font-semibold">{a.nota}/10</span> <span className="text-xs text-slate-500">{data(a.created_at)}</span>
                  {a.comentario && <p className="text-slate-700">{a.comentario}</p>}
                </li>
              ))}
              {!avaliacoes?.length && <li className="text-slate-500">Nenhuma avaliação.</li>}
            </ul>
            {editar && (
              <form action={registrarAvaliacao.bind(null, m.id)} className="mt-4 grid gap-3 sm:grid-cols-6">
                <Campo rotulo="Nota (0 a 10)">
                  <input type="number" name="nota" min={0} max={10} required />
                </Campo>
                <Campo rotulo="Sessão">
                  <select name="sessao_id" defaultValue="">
                    <option value="">Geral</option>
                    {(sessoes ?? [])
                      .filter((s) => s.status === "realizada")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {data(s.inicio)}
                        </option>
                      ))}
                  </select>
                </Campo>
                <Campo rotulo="Comentário" className="sm:col-span-3">
                  <input name="comentario" />
                </Campo>
                <div className="flex items-end">
                  <BotaoEnviar variante="secundario">Registrar</BotaoEnviar>
                </div>
              </form>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}
