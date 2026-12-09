import type { Metadata } from "next";
import Link from "next/link";
import { Alertas, Cabecalho, LinkBotao, Selo, Tabela, Td } from "@/components/ui";
import { exigirPerfil, pode, PAPEIS_COMERCIAL } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { documento } from "@/lib/formato";
import type { Cliente } from "@/lib/tipos";

export const metadata: Metadata = { title: "Clientes" };

export default async function PaginaClientes({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const situacao = sp.situacao ?? "ativos";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const tamanho = 50;

  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("clientes")
    .select("*", { count: "exact" })
    .order("nome")
    .range((pagina - 1) * tamanho, pagina * tamanho - 1);
  if (situacao === "ativos") consulta = consulta.eq("ativo", true);
  if (situacao === "inativos") consulta = consulta.eq("ativo", false);
  if (sp.tipo === "PF" || sp.tipo === "PJ") consulta = consulta.eq("tipo", sp.tipo);
  if (q) {
    const digitos = q.replace(/\D/g, "");
    const termo = q.replace(/[%,()]/g, " ");
    consulta = digitos.length >= 3
      ? consulta.or(`nome.ilike.%${termo}%,documento.like.%${digitos}%`)
      : consulta.or(`nome.ilike.%${termo}%,nome_fantasia.ilike.%${termo}%,email.ilike.%${termo}%`);
  }
  const { data, count, error } = await consulta;
  const clientes = (data ?? []) as Cliente[];
  const total = count ?? 0;

  return (
    <>
      <Cabecalho
        titulo="Clientes"
        descricao={`${total} cliente(s) encontrados`}
        acoes={pode(perfil, PAPEIS_COMERCIAL) && <LinkBotao href="/clientes/novo">Novo cliente</LinkBotao>}
      />
      <Alertas erro={error ? "Não foi possível carregar os clientes. Tente de novo." : sp.erro} ok={sp.ok} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por nome, e-mail, CPF ou CNPJ" className="min-w-64 flex-1" />
        <select name="tipo" defaultValue={sp.tipo ?? ""}>
          <option value="">PF e PJ</option>
          <option value="PJ">Pessoa jurídica</option>
          <option value="PF">Pessoa física</option>
        </select>
        <select name="situacao" defaultValue={situacao}>
          <option value="ativos">Ativos</option>
          <option value="inativos">Inativos</option>
          <option value="todos">Todos</option>
        </select>
        <button className="rounded-md border border-slate-300 bg-white px-3 text-sm">Filtrar</button>
      </form>
      <Tabela
        cabecalho={["Nome", "Tipo", "CPF/CNPJ", "Contato", "Origem", "Situação"]}
        vazio={q ? "Nenhum cliente encontrado para essa busca." : "Nenhum cliente cadastrado ainda."}
      >
        {clientes.map((c) => (
          <tr key={c.id} className="hover:bg-slate-50">
            <Td>
              <Link href={`/clientes/${c.id}`} className="font-medium text-marca-700 hover:underline">
                {c.nome}
              </Link>
              {c.nome_fantasia && <span className="ml-2 text-xs text-slate-500">{c.nome_fantasia}</span>}
            </Td>
            <Td>{c.tipo}</Td>
            <Td>{documento(c.documento)}</Td>
            <Td>{c.email ?? c.telefone ?? "—"}</Td>
            <Td>{c.origem ?? "—"}</Td>
            <Td>{c.ativo ? <Selo cor="verde">Ativo</Selo> : <Selo>Inativo</Selo>}</Td>
          </tr>
        ))}
      </Tabela>
      {total > tamanho && (
        <div className="mt-4 flex justify-end gap-2 text-sm">
          {pagina > 1 && <Link href={{ query: { ...sp, pagina: pagina - 1 } }}>← Anterior</Link>}
          <span className="text-slate-500">
            Página {pagina} de {Math.ceil(total / tamanho)}
          </span>
          {pagina * tamanho < total && <Link href={{ query: { ...sp, pagina: pagina + 1 } }}>Próxima →</Link>}
        </div>
      )}
    </>
  );
}
