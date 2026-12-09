import Link from "next/link";
import type { ReactNode } from "react";
import { NAO_DISPONIVEL } from "@/lib/formato";

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-slate-600">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Cartao({ titulo, children, acoes, className = "" }: { titulo?: string; children: ReactNode; acoes?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`}>
      {(titulo || acoes) && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          {titulo && <h2 className="text-sm font-semibold text-slate-800">{titulo}</h2>}
          {acoes}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const estilosBotao = {
  primario: "bg-marca-600 text-white hover:bg-marca-700",
  secundario: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
  perigo: "bg-red-600 text-white hover:bg-red-700",
  fantasma: "text-marca-700 hover:bg-marca-50",
};
type Variante = keyof typeof estilosBotao;

export function classeBotao(variante: Variante = "primario") {
  return `inline-flex items-center justify-center gap-1 rounded-md px-3 py-2 text-sm font-medium transition disabled:opacity-50 ${estilosBotao[variante]}`;
}

export function LinkBotao({ href, children, variante = "primario" }: { href: string; children: ReactNode; variante?: Variante }) {
  return (
    <Link href={href} className={classeBotao(variante)}>
      {children}
    </Link>
  );
}

export function Campo({
  rotulo,
  children,
  dica,
  className = "",
}: {
  rotulo: string;
  children: ReactNode;
  dica?: string;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className}`}>
      <span className="font-medium text-slate-700">{rotulo}</span>
      {children}
      {dica && <span className="text-xs text-slate-500">{dica}</span>}
    </label>
  );
}

export function Grade({ children, colunas = 2 }: { children: ReactNode; colunas?: 2 | 3 | 4 }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[colunas];
  return <div className={`grid grid-cols-1 gap-4 ${c}`}>{children}</div>;
}

export function Tabela({ cabecalho, children, vazio }: { cabecalho: ReactNode[]; children: ReactNode; vazio?: ReactNode }) {
  const temLinhas = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {cabecalho.map((c, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {temLinhas ? (
            children
          ) : (
            <tr>
              <td colSpan={cabecalho.length} className="px-3 py-8 text-center text-slate-500">
                {vazio ?? "Nenhum registro encontrado."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap px-3 py-2 ${className}`}>{children}</td>;
}

const cores = {
  cinza: "bg-slate-100 text-slate-700",
  verde: "bg-emerald-100 text-emerald-800",
  amarelo: "bg-amber-100 text-amber-800",
  vermelho: "bg-red-100 text-red-800",
  azul: "bg-marca-100 text-marca-700",
};
export type CorSelo = keyof typeof cores;

export function Selo({ children, cor = "cinza" }: { children: ReactNode; cor?: CorSelo }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cores[cor]}`}>{children}</span>;
}

/** Mostra ?erro= e ?ok= vindos das Server Actions. */
export function Alertas({ erro, ok }: { erro?: string | string[]; ok?: string | string[] }) {
  const e = Array.isArray(erro) ? erro[0] : erro;
  const o = Array.isArray(ok) ? ok[0] : ok;
  if (!e && !o) return null;
  return (
    <div
      role={e ? "alert" : "status"}
      className={`mb-4 rounded-md border px-4 py-3 text-sm ${e ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
    >
      {e ?? o}
    </div>
  );
}

export function Indicador({ rotulo, valor, detalhe, tom = "neutro" }: { rotulo: string; valor: string; detalhe?: string; tom?: "neutro" | "bom" | "ruim" }) {
  const indisponivel = valor === NAO_DISPONIVEL;
  const corValor = indisponivel ? "text-slate-400" : tom === "bom" ? "text-emerald-700" : tom === "ruim" ? "text-red-700" : "text-slate-900";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className={`mt-1 text-2xl font-semibold ${corValor}`} title={indisponivel ? "Sem dados suficientes para calcular" : undefined}>
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </div>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p className="font-medium">{titulo}</p>
      <p className="mt-1 text-sm text-slate-600">{texto}</p>
      {acao && <div className="mt-4 flex justify-center">{acao}</div>}
    </div>
  );
}

export function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</dt>
      <dd className="mt-0.5 text-sm">{children ?? "—"}</dd>
    </div>
  );
}
