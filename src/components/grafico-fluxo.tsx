import type { PeriodoFluxo } from "@/lib/fluxo";
import { moeda } from "@/lib/formato";

/** Barras de entradas e saídas por período (realizado sólido, projetado claro) e linha de saldo projetado. */
export function GraficoFluxo({ periodos }: { periodos: PeriodoFluxo[] }) {
  if (!periodos.length) return null;
  const L = 760, A = 260, esq = 70, dir = 16, topo = 16, base = 36;
  const larguraUtil = L - esq - dir;
  const passo = larguraUtil / periodos.length;
  const barra = Math.max(4, Math.min(22, passo / 3));
  const valores = periodos.flatMap((p) => [
    p.entradasRealizadas + p.entradasProjetadas,
    p.saidasRealizadas + p.saidasProjetadas,
    p.saldoProjetado,
    p.saldoRealizado,
  ]);
  const max = Math.max(1, ...valores);
  const min = Math.min(0, ...valores);
  const y = (v: number) => topo + ((max - v) / (max - min)) * (A - topo - base);
  const ticks = [min, min + (max - min) / 2, max].map((v) => Math.round(v));
  const linha = periodos.map((p, i) => `${i ? "L" : "M"}${esq + passo * i + passo / 2} ${y(p.saldoProjetado)}`).join(" ");

  return (
    <figure>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Entradas, saídas e saldo por período" className="w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={esq} x2={L - dir} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
            <text x={esq - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#64748b">
              {moeda(t).replace(",00", "")}
            </text>
          </g>
        ))}
        <line x1={esq} x2={L - dir} y1={y(0)} y2={y(0)} stroke="#94a3b8" />
        {periodos.map((p, i) => {
          const cx = esq + passo * i + passo / 2;
          const xe = cx - barra - 1;
          const xs = cx + 1;
          return (
            <g key={p.chave}>
              <title>
                {`${p.rotulo}\nEntradas: ${moeda(p.entradasRealizadas)} realizadas, ${moeda(p.entradasProjetadas)} previstas\nSaídas: ${moeda(p.saidasRealizadas)} realizadas, ${moeda(p.saidasProjetadas)} previstas\nSaldo previsto: ${moeda(p.saldoProjetado)}`}
              </title>
              <rect x={xe} y={y(p.entradasRealizadas)} width={barra} height={Math.max(0, y(0) - y(p.entradasRealizadas))} fill="#059669" />
              <rect
                x={xe}
                y={y(p.entradasRealizadas + p.entradasProjetadas)}
                width={barra}
                height={Math.max(0, y(p.entradasRealizadas) - y(p.entradasRealizadas + p.entradasProjetadas))}
                fill="#6ee7b7"
              />
              <rect x={xs} y={y(0)} width={barra} height={Math.max(0, y(p.saidasRealizadas) - y(0))} fill="#dc2626" />
              <rect
                x={xs}
                y={y(p.saidasRealizadas)}
                width={barra}
                height={Math.max(0, y(p.saidasRealizadas + p.saidasProjetadas) - y(p.saidasRealizadas))}
                fill="#fca5a5"
              />
              <text x={cx} y={A - 14} textAnchor="middle" fontSize="10" fill="#475569">
                {p.rotulo}
              </text>
            </g>
          );
        })}
        <path d={linha} fill="none" stroke="#1d5fd1" strokeWidth="2" />
        {periodos.map((p, i) => (
          <circle key={p.chave} cx={esq + passo * i + passo / 2} cy={y(p.saldoProjetado)} r="3" fill="#1d5fd1" />
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <span><i className="mr-1 inline-block h-2 w-3 bg-emerald-600" />Entradas realizadas</span>
        <span><i className="mr-1 inline-block h-2 w-3 bg-emerald-300" />Entradas previstas</span>
        <span><i className="mr-1 inline-block h-2 w-3 bg-red-600" />Saídas realizadas</span>
        <span><i className="mr-1 inline-block h-2 w-3 bg-red-300" />Saídas previstas</span>
        <span><i className="mr-1 inline-block h-0.5 w-3 bg-marca-600 align-middle" />Saldo previsto</span>
      </figcaption>
    </figure>
  );
}
