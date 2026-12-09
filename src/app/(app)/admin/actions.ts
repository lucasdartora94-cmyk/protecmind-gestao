"use server";
import { revalidatePath } from "next/cache";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { falhar, mensagemErro, numeroForm, sucesso, texto } from "@/lib/acoes";

export async function atualizarUsuario(id: string, fd: FormData) {
  const eu = await exigirPerfil("admin");
  const papel = texto(fd, "papel");
  const ativo = fd.get("ativo") === "on";
  if (id === eu.id && (papel !== "admin" || !ativo)) falhar("/admin/usuarios", "Você não pode tirar o próprio acesso de administrador.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("perfis").update({ papel, ativo, nome: texto(fd, "nome") ?? undefined }).eq("id", id);
  if (error) falhar("/admin/usuarios", mensagemErro(error));
  revalidatePath("/admin/usuarios");
  sucesso("/admin/usuarios", "Usuário atualizado.");
}

export async function convidarUsuario(fd: FormData) {
  await exigirPerfil("admin");
  const email = texto(fd, "email");
  const nome = texto(fd, "nome");
  const papel = texto(fd, "papel");
  if (!email || !nome || !papel) falhar("/admin/usuarios", "Informe nome, e-mail e papel.");
  const admin = criarClienteAdmin();
  if (!admin) falhar("/admin/usuarios", "Convite indisponível: configure SUPABASE_SERVICE_ROLE_KEY ou convide pelo painel do Supabase.");
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { nome } });
  if (error || !data.user) falhar("/admin/usuarios", "Não foi possível enviar o convite: " + (error?.message ?? "erro desconhecido"));
  // o gatilho criou o perfil como "comercial"; aplica o papel escolhido
  const supabase = await criarClienteServidor();
  await supabase.from("perfis").update({ papel, nome }).eq("id", data.user.id);
  revalidatePath("/admin/usuarios");
  sucesso("/admin/usuarios", `Convite enviado para ${email}.`);
}

export async function salvarContaBancaria(fd: FormData) {
  await exigirPerfil("admin", "financeiro");
  const nome = texto(fd, "nome");
  if (!nome) falhar("/admin/financeiro", "Informe o nome da conta.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("contas_bancarias").insert({
    nome,
    banco: texto(fd, "banco"),
    agencia: texto(fd, "agencia"),
    conta: texto(fd, "conta"),
    saldo_inicial: numeroForm(fd, "saldo_inicial") ?? 0,
    data_saldo_inicial: texto(fd, "data_saldo_inicial") ?? undefined,
  });
  if (error) falhar("/admin/financeiro", error.code === "23505" ? "Já existe uma conta com esse nome." : mensagemErro(error));
  revalidatePath("/admin/financeiro");
  sucesso("/admin/financeiro", "Conta bancária cadastrada.");
}

export async function salvarCategoria(fd: FormData) {
  await exigirPerfil("admin", "financeiro");
  const nome = texto(fd, "nome");
  const tipo = texto(fd, "tipo");
  if (!nome || !tipo) falhar("/admin/financeiro", "Informe nome e tipo da categoria.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("categorias_financeiras").insert({ nome, tipo });
  if (error) falhar("/admin/financeiro", error.code === "23505" ? "Essa categoria já existe." : mensagemErro(error));
  revalidatePath("/admin/financeiro");
  sucesso("/admin/financeiro", "Categoria cadastrada.");
}

export async function alternarAtivoFinanceiro(tabela: "contas_bancarias" | "categorias_financeiras", id: string, ativo: boolean) {
  await exigirPerfil("admin", "financeiro");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from(tabela).update({ ativa: ativo }).eq("id", id);
  if (error) falhar("/admin/financeiro", mensagemErro(error));
  revalidatePath("/admin/financeiro");
  sucesso("/admin/financeiro", ativo ? "Reativado." : "Desativado.");
}
