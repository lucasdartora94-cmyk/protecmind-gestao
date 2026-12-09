// Importação de vendas de produtos digitais por CSV (RF-FIN-06).
// Aceita o formato das abas mensais da planilha atual:
//   Nome do Produto; Preço do Produto; Valor Liquido; Data de Venda
// Separador ";" ou ","; decimais com vírgula ou ponto; data dd/mm/aaaa com hora opcional (hh:mm ou hh:mm:ss) ou aaaa-mm-dd.

export interface VendaImportada {
  linha: number;
  produto: string;
  preco: number;
  valorLiquido: number;
  taxa: number;
  dataHora: string; // ISO com fuso -03:00
}

export interface ErroImportacao {
  linha: number;
  mensagem: string;
}

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

const COLUNAS: Record<string, "produto" | "preco" | "liquido" | "data"> = {
  nomedoproduto: "produto",
  produto: "produto",
  precodoproduto: "preco",
  preco: "preco",
  valorbruto: "preco",
  valorliquido: "liquido",
  liquido: "liquido",
  datadevenda: "data",
  data: "data",
  datadavenda: "data",
};

function dividirLinha(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (c === sep && !aspas) {
      out.push(atual.trim());
      atual = "";
    } else atual += c;
  }
  out.push(atual.trim());
  return out;
}

export function lerNumero(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function lerDataHora(texto: string): string | null {
  const t = texto.trim();
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  let a: string, mes: string, d: string, h = "00", mi = "00", s = "00";
  if (m) {
    [, d, mes, a] = m;
    h = m[4] ?? h;
    mi = m[5] ?? mi;
    s = m[6] ?? s;
  } else {
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m) return null;
    [, a, mes, d] = m;
    h = m[4] ?? h;
    mi = m[5] ?? mi;
    s = m[6] ?? s;
  }
  const iso = `${a}-${mes}-${d}T${h}:${mi}:${s}-03:00`;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  // rejeita datas impossíveis como 31/02
  const conferencia = dt.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return conferencia === `${a}-${mes}-${d}` ? iso : null;
}

export function lerCsvVendas(conteudo: string): { vendas: VendaImportada[]; erros: ErroImportacao[] } {
  const linhas = conteudo.replace(/^﻿/, "").split(/\r?\n/);
  const cabecalhoIdx = linhas.findIndex((l) => l.trim() !== "");
  if (cabecalhoIdx < 0) return { vendas: [], erros: [{ linha: 0, mensagem: "Arquivo vazio" }] };

  const cab = linhas[cabecalhoIdx];
  const sep = (cab.match(/;/g)?.length ?? 0) >= (cab.match(/,/g)?.length ?? 0) ? ";" : ",";
  const indices: Partial<Record<"produto" | "preco" | "liquido" | "data", number>> = {};
  dividirLinha(cab, sep).forEach((nome, i) => {
    const campo = COLUNAS[normalizar(nome)];
    if (campo && indices[campo] === undefined) indices[campo] = i;
  });
  const faltando = (["produto", "preco", "data"] as const).filter((c) => indices[c] === undefined);
  if (faltando.length) {
    return {
      vendas: [],
      erros: [{ linha: cabecalhoIdx + 1, mensagem: `Colunas obrigatórias ausentes: ${faltando.join(", ")}` }],
    };
  }

  const vendas: VendaImportada[] = [];
  const erros: ErroImportacao[] = [];
  for (let i = cabecalhoIdx + 1; i < linhas.length; i++) {
    if (!linhas[i].trim()) continue;
    const cols = dividirLinha(linhas[i], sep);
    const numLinha = i + 1;
    const produto = cols[indices.produto!] ?? "";
    // linhas de total/meta da planilha ("Total:", "Meta de Vendas:") não são vendas
    if (!produto) {
      continue;
    }
    const preco = lerNumero(cols[indices.preco!] ?? "");
    const liquidoTxt = indices.liquido !== undefined ? cols[indices.liquido] ?? "" : "";
    const liquido = liquidoTxt ? lerNumero(liquidoTxt) : preco;
    const dataHora = lerDataHora(cols[indices.data!] ?? "");
    if (preco === null || preco < 0) {
      erros.push({ linha: numLinha, mensagem: "Preço inválido" });
      continue;
    }
    if (liquido === null || liquido < 0 || liquido > preco) {
      erros.push({ linha: numLinha, mensagem: "Valor líquido inválido (deve ficar entre 0 e o preço)" });
      continue;
    }
    if (!dataHora) {
      erros.push({ linha: numLinha, mensagem: "Data inválida (use dd/mm/aaaa ou aaaa-mm-dd)" });
      continue;
    }
    vendas.push({
      linha: numLinha,
      produto: produto.trim(),
      preco,
      valorLiquido: liquido,
      taxa: Math.round((preco - liquido) * 100) / 100,
      dataHora,
    });
  }
  return { vendas, erros };
}
