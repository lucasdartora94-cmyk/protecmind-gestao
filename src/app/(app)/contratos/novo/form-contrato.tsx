"use client";
import { useMemo, useState } from "react";
import { Campo, Grade, Tabela, Td } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { simularParcelas } from "@/lib/parcelas";
import { data, moeda } from "@/lib/formato";
import { ROTULO_MEIO } from "@/lib/tipos";

interface Opcao {
  id: string;
  nome: string;
}
interface Servico extends Opcao {
  preco: number;
  qtd_sessoes: number | null;
  qtd_horas: number | null;
  duracao_meses: number | null;
}

function lerValor(t: string) {
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : 0;
}

export function FormContrato({
  acao,
  clientes,
  servicos,
  clienteInicial,
  hoje,
  origem,
}: {
  acao: (fd: FormData) => Promise<void>;
  clientes: Opcao[];
  servicos: Servico[];
  clienteInicial?: string;
  hoje: string;
  origem?: { id: string; numero: string; servico_id: string | null; valor_total: number; sessoes: number | null } | null;
}) {
  const [servicoId, setServicoId] = useState(origem?.servico_id ?? "");
  const [valor, setValor] = useState(origem ? String(origem.valor_total) : "");
  const [parcelas, setParcelas] = useState("1");
  const [vencimento, setVencimento] = useState(hoje);
  const [sessoes, setSessoes] = useState(origem?.sessoes ? String(origem.sessoes) : "");
  const [horas, setHoras] = useState("");

  const simulacao = useMemo(() => {
    const n = Number(parcelas);
    if (!Number.isInteger(n) || n < 1 || n > 60 || !vencimento) return [];
    return simularParcelas(lerValor(valor), n, vencimento);
  }, [valor, parcelas, vencimento]);

  function escolherServico(id: string) {
    setServicoId(id);
    const s = servicos.find((x) => x.id === id);
    if (!s) return;
    if (!valor) setValor(String(s.preco));
    if (s.qtd_sessoes) setSessoes(String(s.qtd_sessoes));
    if (s.qtd_horas) setHoras(String(s.qtd_horas));
  }

  return (
    <form action={acao} className="space-y-6">
      {origem && <input type="hidden" name="contrato_origem_id" value={origem.id} />}
      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {origem && <p className="text-sm text-slate-600">Renovação do contrato {origem.numero}.</p>}
        <Grade colunas={3}>
          <Campo rotulo="Cliente">
            <select name="cliente_id" defaultValue={clienteInicial ?? ""} required>
              <option value="" disabled>
                Escolha…
              </option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Serviço">
            <select name="servico_id" value={servicoId} onChange={(e) => escolherServico(e.target.value)}>
              <option value="">Sem serviço do catálogo</option>
              {servicos.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Valor total (R$)">
            <input name="valor_total" value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" required placeholder="0,00" />
          </Campo>
          <Campo rotulo="Início da vigência">
            <input name="data_inicio" type="date" defaultValue={hoje} required />
          </Campo>
          <Campo rotulo="Fim da vigência">
            <input name="data_fim" type="date" />
          </Campo>
          <Campo rotulo="Sessões contratadas">
            <input name="sessoes_contratadas" type="number" min={1} value={sessoes} onChange={(e) => setSessoes(e.target.value)} />
          </Campo>
          <Campo rotulo="Horas contratadas">
            <input name="horas_contratadas" inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} />
          </Campo>
        </Grade>
        <Campo rotulo="Descrição / escopo">
          <textarea name="descricao" rows={2} />
        </Campo>
      </div>

      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold">Condição de pagamento</h2>
        <Grade colunas={3}>
          <Campo rotulo="Meio de pagamento">
            <select name="meio_pagamento" required defaultValue="pix">
              {Object.entries(ROTULO_MEIO).map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Parcelas">
            <input name="num_parcelas" type="number" min={1} max={60} value={parcelas} onChange={(e) => setParcelas(e.target.value)} required />
          </Campo>
          <Campo rotulo="Primeiro vencimento">
            <input name="primeiro_vencimento" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
          </Campo>
        </Grade>
        {simulacao.length > 0 && (
          <Tabela cabecalho={["Parcela", "Vencimento", "Valor"]}>
            {simulacao.map((p) => (
              <tr key={p.numero}>
                <Td>{p.numero}</Td>
                <Td>{data(p.vencimento)}</Td>
                <Td>{moeda(p.valor)}</Td>
              </tr>
            ))}
          </Tabela>
        )}
        <Campo rotulo="Observações">
          <textarea name="observacoes" rows={2} />
        </Campo>
      </div>
      <div className="flex justify-end">
        <BotaoEnviar>Criar contrato e gerar parcelas</BotaoEnviar>
      </div>
    </form>
  );
}
