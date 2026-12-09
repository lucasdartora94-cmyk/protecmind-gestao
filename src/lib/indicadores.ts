// Fórmulas da seção 2. Retornam null ("não disponível") quando o denominador é zero
// ou falta dado; nunca transformam ausência em zero.
export function dividir(numerador: number | null | undefined, denominador: number | null | undefined): number | null {
  if (numerador === null || numerador === undefined || denominador === null || denominador === undefined) return null;
  if (!Number.isFinite(numerador) || !Number.isFinite(denominador) || denominador === 0) return null;
  return numerador / denominador;
}

export const ticketMedio = (faturamentoBruto: number, vendas: number) => dividir(faturamentoBruto, vendas);
export const cpl = (investimento: number | null, leads: number) => dividir(investimento, leads);
export const ctr = (cliques: number | null, impressoes: number | null) => {
  const r = dividir(cliques, impressoes);
  return r === null ? null : r * 100;
};
/** CAC = investimento em tráfego pago ÷ clientes adquiridos (DP-08). */
export const cac = (investimentoTrafego: number | null, clientes: number) => dividir(investimentoTrafego, clientes);
/** Comparecimento: canceladas e reagendadas não entram no denominador (DP-06). */
export const taxaComparecimento = (realizadas: number, agendadasElegiveis: number) => dividir(realizadas, agendadasElegiveis);
export const margem = (resultado: number, receita: number) => dividir(resultado, receita);

/** Variação percentual entre períodos; null se o período anterior for zero. */
export const variacao = (atual: number, anterior: number) => {
  const r = dividir(atual - anterior, Math.abs(anterior));
  return r;
};
