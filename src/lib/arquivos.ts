import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const TIPOS_PERMITIDOS = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const TAMANHO_MAXIMO = 5 * 1024 * 1024;

/** Envia um arquivo ao bucket privado "documentos" e devolve o caminho salvo. */
export async function enviarArquivo(supabase: SupabaseClient, pasta: string, arquivo: File): Promise<{ caminho?: string; erro?: string }> {
  if (!TIPOS_PERMITIDOS.includes(arquivo.type)) return { erro: "Envie PDF, PNG, JPG ou WEBP." };
  if (arquivo.size > TAMANHO_MAXIMO) return { erro: "O arquivo deve ter no máximo 5 MB." };
  const nomeSeguro = arquivo.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
  const caminho = `${pasta}/${randomUUID()}-${nomeSeguro}`;
  const { error } = await supabase.storage.from("documentos").upload(caminho, arquivo, { contentType: arquivo.type });
  if (error) return { erro: "Não foi possível enviar o arquivo." };
  return { caminho };
}

export function arquivoInformado(v: FormDataEntryValue | null): v is File {
  return typeof v === "object" && v !== null && "size" in v && v.size > 0;
}
