import type { Metadata } from "next";
import { Alertas, Cabecalho, LinkBotao, Vazio } from "@/components/ui";
import { exigirPerfil, PAPEIS_COMERCIAL } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { hojeISO } from "@/lib/formato";
import { FormContrato } from "./form-contrato";
import { criarContrato } from "../actions";

export const metadata: Metadata = { title: "Novo contrato" };

export default async function NovoContrato({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const sp = await searchParams;
  const supabase = await criarClienteServidor();
  const [{ data: clientes }, { data: servicos }, origemRes] = await Promise.all([
    supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("servicos").select("id, nome, preco, qtd_sessoes, qtd_horas, duracao_meses").eq("ativo", true).order("nome"),
    sp.renovar
      ? supabase.from("contratos").select("id, numero, cliente_id, servico_id, valor_total, sessoes_contratadas").eq("id", sp.renovar).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const origem = origemRes.data;

  return (
    <>
      <Cabecalho titulo={origem ? `Renovar ${origem.numero}` : "Novo contrato"} descricao="As parcelas são geradas automaticamente pela condição de pagamento." />
      <Alertas erro={sp.erro} />
      {!clientes?.length ? (
        <Vazio titulo="Cadastre um cliente primeiro" texto="Todo contrato pertence a um cliente." acao={<LinkBotao href="/clientes/novo">Novo cliente</LinkBotao>} />
      ) : (
        <FormContrato
          acao={criarContrato}
          clientes={clientes}
          servicos={(servicos ?? []).map((s) => ({ ...s, preco: Number(s.preco) }))}
          clienteInicial={origem?.cliente_id ?? sp.cliente}
          hoje={hojeISO()}
          origem={
            origem
              ? { id: origem.id, numero: origem.numero, servico_id: origem.servico_id, valor_total: Number(origem.valor_total), sessoes: origem.sessoes_contratadas }
              : null
          }
        />
      )}
    </>
  );
}
