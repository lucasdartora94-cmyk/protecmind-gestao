"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { falhar, mensagemErro, numeroForm, sucesso, texto } from "@/lib/acoes";
import { arquivoInformado, enviarArquivo } from "@/lib/arquivos";

const pagina = (id: string) => `/mentorias/${id}`;

/** datetime-local ("2026-12-10T14:00") interpretado no horário de Brasília */
function inicioBrasilia(v: string | null) {
  return v ? `${v}:00-03:00` : null;
}

export async function criarMentoria(fd: FormData) {
  await exigirPerfil("admin", "diretoria", "comercial");
  const cliente = texto(fd, "cliente_id");
  const mentorado = texto(fd, "mentorado_nome");
  const sessoes = numeroForm(fd, "sessoes_contratadas");
  const volta = "/mentorias/nova";
  if (!cliente || !mentorado) falhar(volta, "Informe cliente e mentorado.");
  if (sessoes === null || sessoes < 0 || !Number.isInteger(sessoes)) falhar(volta, "Informe a quantidade de sessões contratadas.");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("mentorias")
    .insert({
      cliente_id: cliente,
      contrato_id: texto(fd, "contrato_id"),
      programa_id: texto(fd, "programa_id"),
      mentor_id: texto(fd, "mentor_id"),
      mentorado_nome: mentorado,
      mentorado_email: texto(fd, "mentorado_email"),
      objetivo: texto(fd, "objetivo"),
      sessoes_contratadas: sessoes,
      data_inicio: texto(fd, "data_inicio") ?? undefined,
      data_fim: texto(fd, "data_fim"),
    })
    .select("id")
    .single();
  if (error) falhar(volta, mensagemErro(error));
  revalidatePath("/mentorias");
  redirect(`${pagina(data.id)}?ok=${encodeURIComponent("Mentoria criada.")}`);
}

export async function atualizarMentoria(id: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "comercial", "mentor");
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("mentorias")
    .update({
      status: texto(fd, "status"),
      mentor_id: texto(fd, "mentor_id"),
      objetivo: texto(fd, "objetivo"),
      data_fim: texto(fd, "data_fim"),
    })
    .eq("id", id);
  if (error) falhar(pagina(id), mensagemErro(error));
  revalidatePath(pagina(id));
  sucesso(pagina(id), "Mentoria atualizada.");
}

export async function agendarSessao(mentoriaId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const inicio = inicioBrasilia(texto(fd, "inicio"));
  if (!inicio) falhar(pagina(mentoriaId), "Informe data e hora da sessão.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("sessoes_mentoria").insert({
    mentoria_id: mentoriaId,
    inicio,
    duracao_min: numeroForm(fd, "duracao_min") ?? 60,
    tema: texto(fd, "tema"),
    link_reuniao: texto(fd, "link_reuniao"),
    excecao_saldo: fd.get("excecao_saldo") === "on",
  });
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  revalidatePath("/agenda");
  sucesso(pagina(mentoriaId), "Sessão agendada.");
}

export async function registrarSessao(mentoriaId: string, sessaoId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const status = texto(fd, "status");
  if (!status || !["realizada", "cancelada", "no_show", "agendada"].includes(status)) falhar(pagina(mentoriaId), "Situação inválida.");
  const motivo = texto(fd, "motivo");
  if ((status === "cancelada" || status === "no_show") && !motivo) falhar(pagina(mentoriaId), "Informe o motivo do cancelamento ou do no-show.");
  const novoInicio = inicioBrasilia(texto(fd, "novo_inicio"));
  const supabase = await criarClienteServidor();
  const dados: Record<string, unknown> = {
    status,
    resumo: texto(fd, "resumo"),
    tema: texto(fd, "tema"),
    motivo,
  };
  if (status === "no_show") dados.consome_saldo = fd.get("consome_saldo") === "on";
  if (status === "agendada" && novoInicio) dados.inicio = novoInicio; // reagendamento: a data anterior fica na auditoria
  const { error } = await supabase.from("sessoes_mentoria").update(dados).eq("id", sessaoId);
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  revalidatePath("/agenda");
  sucesso(pagina(mentoriaId), "Sessão atualizada.");
}

export async function adicionarPlano(mentoriaId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const descricao = texto(fd, "descricao");
  if (!descricao) falhar(pagina(mentoriaId), "Descreva a ação.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("planos_acao").insert({
    mentoria_id: mentoriaId,
    sessao_id: texto(fd, "sessao_id"),
    descricao,
    responsavel: texto(fd, "responsavel"),
    prazo: texto(fd, "prazo"),
  });
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  sucesso(pagina(mentoriaId), "Ação adicionada ao plano.");
}

export async function mudarStatusItem(tabela: "planos_acao" | "metas_mentorado", mentoriaId: string, itemId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from(tabela).update({ status: texto(fd, "status") }).eq("id", itemId);
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  sucesso(pagina(mentoriaId), "Situação atualizada.");
}

export async function adicionarMeta(mentoriaId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const descricao = texto(fd, "descricao");
  if (!descricao) falhar(pagina(mentoriaId), "Descreva a meta.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("metas_mentorado").insert({
    mentoria_id: mentoriaId,
    descricao,
    indicador: texto(fd, "indicador"),
    valor_inicial: texto(fd, "valor_inicial"),
    valor_alvo: texto(fd, "valor_alvo"),
    prazo: texto(fd, "prazo"),
  });
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  sucesso(pagina(mentoriaId), "Meta adicionada.");
}

export async function registrarAvaliacao(mentoriaId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const nota = numeroForm(fd, "nota");
  if (nota === null || nota < 0 || nota > 10 || !Number.isInteger(nota)) falhar(pagina(mentoriaId), "A nota deve ser um número inteiro de 0 a 10.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("avaliacoes_mentoria").insert({
    mentoria_id: mentoriaId,
    sessao_id: texto(fd, "sessao_id"),
    nota,
    comentario: texto(fd, "comentario"),
  });
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  sucesso(pagina(mentoriaId), "Avaliação registrada.");
}

export async function enviarMaterial(mentoriaId: string, clienteId: string, fd: FormData) {
  await exigirPerfil("admin", "diretoria", "mentor");
  const arquivo = fd.get("arquivo");
  if (!arquivoInformado(arquivo)) falhar(pagina(mentoriaId), "Escolha um arquivo.");
  const supabase = await criarClienteServidor();
  const r = await enviarArquivo(supabase, `mentorias/${mentoriaId}`, arquivo);
  if (r.erro) falhar(pagina(mentoriaId), r.erro);
  const { error } = await supabase.from("documentos").insert({
    mentoria_id: mentoriaId,
    cliente_id: clienteId,
    categoria: texto(fd, "categoria") ?? "material",
    nome: texto(fd, "nome") ?? arquivo.name,
    storage_path: r.caminho,
  });
  if (error) falhar(pagina(mentoriaId), mensagemErro(error));
  revalidatePath(pagina(mentoriaId));
  sucesso(pagina(mentoriaId), "Material enviado.");
}
