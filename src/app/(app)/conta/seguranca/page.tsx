import type { Metadata } from "next";
import { Alertas, Cabecalho, Cartao, Selo } from "@/components/ui";
import { exigirPerfil, PAPEIS_COM_MFA } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataHora } from "@/lib/formato";
import { CadastroMfa } from "./cadastro-mfa";

export const metadata: Metadata = { title: "Minha segurança" };

export default async function PaginaSeguranca({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const perfil = await exigirPerfil();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.mfa.listFactors();
  const verificados = data?.totp?.filter((f) => f.status === "verified") ?? [];
  const obrigatorio = PAPEIS_COM_MFA.includes(perfil.papel);

  return (
    <>
      <Cabecalho titulo="Minha segurança" descricao="Verificação em duas etapas com aplicativo autenticador." />
      {sp.aviso === "mfa" && (
        <Alertas erro="Seu papel acessa dados financeiros: ative a verificação em duas etapas para continuar usando o sistema." />
      )}
      <Alertas ok={sp.ok} />
      <Cartao titulo="Verificação em duas etapas">
        {verificados.length ? (
          <div className="space-y-2 text-sm">
            <p>
              <Selo cor="verde">Ativa</Selo> desde {dataHora(verificados[0].created_at)}.
            </p>
            <p className="text-slate-600">A cada novo login será pedido o código do aplicativo autenticador.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {obrigatorio ? "Obrigatória para o seu papel." : "Recomendada para todos os usuários."} Depois de ativar, cada login pede também um
              código de 6 dígitos.
            </p>
            <CadastroMfa />
          </div>
        )}
      </Cartao>
    </>
  );
}
