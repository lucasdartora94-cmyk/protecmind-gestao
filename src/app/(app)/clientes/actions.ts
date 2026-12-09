"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { exigirPerfil, PAPEIS_COMERCIAL } from "@/lib/auth";
import { falhar, mensagemErro, sucesso, texto } from "@/lib/acoes";
import { cnpjValido, cpfValido, somenteDigitos } from "@/lib/documento";

const esquema = z
  .object({
    tipo: z.enum(["PF", "PJ"]),
    nome: z.string().min(2, "Informe o nome ou a razão social"),
    nome_fantasia: z.string().nullable(),
    documento: z.string().nullable(),
    email: z.email("E-mail inválido").nullable(),
    telefone: z.string().nullable(),
    cep: z.string().regex(/^\d{8}$/, "CEP deve ter 8 dígitos").nullable(),
    logradouro: z.string().nullable(),
    numero: z.string().nullable(),
    complemento: z.string().nullable(),
    bairro: z.string().nullable(),
    cidade: z.string().nullable(),
    uf: z.string().length(2, "UF com 2 letras").nullable(),
    segmento: z.string().nullable(),
    origem: z.string().nullable(),
    observacoes: z.string().nullable(),
  })
  .superRefine((c, ctx) => {
    if (!c.documento) return;
    const ok = c.tipo === "PF" ? cpfValido(c.documento) : cnpjValido(c.documento);
    if (!ok) ctx.addIssue({ code: "custom", message: c.tipo === "PF" ? "CPF inválido" : "CNPJ inválido", path: ["documento"] });
  });

function lerCliente(fd: FormData) {
  const doc = texto(fd, "documento");
  return esquema.safeParse({
    tipo: texto(fd, "tipo"),
    nome: texto(fd, "nome") ?? "",
    nome_fantasia: texto(fd, "nome_fantasia"),
    documento: doc ? somenteDigitos(doc) : null,
    email: texto(fd, "email"),
    telefone: texto(fd, "telefone"),
    cep: texto(fd, "cep") ? somenteDigitos(texto(fd, "cep")!) : null,
    logradouro: texto(fd, "logradouro"),
    numero: texto(fd, "numero"),
    complemento: texto(fd, "complemento"),
    bairro: texto(fd, "bairro"),
    cidade: texto(fd, "cidade"),
    uf: texto(fd, "uf")?.toUpperCase() ?? null,
    segmento: texto(fd, "segmento"),
    origem: texto(fd, "origem"),
    observacoes: texto(fd, "observacoes"),
  });
}

export async function criarCliente(fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const r = lerCliente(fd);
  if (!r.success) falhar("/clientes/novo", r.error.issues[0].message);
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("clientes").insert(r.data).select("id").single();
  if (error) {
    falhar("/clientes/novo", error.code === "23505" ? "Já existe um cliente com esse CPF/CNPJ." : mensagemErro(error));
  }
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}?ok=${encodeURIComponent("Cliente cadastrado.")}`);
}

export async function atualizarCliente(id: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const r = lerCliente(fd);
  if (!r.success) falhar(`/clientes/${id}/editar`, r.error.issues[0].message);
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("clientes")
    .update({ ...r.data, ativo: fd.get("ativo") === "on" })
    .eq("id", id);
  if (error) falhar(`/clientes/${id}/editar`, error.code === "23505" ? "Já existe um cliente com esse CPF/CNPJ." : mensagemErro(error));
  revalidatePath(`/clientes/${id}`);
  sucesso(`/clientes/${id}`, "Cliente atualizado.");
}

export async function adicionarContato(clienteId: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const nome = texto(fd, "nome");
  if (!nome) falhar(`/clientes/${clienteId}`, "Informe o nome do contato.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("contatos").insert({
    cliente_id: clienteId,
    nome,
    cargo: texto(fd, "cargo"),
    email: texto(fd, "email"),
    telefone: texto(fd, "telefone"),
    principal: fd.get("principal") === "on",
  });
  if (error) falhar(`/clientes/${clienteId}`, mensagemErro(error));
  revalidatePath(`/clientes/${clienteId}`);
  sucesso(`/clientes/${clienteId}`, "Contato adicionado.");
}

export async function removerContato(clienteId: string, contatoId: string) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("contatos").delete().eq("id", contatoId);
  if (error) falhar(`/clientes/${clienteId}`, mensagemErro(error));
  revalidatePath(`/clientes/${clienteId}`);
  sucesso(`/clientes/${clienteId}`, "Contato removido.");
}
