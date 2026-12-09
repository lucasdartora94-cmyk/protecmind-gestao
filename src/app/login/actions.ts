"use server";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { falhar, texto } from "@/lib/acoes";

export async function entrar(fd: FormData) {
  const email = texto(fd, "email");
  const senha = texto(fd, "senha");
  if (!email || !senha) falhar("/login", "Informe e-mail e senha.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) falhar("/login", "E-mail ou senha incorretos.");
  redirect("/");
}

export async function recuperarSenha(fd: FormData) {
  const email = texto(fd, "email");
  if (!email) falhar("/login", "Informe o e-mail para recuperar a senha.");
  const supabase = await criarClienteServidor();
  await supabase.auth.resetPasswordForEmail(email);
  // Mesma mensagem com ou sem conta, para não revelar quais e-mails existem
  redirect("/login?ok=" + encodeURIComponent("Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha."));
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function confirmarMfa(fd: FormData) {
  const codigo = texto(fd, "codigo");
  if (!codigo || !/^\d{6}$/.test(codigo)) falhar("/login/mfa", "Informe o código de 6 dígitos do aplicativo autenticador.");
  const supabase = await criarClienteServidor();
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  const fator = fatores?.totp?.find((f) => f.status === "verified");
  if (!fator) redirect("/");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
  if (error) falhar("/login/mfa", "Código inválido ou expirado. Tente de novo.");
  redirect("/");
}
