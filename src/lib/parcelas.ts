// Espelho em TypeScript de public.gerar_parcelas, usado para pré-visualizar
// as parcelas antes de salvar o contrato. A regra oficial fica no banco.
export interface ParcelaSimulada {
  numero: number;
  vencimento: string; // YYYY-MM-DD
  valor: number;
}

function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia)); // 31/01 + 1 mês = 28/02 (igual ao PostgreSQL)
  return alvo.toISOString().slice(0, 10);
}

export function simularParcelas(valorTotal: number, numParcelas: number, primeiroVencimento: string): ParcelaSimulada[] {
  if (!Number.isInteger(numParcelas) || numParcelas < 1 || numParcelas > 60) {
    throw new Error("A quantidade de parcelas deve ficar entre 1 e 60");
  }
  if (!(valorTotal > 0)) return [];
  const totalCentavos = Math.round(valorTotal * 100);
  const baseCentavos = Math.floor(totalCentavos / numParcelas);
  return Array.from({ length: numParcelas }, (_, i) => ({
    numero: i + 1,
    vencimento: somarMeses(primeiroVencimento, i),
    valor: (i === numParcelas - 1 ? totalCentavos - baseCentavos * (numParcelas - 1) : baseCentavos) / 100,
  }));
}
