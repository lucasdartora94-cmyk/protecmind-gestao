import type { Metadata } from "next";
import { Alertas, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { entrar, recuperarSenha } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-marca-600">Protecmind Group</p>
          <h1 className="mt-1 text-2xl font-semibold">Sistema de Gestão</h1>
        </div>
        <Alertas erro={sp.erro} ok={sp.ok} />
        <form action={entrar} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <Campo rotulo="E-mail">
            <input name="email" type="email" autoComplete="email" required />
          </Campo>
          <Campo rotulo="Senha">
            <input name="senha" type="password" autoComplete="current-password" required minLength={8} />
          </Campo>
          <div className="flex justify-end">
            <BotaoEnviar>Entrar</BotaoEnviar>
          </div>
        </form>
        <details className="mt-4 text-sm text-slate-600">
          <summary className="cursor-pointer">Esqueci minha senha</summary>
          <form action={recuperarSenha} className="mt-3 flex gap-2">
            <input name="email" type="email" placeholder="seu e-mail" required className="flex-1" />
            <BotaoEnviar variante="secundario">Enviar link</BotaoEnviar>
          </form>
        </details>
      </div>
    </main>
  );
}
