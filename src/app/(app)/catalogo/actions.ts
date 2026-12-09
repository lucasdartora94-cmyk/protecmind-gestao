"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { falhar, mensagemErro, numeroForm, sucesso, texto } from "@/lib/acoes";

const VOLTAR = "/catalogo";

export async function criarServico(fd: FormData) {
  await exigirPerfil("admin", "diretoria");
  const nome = texto(fd, "nome");
  const preco = numeroForm(fd, "preco");
  if (!nome) falhar(VOLTAR, "Informe o nome do serviço.");
  if (preco === null || preco < 0) falhar(VOLTAR, "Informe um preço válido.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("servicos").insert({
    nome,
    tipo: texto(fd, "tipo"),
    tipo_cobranca: texto(fd, "tipo_cobranca"),
    preco,
    qtd_sessoes: numeroForm(fd, "qtd_sessoes"),
    qtd_horas: numeroForm(fd, "qtd_horas"),
    duracao_meses: numeroForm(fd, "duracao_meses"),
    escopo: texto(fd, "escopo"),
    entregaveis: texto(fd, "entregaveis"),
  });
  if (error) falhar(VOLTAR, error.code === "23505" ? "Já existe um serviço com esse nome." : mensagemErro(error));
  revalidatePath(VOLTAR);
  sucesso(VOLTAR, "Serviço cadastrado.");
}

export async function criarProduto(fd: FormData) {
  await exigirPerfil("admin", "diretoria");
  const nome = texto(fd, "nome");
  const preco = numeroForm(fd, "preco");
  if (!nome || preco === null || preco < 0) falhar(VOLTAR, "Informe nome e preço do produto.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("produtos_digitais").insert({ nome, preco, plataforma: texto(fd, "plataforma") });
  if (error) falhar(VOLTAR, error.code === "23505" ? "Já existe um produto com esse nome." : mensagemErro(error));
  revalidatePath(VOLTAR);
  sucesso(VOLTAR, "Produto cadastrado.");
}

export async function criarPrograma(fd: FormData) {
  await exigirPerfil("admin", "diretoria");
  const nome = texto(fd, "nome");
  if (!nome) falhar(VOLTAR, "Informe o nome do programa.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("programas_mentoria").insert({
    nome,
    descricao: texto(fd, "descricao"),
    servico_id: texto(fd, "servico_id"),
    em_grupo: fd.get("em_grupo") === "on",
  });
  if (error) falhar(VOLTAR, error.code === "23505" ? "Já existe um programa com esse nome." : mensagemErro(error));
  revalidatePath(VOLTAR);
  sucesso(VOLTAR, "Programa cadastrado.");
}

export async function alternarAtivo(tabela: "servicos" | "produtos_digitais" | "programas_mentoria", id: string, ativo: boolean) {
  await exigirPerfil("admin", "diretoria");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from(tabela).update({ ativo }).eq("id", id);
  if (error) falhar(VOLTAR, mensagemErro(error));
  revalidatePath(VOLTAR);
  sucesso(VOLTAR, ativo ? "Item reativado." : "Item desativado.");
}
