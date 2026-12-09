import type { Metadata } from "next";
import { Alertas, Cabecalho, Campo, Cartao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ROTULO_PAPEL, type Perfil } from "@/lib/tipos";
import { atualizarUsuario, convidarUsuario } from "../actions";

export const metadata: Metadata = { title: "Usuários" };

function SelectPapel({ valor }: { valor?: string }) {
  return (
    <select name="papel" defaultValue={valor ?? "comercial"}>
      {Object.entries(ROTULO_PAPEL).map(([v, r]) => (
        <option key={v} value={v}>
          {r}
        </option>
      ))}
    </select>
  );
}

export default async function Usuarios({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil("admin");
  const sp = await searchParams;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("perfis").select("*").order("ativo", { ascending: false }).order("nome");
  const conviteLigado = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  return (
    <>
      <Cabecalho titulo="Usuários" descricao="Papéis definem o que cada pessoa vê e altera. Administrador, Diretoria e Financeiro precisam de verificação em duas etapas." />
      <Alertas erro={sp.erro} ok={sp.ok} />
      <Cartao titulo="Convidar usuário" className="mb-6">
        {conviteLigado ? (
          <form action={convidarUsuario} className="grid gap-3 sm:grid-cols-4">
            <Campo rotulo="Nome">
              <input name="nome" required />
            </Campo>
            <Campo rotulo="E-mail">
              <input name="email" type="email" required />
            </Campo>
            <Campo rotulo="Papel">
              <SelectPapel />
            </Campo>
            <div className="flex items-end">
              <BotaoEnviar>Enviar convite</BotaoEnviar>
            </div>
          </form>
        ) : (
          <p className="text-sm text-slate-600">
            Convide pelo painel do Supabase (Authentication › Users › Invite user). O usuário aparece aqui como Comercial e você ajusta o papel. Para convidar
            por esta tela, configure a variável SUPABASE_SERVICE_ROLE_KEY no servidor.
          </p>
        )}
      </Cartao>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white text-sm">
        <div className="grid min-w-[720px] grid-cols-5 gap-2 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <span>Nome</span>
          <span>E-mail</span>
          <span>Papel</span>
          <span>Situação</span>
          <span />
        </div>
        {((data ?? []) as Perfil[]).map((u) => (
          <form key={u.id} action={atualizarUsuario.bind(null, u.id)} className="grid min-w-[720px] grid-cols-5 items-center gap-2 border-t border-slate-100 px-3 py-2">
            <input name="nome" defaultValue={u.nome} aria-label="Nome" />
            <span className="truncate text-slate-600">{u.email}</span>
            <SelectPapel valor={u.papel} />
            <label className="flex items-center gap-2">
              <input type="checkbox" name="ativo" defaultChecked={u.ativo} /> Ativo
            </label>
            <div>
              <BotaoEnviar variante="secundario">Salvar</BotaoEnviar>
            </div>
          </form>
        ))}
      </div>
    </>
  );
}
