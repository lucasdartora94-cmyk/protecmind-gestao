"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirPerfil, PAPEIS_ESCRITA_FINANCEIRO } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { falhar, mensagemErro, numeroForm, sucesso, texto } from "@/lib/acoes";
import { arquivoInformado, enviarArquivo } from "@/lib/arquivos";
import { lerCsvVendas } from "@/lib/importacao";

// ---------------------------------------------------------------------------
// Recebimentos (baixa, estorno, chargeback) — RF-FIN-02
// ---------------------------------------------------------------------------
export async function registrarRecebimento(parcelaId: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const volta = `/financeiro/receber/${parcelaId}`;
  const tipo = texto(fd, "tipo") ?? "pagamento";
  const meio = texto(fd, "meio_pagamento");
  const dataPagamento = texto(fd, "data_pagamento");
  const bruto = numeroForm(fd, "valor_bruto");
  const taxas = numeroForm(fd, "taxas") ?? 0;
  const idExterno = texto(fd, "id_externo");
  const arquivo = fd.get("comprovante");

  if (!meio || !dataPagamento) falhar(volta, "Informe meio e data do pagamento.");
  if (bruto === null || bruto <= 0) falhar(volta, "O valor pago deve ser maior que zero.");
  if (taxas < 0 || taxas > bruto) falhar(volta, "As taxas devem ficar entre zero e o valor pago.");
  const exigeComprovante = tipo === "pagamento" && (meio === "pix" || meio === "boleto") && !idExterno;
  if (exigeComprovante && !arquivoInformado(arquivo)) {
    falhar(volta, "Para PIX e boleto, anexe o comprovante ou informe o identificador da transação.");
  }

  const supabase = await criarClienteServidor();
  let comprovante: string | null = null;
  if (arquivoInformado(arquivo)) {
    const r = await enviarArquivo(supabase, `comprovantes/${parcelaId}`, arquivo);
    if (r.erro) falhar(volta, r.erro);
    comprovante = r.caminho!;
  }

  const { error } = await supabase.from("recebimentos").insert({
    parcela_id: parcelaId,
    tipo,
    meio_pagamento: meio,
    data_pagamento: dataPagamento,
    valor_bruto: bruto,
    taxas: tipo === "pagamento" ? taxas : 0,
    data_liquidacao: texto(fd, "data_liquidacao"),
    id_externo: idExterno,
    conta_bancaria_id: texto(fd, "conta_bancaria_id"),
    comprovante_path: comprovante,
    observacao: texto(fd, "observacao"),
  });
  if (error) {
    falhar(volta, error.code === "23505" ? "Essa transação já foi baixada antes (identificador repetido)." : mensagemErro(error));
  }
  revalidatePath("/financeiro", "layout");
  sucesso(volta, tipo === "pagamento" ? "Pagamento registrado." : "Estorno registrado.");
}

export async function cancelarParcela(parcelaId: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const motivo = texto(fd, "motivo");
  const volta = `/financeiro/receber/${parcelaId}`;
  if (!motivo) falhar(volta, "Informe o motivo do cancelamento.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("parcelas")
    .update({ status: "cancelada", motivo_cancelamento: motivo })
    .eq("id", parcelaId)
    .eq("status", "aberta");
  if (error) falhar(volta, mensagemErro(error));
  revalidatePath("/financeiro", "layout");
  sucesso(volta, "Parcela cancelada.");
}

// ---------------------------------------------------------------------------
// Contas a pagar — RF-FIN-04
// ---------------------------------------------------------------------------
export async function criarContaPagar(fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const volta = "/financeiro/pagar";
  const descricao = texto(fd, "descricao");
  const categoria = texto(fd, "categoria_id");
  const vencimento = texto(fd, "vencimento");
  const valor = numeroForm(fd, "valor");
  const meses = numeroForm(fd, "meses") ?? 1;
  if (!descricao || !categoria || !vencimento) falhar(volta, "Informe descrição, categoria e vencimento.");
  if (valor === null || valor <= 0) falhar(volta, "O valor deve ser maior que zero.");
  if (!Number.isInteger(meses) || meses < 1 || meses > 60) falhar(volta, "Recorrência entre 1 e 60 meses.");

  const supabase = await criarClienteServidor();
  if (fd.get("recorrente") === "on") {
    const { error } = await supabase.rpc("gerar_contas_recorrentes", {
      p_descricao: descricao,
      p_categoria_id: categoria,
      p_fornecedor: texto(fd, "fornecedor"),
      p_primeiro_vencimento: vencimento,
      p_valor: valor,
      p_meses: meses,
    });
    if (error) falhar(volta, mensagemErro(error));
  } else {
    const { error } = await supabase.from("contas_pagar").insert({
      descricao,
      categoria_id: categoria,
      fornecedor: texto(fd, "fornecedor"),
      vencimento,
      valor,
      observacao: texto(fd, "observacao"),
    });
    if (error) falhar(volta, mensagemErro(error));
  }
  revalidatePath("/financeiro", "layout");
  sucesso(volta, fd.get("recorrente") === "on" ? `Conta recorrente criada para ${meses} meses.` : "Conta cadastrada.");
}

export async function pagarConta(id: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const volta = "/financeiro/pagar";
  const dataPagamento = texto(fd, "data_pagamento");
  const valor = numeroForm(fd, "valor_pago");
  if (!dataPagamento || valor === null || valor <= 0) falhar(volta, "Informe data e valor pago.");
  const supabase = await criarClienteServidor();
  let comprovante: string | null = null;
  const arquivo = fd.get("comprovante");
  if (arquivoInformado(arquivo)) {
    const r = await enviarArquivo(supabase, `contas-pagar/${id}`, arquivo);
    if (r.erro) falhar(volta, r.erro);
    comprovante = r.caminho!;
  }
  const { error } = await supabase
    .from("contas_pagar")
    .update({
      status: "paga",
      data_pagamento: dataPagamento,
      valor_pago: valor,
      conta_bancaria_id: texto(fd, "conta_bancaria_id"),
      comprovante_path: comprovante,
    })
    .eq("id", id)
    .eq("status", "aberta");
  if (error) falhar(volta, mensagemErro(error));
  revalidatePath("/financeiro", "layout");
  sucesso(volta, "Pagamento registrado.");
}

export async function cancelarConta(id: string, fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const motivo = texto(fd, "motivo");
  if (!motivo) falhar("/financeiro/pagar", "Informe o motivo do cancelamento.");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("contas_pagar").update({ status: "cancelada", motivo_cancelamento: motivo }).eq("id", id).eq("status", "aberta");
  if (error) falhar("/financeiro/pagar", mensagemErro(error));
  revalidatePath("/financeiro", "layout");
  sucesso("/financeiro/pagar", "Conta cancelada.");
}

// ---------------------------------------------------------------------------
// Importação de vendas de produtos digitais — RF-FIN-06 (idempotente)
// ---------------------------------------------------------------------------
export async function importarVendas(fd: FormData) {
  await exigirPerfil(...PAPEIS_ESCRITA_FINANCEIRO);
  const volta = "/financeiro/vendas";
  const conteudo = texto(fd, "conteudo");
  const nomeArquivo = texto(fd, "nome_arquivo") ?? "vendas.csv";
  if (!conteudo) falhar(volta, "Escolha um arquivo CSV.");

  const { vendas, erros } = lerCsvVendas(conteudo);
  if (!vendas.length) falhar(volta, erros[0]?.mensagem ?? "Nenhuma venda válida no arquivo.");

  const supabase = await criarClienteServidor();
  const hash = createHash("sha256").update(conteudo).digest("hex");
  const { data: lote, error: erroLote } = await supabase
    .from("lotes_importacao")
    .insert({ tipo: "vendas_produtos", nome_arquivo: nomeArquivo, hash_arquivo: hash, linhas_erro: erros.length })
    .select("id")
    .single();
  if (erroLote) {
    falhar(volta, erroLote.code === "23505" ? "Este arquivo já foi importado antes. Nada foi duplicado." : mensagemErro(erroLote));
  }

  // garante os produtos (cria os que ainda não existem, com o preço da primeira venda)
  const nomes = [...new Set(vendas.map((v) => v.produto))];
  const { data: existentes } = await supabase.from("produtos_digitais").select("id, nome").in("nome", nomes);
  const mapa = new Map((existentes ?? []).map((p) => [p.nome, p.id as string]));
  const novos = nomes.filter((n) => !mapa.has(n)).map((n) => ({ nome: n, preco: vendas.find((v) => v.produto === n)!.preco }));
  if (novos.length) {
    const { data: criados, error } = await supabase.from("produtos_digitais").insert(novos).select("id, nome");
    if (error) falhar(volta, mensagemErro(error));
    for (const p of criados ?? []) mapa.set(p.nome, p.id);
  }

  // ignora vendas que já existem em vez de falhar o lote inteiro
  // vendas idênticas no mesmo arquivo (mesmo produto, data e preço) recebem ocorrência 1, 2, 3…
  const contagem = new Map<string, number>();
  const linhas = vendas.map((v) => {
    const chave = `${v.produto}|${v.dataHora}|${v.preco}`;
    const ocorrencia = (contagem.get(chave) ?? 0) + 1;
    contagem.set(chave, ocorrencia);
    return {
      produto_id: mapa.get(v.produto)!,
      data_hora: v.dataHora,
      preco: v.preco,
      taxa: v.taxa,
      ocorrencia,
      lote_importacao_id: lote.id,
    };
  });
  const { data: inseridas, error } = await supabase
    .from("vendas_produtos")
    .upsert(linhas, { onConflict: "produto_id,data_hora,preco,ocorrencia", ignoreDuplicates: true })
    .select("id");
  if (error) falhar(volta, mensagemErro(error));
  const ok = inseridas?.length ?? 0;
  await supabase.from("lotes_importacao").update({ linhas_ok: ok }).eq("id", lote.id);

  revalidatePath("/financeiro", "layout");
  const ignoradas = vendas.length - ok;
  sucesso(
    volta,
    `${ok} venda(s) importada(s)` + (ignoradas ? `, ${ignoradas} já existiam` : "") + (erros.length ? `, ${erros.length} linha(s) com erro` : "") + ".",
  );
}
