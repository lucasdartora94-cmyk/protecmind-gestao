// Formatação pt-BR. Valor ausente (null/undefined) aparece como "não disponível",
// nunca como zero (seção 2 da especificação).
export const NAO_DISPONIVEL = "não disponível";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function moeda(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return NAO_DISPONIVEL;
  const n = typeof valor === "string" ? Number(valor) : valor;
  return Number.isFinite(n) ? brl.format(n) : NAO_DISPONIVEL;
}

export function percentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return NAO_DISPONIVEL;
  return pct.format(valor);
}

export function numero(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return NAO_DISPONIVEL;
  return num.format(valor);
}

/** "2026-01-31" ou Date → "31/01/2026" (datas sem hora não sofrem fuso). */
export function data(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split("-");
    return `${d}/${m}/${a}`;
  }
  const dt = typeof valor === "string" ? new Date(valor) : valor;
  return dt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function dataHora(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  const dt = typeof valor === "string" ? new Date(valor) : valor;
  return dt.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Data de hoje (YYYY-MM-DD) no fuso de Brasília. */
export function hojeISO(agora: Date = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function documento(doc: string | null | undefined): string {
  if (!doc) return "—";
  if (doc.length === 11) return doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (doc.length === 14) return doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc;
}

/** Instante atual em ms (páginas do servidor renderizam a cada requisição). */
export function instanteAtual(): number {
  return Date.now();
}
