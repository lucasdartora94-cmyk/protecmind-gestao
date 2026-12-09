import "server-only";
import { redirect } from "next/navigation";

interface ErroPostgrest {
  code?: string;
  message?: string;
  details?: string | null;
}

/** Traduz erros do banco para mensagens em português para o usuário. */
export function mensagemErro(erro: ErroPostgrest | null | undefined): string {
  if (!erro) return "Erro desconhecido";
  switch (erro.code) {
    case "23505":
      return "Já existe um registro com esses dados (duplicado).";
    case "23514":
      return "Dados inválidos: verifique os campos obrigatórios e os valores informados.";
    case "23P01":
      return "Conflito de agenda: já existe outra sessão nesse horário.";
    case "23503":
      return "Este registro está vinculado a outros e não pode ser alterado assim.";
    case "42501":
      return "Você não tem permissão para fazer isso.";
    case "P0001":
      return erro.message ?? "Operação recusada pelas regras do sistema.";
    default:
      return erro.message ?? "Erro ao salvar.";
  }
}

/** Volta para a página com a mensagem de erro na URL (?erro=...). */
export function falhar(caminho: string, mensagem: string): never {
  const sep = caminho.includes("?") ? "&" : "?";
  redirect(`${caminho}${sep}erro=${encodeURIComponent(mensagem)}`);
}

export function sucesso(caminho: string, mensagem: string): never {
  const sep = caminho.includes("?") ? "&" : "?";
  redirect(`${caminho}${sep}ok=${encodeURIComponent(mensagem)}`);
}

/** Lê um campo de texto do formulário; vazio vira null. */
export function texto(fd: FormData, campo: string): string | null {
  const v = fd.get(campo);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** Lê número do formulário aceitando vírgula decimal ("1.234,56"). */
export function numeroForm(fd: FormData, campo: string): number | null {
  const t = texto(fd, campo);
  if (t === null) return null;
  const norm = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}
