"use client";
import { useState } from "react";
import { lerCsvVendas, type ErroImportacao, type VendaImportada } from "@/lib/importacao";
import { dataHora, moeda } from "@/lib/formato";
import { BotaoEnviar } from "@/components/botao-enviar";
import { Tabela, Td } from "@/components/ui";

/** Lê o CSV no navegador, mostra a prévia e só então envia para o servidor. */
export function ImportarVendas({ acao }: { acao: (fd: FormData) => Promise<void> }) {
  const [arquivo, setArquivo] = useState<{ nome: string; conteudo: string } | null>(null);
  const [previa, setPrevia] = useState<{ vendas: VendaImportada[]; erros: ErroImportacao[] } | null>(null);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const buffer = await f.arrayBuffer();
    // planilhas exportadas pelo Excel em pt-BR costumam vir em Windows-1252
    let conteudo = new TextDecoder("utf-8").decode(buffer);
    if (conteudo.includes("�")) conteudo = new TextDecoder("windows-1252").decode(buffer);
    setArquivo({ nome: f.name, conteudo });
    setPrevia(lerCsvVendas(conteudo));
  }

  const total = previa?.vendas.reduce((s, v) => s + v.preco, 0) ?? 0;
  const liquido = previa?.vendas.reduce((s, v) => s + v.valorLiquido, 0) ?? 0;

  return (
    <div className="space-y-4">
      <input type="file" accept=".csv,text/csv" onChange={escolher} />
      {previa && (
        <>
          <p className="text-sm">
            <strong>{previa.vendas.length}</strong> venda(s) válidas · bruto {moeda(total)} · líquido {moeda(liquido)}
            {previa.erros.length > 0 && <span className="text-red-700"> · {previa.erros.length} linha(s) com erro</span>}
          </p>
          {previa.erros.length > 0 && (
            <ul className="max-h-40 overflow-auto rounded border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {previa.erros.map((e) => (
                <li key={e.linha}>
                  Linha {e.linha}: {e.mensagem}
                </li>
              ))}
            </ul>
          )}
          {previa.vendas.length > 0 && (
            <>
              <Tabela cabecalho={["Linha", "Produto", "Data", "Preço", "Taxa", "Líquido"]}>
                {previa.vendas.slice(0, 20).map((v) => (
                  <tr key={v.linha}>
                    <Td>{v.linha}</Td>
                    <Td>{v.produto}</Td>
                    <Td>{dataHora(v.dataHora)}</Td>
                    <Td>{moeda(v.preco)}</Td>
                    <Td>{moeda(v.taxa)}</Td>
                    <Td>{moeda(v.valorLiquido)}</Td>
                  </tr>
                ))}
              </Tabela>
              {previa.vendas.length > 20 && <p className="text-xs text-slate-500">Mostrando 20 de {previa.vendas.length}.</p>}
              <form action={acao}>
                <input type="hidden" name="conteudo" value={arquivo?.conteudo ?? ""} />
                <input type="hidden" name="nome_arquivo" value={arquivo?.nome ?? ""} />
                <BotaoEnviar>Confirmar importação</BotaoEnviar>
              </form>
            </>
          )}
        </>
      )}
    </div>
  );
}
