import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho, Tabela, Td, Selo } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataHora } from "@/lib/formato";

export const metadata: Metadata = { title: "Auditoria" };

const TABELAS = [
  "clientes", "contatos", "contratos", "aditivos", "parcelas", "recebimentos", "contas_pagar", "vendas_produtos",
  "mentorias", "sessoes_mentoria", "planos_acao", "metas_mentorado", "perfis", "servicos", "contas_bancarias",
];

/** Lista só os campos que mudaram entre antes e depois. */
function diferencas(antes: Record<string, unknown> | null, depois: Record<string, unknown> | null) {
  const ignorar = new Set(["updated_at", "created_at"]);
  const chaves = new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})]);
  return [...chaves]
    .filter((k) => !ignorar.has(k) && JSON.stringify(antes?.[k]) !== JSON.stringify(depois?.[k]))
    .map((k) => ({ campo: k, antes: antes?.[k], depois: depois?.[k] }));
}
const mostrar = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

export default async function Auditoria({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil("admin", "diretoria");
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("auditoria").select("*").order("id", { ascending: false }).range((pagina - 1) * 100, pagina * 100 - 1);
  if (sp.tabela) consulta = consulta.eq("tabela", sp.tabela);
  if (sp.registro) consulta = consulta.eq("registro_id", sp.registro);
  if (sp.usuario) consulta = consulta.eq("usuario_id", sp.usuario);
  if (sp.de) consulta = consulta.gte("ocorrido_em", `${sp.de}T00:00:00-03:00`);
  if (sp.ate) consulta = consulta.lte("ocorrido_em", `${sp.ate}T23:59:59-03:00`);
  const [{ data: eventos }, { data: usuarios }] = await Promise.all([consulta, supabase.from("perfis").select("id, nome").order("nome")]);
  const nomes = new Map((usuarios ?? []).map((u) => [u.id, u.nome]));

  return (
    <>
      <Cabecalho titulo="Auditoria" descricao="Toda inclusão, alteração e exclusão fica registrada com autor, data e valores anteriores. Os registros não podem ser apagados." />
      <form className="mb-4 flex flex-wrap items-end gap-2 text-sm">
        <select name="tabela" defaultValue={sp.tabela ?? ""}>
          <option value="">Todas as tabelas</option>
          {TABELAS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select name="usuario" defaultValue={sp.usuario ?? ""}>
          <option value="">Todos os usuários</option>
          {(usuarios ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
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
      <Tabela cabecalho={["Quando", "Quem", "Tabela", "Ação", "Mudanças"]} vazio="Nenhum evento nesse filtro.">
        {(eventos ?? []).map((e) => {
          const mudancas = diferencas(e.antes, e.depois);
          return (
            <tr key={e.id} className="align-top">
              <Td>{dataHora(e.ocorrido_em)}</Td>
              <Td>{e.usuario_id ? (nomes.get(e.usuario_id) ?? "—") : "Sistema"}</Td>
              <Td>
                <Link href={{ query: { tabela: e.tabela, registro: e.registro_id } }} className="text-marca-700 hover:underline">
                  {e.tabela}
                </Link>
              </Td>
              <Td>
                <Selo cor={e.acao === "INSERT" ? "verde" : e.acao === "DELETE" ? "vermelho" : "azul"}>
                  {e.acao === "INSERT" ? "Inclusão" : e.acao === "DELETE" ? "Exclusão" : "Alteração"}
                </Selo>
              </Td>
              <Td className="whitespace-normal text-xs">
                <ul className="max-w-xl space-y-0.5">
                  {mudancas.slice(0, 12).map((d) => (
                    <li key={d.campo}>
                      <span className="font-medium">{d.campo}</span>: {e.acao !== "INSERT" && <span className="text-red-700 line-through">{mostrar(d.antes)}</span>}{" "}
                      {e.acao !== "DELETE" && <span className="text-emerald-700">{mostrar(d.depois)}</span>}
                    </li>
                  ))}
                  {mudancas.length > 12 && <li className="text-slate-500">+ {mudancas.length - 12} campos</li>}
                </ul>
              </Td>
            </tr>
          );
        })}
      </Tabela>
      <div className="mt-4 flex justify-end gap-3 text-sm">
        {pagina > 1 && <Link href={{ query: { ...sp, pagina: pagina - 1 } }}>← Mais recentes</Link>}
        {(eventos?.length ?? 0) === 100 && <Link href={{ query: { ...sp, pagina: pagina + 1 } }}>Mais antigos →</Link>}
      </div>
    </>
  );
}
