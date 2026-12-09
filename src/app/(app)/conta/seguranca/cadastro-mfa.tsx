"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/browser";
import { classeBotao } from "@/components/ui";

/** Cadastro do aplicativo autenticador (TOTP) pelo Supabase Auth. */
export function CadastroMfa() {
  const router = useRouter();
  const [fator, setFator] = useState<{ id: string; qr: string; segredo: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function gerar() {
    setErro(null);
    setOcupado(true);
    const supabase = criarClienteNavegador();
    // remove tentativas anteriores não confirmadas
    const { data: lista } = await supabase.auth.mfa.listFactors();
    for (const f of lista?.all ?? []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Autenticador ${Date.now()}` });
    setOcupado(false);
    if (error || !data) return setErro("Não foi possível iniciar o cadastro. Tente de novo.");
    setFator({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!fator) return;
    setOcupado(true);
    const supabase = criarClienteNavegador();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo.trim() });
    setOcupado(false);
    if (error) return setErro("Código inválido. Confira o horário do celular e tente de novo.");
    router.replace("/conta/seguranca?ok=" + encodeURIComponent("Verificação em duas etapas ativada."));
    router.refresh();
  }

  if (!fator) {
    return (
      <div className="space-y-3">
        {erro && <p className="text-sm text-red-700">{erro}</p>}
        <button onClick={gerar} disabled={ocupado} className={classeBotao()}>
          {ocupado ? "Gerando…" : "Ativar verificação em duas etapas"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={confirmar} className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Abra um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
        <li>Leia o QR code abaixo ou digite a chave manualmente.</li>
        <li>Informe o código de 6 dígitos que aparecer.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={fator.qr} alt="QR code para o aplicativo autenticador" className="h-48 w-48 rounded border border-slate-200 bg-white p-2" />
      <p className="text-xs text-slate-500">
        Chave manual: <code className="select-all break-all">{fator.segredo}</code>
      </p>
      <div className="flex items-end gap-2">
        <input value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" pattern="\d{6}" maxLength={6} required placeholder="000000" className="w-32" />
        <button type="submit" disabled={ocupado} className={classeBotao()}>
          Confirmar
        </button>
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </form>
  );
}
