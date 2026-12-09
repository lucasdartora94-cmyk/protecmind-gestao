import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "./supabase/server";
import type { Papel, Perfil } from "./tipos";

/** Perfil do usuário logado (uma consulta por requisição). */
export const obterPerfil = cache(async (): Promise<Perfil | null> => {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("perfis").select("id, nome, email, papel, ativo").eq("id", user.id).single();
  return (data as Perfil | null) ?? null;
});

/** Garante login, perfil ativo e (opcionalmente) um dos papéis informados. */
export async function exigirPerfil(...papeis: Papel[]): Promise<Perfil> {
  const perfil = await obterPerfil();
  if (!perfil) redirect("/login");
  if (!perfil.ativo) redirect("/login?erro=" + encodeURIComponent("Seu usuário está inativo. Fale com o administrador."));
  if (papeis.length && !papeis.includes(perfil.papel)) redirect("/sem-permissao");
  return perfil;
}

export const PAPEIS_FINANCEIRO: Papel[] = ["admin", "diretoria", "financeiro"];
export const PAPEIS_ESCRITA_FINANCEIRO: Papel[] = ["admin", "financeiro"];
export const PAPEIS_COMERCIAL: Papel[] = ["admin", "diretoria", "financeiro", "comercial"];
/** Papéis que precisam de MFA (RNF-08). */
export const PAPEIS_COM_MFA: Papel[] = ["admin", "diretoria", "financeiro"];

export function pode(perfil: Perfil, papeis: Papel[]) {
  return papeis.includes(perfil.papel);
}
