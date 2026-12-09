import type { Metadata } from "next";
import { Alertas, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { confirmarMfa, sair } from "../actions";

export const metadata: Metadata = { title: "Verificação em duas etapas" };

export default async function PaginaMfa({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-4 text-center text-xl font-semibold">Verificação em duas etapas</h1>
        <Alertas erro={sp.erro} />
        <form action={confirmarMfa} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <Campo rotulo="Código do aplicativo autenticador">
            <input name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus />
          </Campo>
          <div className="flex justify-between">
            <button formAction={sair} className="text-sm text-slate-600 hover:underline">
              Sair
            </button>
            <BotaoEnviar>Confirmar</BotaoEnviar>
          </div>
        </form>
      </div>
    </main>
  );
}
