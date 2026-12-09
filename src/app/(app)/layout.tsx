import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Menu } from "@/components/menu";
import { exigirPerfil, PAPEIS_COM_MFA } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ROTULO_PAPEL } from "@/lib/tipos";
import { sair } from "../login/actions";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const perfil = await exigirPerfil();

  // RNF-08: Administrador, Diretoria e Financeiro só usam o sistema depois de cadastrar o MFA
  if (PAPEIS_COM_MFA.includes(perfil.papel)) {
    const caminho = (await headers()).get("x-caminho") ?? "";
    if (caminho !== "/conta/seguranca") {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.auth.mfa.listFactors();
      if (!data?.totp?.some((f) => f.status === "verified")) {
        redirect("/conta/seguranca?aviso=mfa");
      }
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-5 md:flex">
        <div className="mb-6 px-3">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-marca-600">Protecmind</p>
          <p className="text-lg font-semibold">Gestão</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          <Menu papel={perfil.papel} />
        </div>
        <div className="mt-4 border-t border-slate-100 px-3 pt-4 text-sm">
          <p className="font-medium">{perfil.nome}</p>
          <p className="text-xs text-slate-500">{ROTULO_PAPEL[perfil.papel]}</p>
          <form action={sair}>
            <button className="mt-2 text-xs text-slate-600 hover:underline">Sair</button>
          </form>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <details className="border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <summary className="cursor-pointer font-semibold">Menu</summary>
          <div className="mt-3">
            <Menu papel={perfil.papel} />
          </div>
        </details>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
