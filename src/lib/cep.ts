// Consulta de CEP no ViaCEP (https://viacep.com.br), feita no navegador.
import { somenteDigitos } from "@/lib/documento";

export interface Endereco {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export function normalizarCep(valor: string): string | null {
  const d = somenteDigitos(valor);
  return d.length === 8 ? d : null;
}

export function formatarCep(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Converte a resposta do ViaCEP; devolve null para CEP inexistente ou resposta inválida. */
export function lerRespostaViaCep(json: unknown): Endereco | null {
  if (!json || typeof json !== "object") return null;
  const r = json as Record<string, unknown>;
  if (r.erro) return null;
  const cep = typeof r.cep === "string" ? normalizarCep(r.cep) : null;
  if (!cep) return null;
  const s = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : "");
  return { cep, logradouro: s("logradouro"), complemento: s("complemento"), bairro: s("bairro"), cidade: s("localidade"), uf: s("uf") };
}

export async function buscarCep(valor: string, sinal?: AbortSignal): Promise<Endereco | null> {
  const cep = normalizarCep(valor);
  if (!cep) return null;
  const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: sinal });
  if (!resp.ok) return null;
  return lerRespostaViaCep(await resp.json());
}
