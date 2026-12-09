"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPerfil, PAPEIS_COMERCIAL } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { falhar, mensagemErro, numeroForm, sucesso, texto } from "@/lib/acoes";

export async function criarContrato(fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const volta = `/contratos/novo${texto(fd, "cliente_id") ? `?cliente=${texto(fd, "cliente_id")}` : ""}`;
  const cliente = texto(fd, "cliente_id");
  const valor = numeroForm(fd, "valor_total");
  const parcelas = numeroForm(fd, "num_parcelas");
  const inicio = texto(fd, "data_inicio");
  const venc = texto(fd, "primeiro_vencimento");
  const meio = texto(fd, "meio_pagamento");
  if (!cliente) falhar(volta, "Escolha o cliente.");
  if (valor === null || valor < 0) falhar(volta, "Informe o valor total do contrato.");
  if (!parcelas || !Number.isInteger(parcelas) || parcelas < 1 || parcelas > 60) falhar(volta, "Parcelas devem ficar entre 1 e 60.");
  if (!inicio || !venc || !meio) falhar(volta, "Informe início, primeiro vencimento e meio de pagamento.");

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("criar_contrato", {
    p_cliente_id: cliente,
    p_servico_id: texto(fd, "servico_id"),
    p_descricao: texto(fd, "descricao"),
    p_valor_total: valor,
    p_data_inicio: inicio,
    p_data_fim: texto(fd, "data_fim"),
    p_horas: numeroForm(fd, "horas_contratadas"),
    p_sessoes: numeroForm(fd, "sessoes_contratadas"),
    p_meio: meio,
    p_num_parcelas: parcelas,
    p_primeiro_vencimento: venc,
    p_observacoes: texto(fd, "observacoes"),
    p_contrato_origem_id: texto(fd, "contrato_origem_id"),
  });
  if (error) falhar(volta, mensagemErro(error));
  revalidatePath("/contratos");
  redirect(`/contratos/${data}?ok=${encodeURIComponent("Contrato criado com as parcelas geradas.")}`);
}

export async function cancelarContrato(id: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_contrato", { p_contrato_id: id, p_motivo: texto(fd, "motivo") ?? "" });
  if (error) falhar(`/contratos/${id}`, mensagemErro(error));
  revalidatePath(`/contratos/${id}`);
  sucesso(`/contratos/${id}`, "Contrato cancelado. Parcelas em aberto foram canceladas.");
}

export async function encerrarContrato(id: string) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("contratos").update({ status: "encerrado" }).eq("id", id).eq("status", "ativo");
  if (error) falhar(`/contratos/${id}`, mensagemErro(error));
  revalidatePath(`/contratos/${id}`);
  sucesso(`/contratos/${id}`, "Contrato encerrado.");
}

export async function registrarAditivo(id: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const descricao = texto(fd, "descricao");
  if (!descricao) falhar(`/contratos/${id}`, "Descreva o aditivo.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_aditivo", {
    p_contrato_id: id,
    p_descricao: descricao,
    p_valor: numeroForm(fd, "valor") ?? 0,
    p_nova_data_fim: texto(fd, "nova_data_fim"),
    p_sessoes_adicionais: numeroForm(fd, "sessoes_adicionais") ?? 0,
    p_horas_adicionais: numeroForm(fd, "horas_adicionais") ?? 0,
    p_num_parcelas: numeroForm(fd, "num_parcelas"),
    p_primeiro_vencimento: texto(fd, "primeiro_vencimento"),
  });
  if (error) falhar(`/contratos/${id}`, mensagemErro(error));
  revalidatePath(`/contratos/${id}`);
  sucesso(`/contratos/${id}`, "Aditivo registrado.");
}

export async function registrarNfse(parcelaId: string, contratoId: string, fd: FormData) {
  await exigirPerfil("admin", "financeiro");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("parcelas").update({ nfse_numero: texto(fd, "nfse_numero") }).eq("id", parcelaId);
  if (error) falhar(`/contratos/${contratoId}`, mensagemErro(error));
  revalidatePath(`/contratos/${contratoId}`);
  sucesso(`/contratos/${contratoId}`, "Número da NFS-e registrado.");
}
