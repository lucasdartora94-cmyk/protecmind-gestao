import type { Metadata } from "next";
import { Alertas, Cabecalho, Campo, Grade } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { hojeISO } from "@/lib/formato";
import { criarMentoria } from "../actions";

export const metadata: Metadata = { title: "Nova mentoria" };

export default async function NovaMentoria({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil("admin", "diretoria", "comercial");
  const sp = await searchParams;
  const supabase = await criarClienteServidor();
  const [{ data: clientes }, { data: programas }, { data: mentores }, contratoRes] = await Promise.all([
    supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("programas_mentoria").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("perfis").select("id, nome").eq("papel", "mentor").eq("ativo", true).order("nome"),
    sp.contrato
      ? supabase.from("contratos").select("id, numero, cliente_id, sessoes_contratadas, data_inicio, data_fim").eq("id", sp.contrato).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const contrato = contratoRes.data;
  const { data: contratos } = await supabase.from("contratos").select("id, numero, clientes(nome)").eq("status", "ativo").order("numero", { ascending: false });

  return (
    <>
      <Cabecalho titulo="Nova mentoria" descricao="Cada mentorado tem seu saldo de sessões, plano de ação e metas." />
      <Alertas erro={sp.erro} />
      <form action={criarMentoria} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <Grade colunas={3}>
          <Campo rotulo="Cliente">
            <select name="cliente_id" defaultValue={contrato?.cliente_id ?? ""} required>
              <option value="" disabled>
                Escolha…
              </option>
              {(clientes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Contrato">
            <select name="contrato_id" defaultValue={contrato?.id ?? ""}>
              <option value="">Sem contrato vinculado</option>
              {(contratos ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} · {(c.clientes as unknown as { nome: string } | null)?.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Programa">
            <select name="programa_id" defaultValue="">
              <option value="">Sem programa</option>
              {(programas ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Nome do mentorado">
            <input name="mentorado_nome" required />
          </Campo>
          <Campo rotulo="E-mail do mentorado">
            <input name="mentorado_email" type="email" />
          </Campo>
          <Campo rotulo="Mentor">
            <select name="mentor_id" defaultValue="">
              <option value="">Definir depois</option>
              {(mentores ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Sessões contratadas">
            <input name="sessoes_contratadas" type="number" min={0} defaultValue={contrato?.sessoes_contratadas ?? ""} required />
          </Campo>
          <Campo rotulo="Início">
            <input name="data_inicio" type="date" defaultValue={contrato?.data_inicio ?? hojeISO()} />
          </Campo>
          <Campo rotulo="Fim previsto">
            <input name="data_fim" type="date" defaultValue={contrato?.data_fim ?? ""} />
          </Campo>
        </Grade>
        <Campo rotulo="Objetivo da mentoria">
          <textarea name="objetivo" rows={3} />
        </Campo>
        {!mentores?.length && <p className="text-xs text-amber-700">Nenhum usuário com papel Mentor ainda. Ajuste em Administração › Usuários.</p>}
        <div className="flex justify-end">
          <BotaoEnviar>Criar mentoria</BotaoEnviar>
        </div>
      </form>
    </>
  );
}
