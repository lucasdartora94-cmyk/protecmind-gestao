import type { Metadata } from "next";
import Link from "next/link";
import { Alertas, Cabecalho, LinkBotao, Selo, Tabela, Td } from "@/components/ui";
import { SeloMentoria } from "@/components/selos";
import { exigirPerfil, pode } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataHora } from "@/lib/formato";
import type { MentoriaSaldo } from "@/lib/tipos";

export const metadata: Metadata = { title: "Mentorias" };

export default async function PaginaMentorias({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const sp = await searchParams;
  const status = sp.status ?? "ativa";
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("v_mentorias_saldo").select("*").order("mentorado_nome");
  if (status !== "todas") consulta = consulta.eq("status", status);
  if (sp.mentor) consulta = consulta.eq("mentor_id", sp.mentor);
  const [{ data, error }, { data: mentores }] = await Promise.all([
    consulta,
    supabase.from("perfis").select("id, nome").eq("papel", "mentor").eq("ativo", true).order("nome"),
  ]);
  const mentorias = (data ?? []) as MentoriaSaldo[];

  return (
    <>
      <Cabecalho
        titulo="Mentorias"
        descricao={perfil.papel === "mentor" ? "Suas mentorias." : undefined}
        acoes={pode(perfil, ["admin", "diretoria", "comercial"]) && <LinkBotao href="/mentorias/nova">Nova mentoria</LinkBotao>}
      />
      <Alertas erro={error ? "Não foi possível carregar as mentorias." : sp.erro} ok={sp.ok} />
      <form className="mb-4 flex flex-wrap gap-2 text-sm">
        <select name="status" defaultValue={status}>
          <option value="ativa">Ativas</option>
          <option value="pausada">Pausadas</option>
          <option value="concluida">Concluídas</option>
          <option value="cancelada">Canceladas</option>
          <option value="todas">Todas</option>
        </select>
        {perfil.papel !== "mentor" && (
          <select name="mentor" defaultValue={sp.mentor ?? ""}>
            <option value="">Todos os mentores</option>
            {(mentores ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        )}
        <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Filtrar</button>
      </form>
      <Tabela cabecalho={["Mentorado", "Cliente", "Programa", "Mentor", "Sessões", "Próxima sessão", "Situação"]} vazio="Nenhuma mentoria nesse filtro.">
        {mentorias.map((m) => (
          <tr key={m.id} className="hover:bg-slate-50">
            <Td>
              <Link href={`/mentorias/${m.id}`} className="font-medium text-marca-700 hover:underline">
                {m.mentorado_nome}
              </Link>
            </Td>
            <Td>{m.cliente_nome}</Td>
            <Td>{m.programa_nome ?? "—"}</Td>
            <Td>{m.mentor_nome ?? <Selo cor="amarelo">Sem mentor</Selo>}</Td>
            <Td>
              {m.sessoes_consumidas} de {m.sessoes_contratadas}
              {m.saldo_sessoes <= 0 ? (
                <span className="ml-2">
                  <Selo cor="vermelho">Sem saldo</Selo>
                </span>
              ) : m.saldo_sessoes <= 2 ? (
                <span className="ml-2">
                  <Selo cor="amarelo">Restam {m.saldo_sessoes}</Selo>
                </span>
              ) : null}
            </Td>
            <Td>{m.proxima_sessao ? dataHora(m.proxima_sessao) : "—"}</Td>
            <Td>
              <SeloMentoria status={m.status} />
            </Td>
          </tr>
        ))}
      </Tabela>
    </>
  );
}
