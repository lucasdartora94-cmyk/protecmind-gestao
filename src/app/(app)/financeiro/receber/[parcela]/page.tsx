import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alertas, Cabecalho, Campo, Cartao, Dado, Grade, Tabela, Td, Selo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { SeloParcela } from "@/components/selos";
import { exigirPerfil, PAPEIS_ESCRITA_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { data, hojeISO, moeda } from "@/lib/formato";
import { ROTULO_MEIO, type MeioPagamento, type ParcelaView } from "@/lib/tipos";
import { cancelarParcela, registrarRecebimento } from "../../actions";

export const metadata: Metadata = { title: "Baixa de parcela" };

export default async function BaixaParcela({ params, searchParams }: { params: Promise<{ parcela: string }>; searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const [{ parcela: id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await criarClienteServidor();
  const [{ data: parcela }, { data: recebimentos }, { data: contas }] = await Promise.all([
    supabase.from("v_parcelas").select("*").eq("id", id).maybeSingle(),
    supabase.from("recebimentos").select("*, contas_bancarias(nome)").eq("parcela_id", id).order("data_pagamento"),
    supabase.from("contas_bancarias").select("id, nome").eq("ativa", true).order("nome"),
  ]);
  if (!parcela) notFound();
  const p = parcela as ParcelaView;
  const aberta = p.status === "aberta" || p.status === "parcial";
  const temPagamento = (recebimentos ?? []).some((r) => r.tipo === "pagamento");

  return (
    <>
      <Cabecalho
        titulo={`Parcela ${p.numero} · ${p.contrato_numero}`}
        descricao={p.cliente_nome}
        acoes={
          <Link href={`/contratos/${p.contrato_id}`} className="text-sm text-marca-700 hover:underline">
            Ver contrato
          </Link>
        }
      />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Parcela">
          <dl className="grid grid-cols-2 gap-4">
            <Dado rotulo="Situação">
              <SeloParcela status={p.status} vencida={p.vencida} />
            </Dado>
            <Dado rotulo="Vencimento">{data(p.vencimento)}</Dado>
            <Dado rotulo="Valor">{moeda(p.valor)}</Dado>
            <Dado rotulo="Recebido">{moeda(p.valor_recebido)}</Dado>
            <Dado rotulo="Saldo">{moeda(p.saldo)}</Dado>
            <Dado rotulo="Meio previsto">{ROTULO_MEIO[p.meio_pagamento]}</Dado>
          </dl>
        </Cartao>

        <div className="space-y-6 lg:col-span-2">
          {aberta && (
            <Cartao titulo="Registrar pagamento">
              <form action={registrarRecebimento.bind(null, p.id)} className="space-y-4">
                <input type="hidden" name="tipo" value="pagamento" />
                <Grade colunas={3}>
                  <Campo rotulo="Meio">
                    <select name="meio_pagamento" defaultValue={p.meio_pagamento} required>
                      {Object.entries(ROTULO_MEIO).map(([v, r]) => (
                        <option key={v} value={v}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo="Data do pagamento">
                    <input type="date" name="data_pagamento" defaultValue={hojeISO()} required />
                  </Campo>
                  <Campo rotulo="Valor pago (R$)">
                    <input name="valor_bruto" inputMode="decimal" defaultValue={String(p.saldo).replace(".", ",")} required />
                  </Campo>
                  <Campo rotulo="Taxas (R$)" dica="Tarifa do boleto, do PIX ou da maquininha.">
                    <input name="taxas" inputMode="decimal" defaultValue="0" />
                  </Campo>
                  <Campo rotulo="Data de liquidação" dica="Quando o dinheiro cai na conta (cartão).">
                    <input type="date" name="data_liquidacao" />
                  </Campo>
                  <Campo rotulo="Conta bancária">
                    <select name="conta_bancaria_id" defaultValue="">
                      <option value="">Não informada</option>
                      {(contas ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo="Identificador da transação" dica="E2E do PIX, nosso número do boleto ou NSU do cartão.">
                    <input name="id_externo" />
                  </Campo>
                  <Campo rotulo="Comprovante" dica="PDF ou imagem, até 5 MB." className="sm:col-span-2">
                    <input type="file" name="comprovante" accept="application/pdf,image/png,image/jpeg,image/webp" />
                  </Campo>
                </Grade>
                <Campo rotulo="Observação">
                  <input name="observacao" />
                </Campo>
                <BotaoEnviar>Registrar pagamento</BotaoEnviar>
              </form>
            </Cartao>
          )}

          <Cartao titulo="Recebimentos">
            <Tabela cabecalho={["Data", "Tipo", "Meio", "Bruto", "Taxas", "Líquido", "Liquidação", "Comprovante"]} vazio="Nenhum recebimento registrado.">
              {(recebimentos ?? []).map((r) => (
                <tr key={r.id}>
                  <Td>{data(r.data_pagamento)}</Td>
                  <Td>{r.tipo === "pagamento" ? <Selo cor="verde">Pagamento</Selo> : <Selo cor="vermelho">{r.tipo === "estorno" ? "Estorno" : "Chargeback"}</Selo>}</Td>
                  <Td>{ROTULO_MEIO[r.meio_pagamento as MeioPagamento]}</Td>
                  <Td>{moeda(r.valor_bruto)}</Td>
                  <Td>{moeda(r.taxas)}</Td>
                  <Td>{moeda(r.valor_liquido)}</Td>
                  <Td>{data(r.data_liquidacao)}</Td>
                  <Td>
                    {r.comprovante_path ? (
                      <a href={`/api/arquivo?caminho=${encodeURIComponent(r.comprovante_path)}`} target="_blank" className="text-marca-700 hover:underline">
                        Abrir
                      </a>
                    ) : (
                      (r.id_externo ?? "—")
                    )}
                  </Td>
                </tr>
              ))}
            </Tabela>
          </Cartao>

          {temPagamento && (
            <Cartao titulo="Estorno ou chargeback">
              <form action={registrarRecebimento.bind(null, p.id)} className="grid gap-3 sm:grid-cols-5">
                <Campo rotulo="Tipo">
                  <select name="tipo">
                    <option value="estorno">Estorno</option>
                    <option value="chargeback">Chargeback</option>
                  </select>
                </Campo>
                <Campo rotulo="Meio">
                  <select name="meio_pagamento" defaultValue={p.meio_pagamento}>
                    {Object.entries(ROTULO_MEIO).map(([v, r]) => (
                      <option key={v} value={v}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Data">
                  <input type="date" name="data_pagamento" defaultValue={hojeISO()} required />
                </Campo>
                <Campo rotulo="Valor (R$)">
                  <input name="valor_bruto" inputMode="decimal" required />
                </Campo>
                <div className="flex items-end">
                  <BotaoEnviar variante="perigo" confirmar="Registrar estorno? A parcela volta a ficar em aberto pelo valor estornado.">
                    Registrar
                  </BotaoEnviar>
                </div>
                <Campo rotulo="Observação" className="sm:col-span-5">
                  <input name="observacao" />
                </Campo>
              </form>
            </Cartao>
          )}

          {p.status === "aberta" && (
            <Cartao titulo="Cancelar parcela">
              <form action={cancelarParcela.bind(null, p.id)} className="flex items-end gap-2">
                <Campo rotulo="Motivo" className="flex-1">
                  <input name="motivo" required />
                </Campo>
                <BotaoEnviar variante="perigo" confirmar="Cancelar esta parcela?">
                  Cancelar parcela
                </BotaoEnviar>
              </form>
            </Cartao>
          )}
        </div>
      </div>
    </>
  );
}
