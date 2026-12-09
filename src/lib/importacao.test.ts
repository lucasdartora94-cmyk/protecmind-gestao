import { describe, expect, it } from "vitest";
import { lerCsvVendas, lerDataHora, lerNumero } from "./importacao";

describe("importação de vendas de produtos digitais", () => {
  it("lê o formato da planilha atual com ; e vírgula decimal", () => {
    const csv = [
      "Nome do Produto;Preço do Produto;Valor Liquido;Data de Venda",
      "LGPD na Prática;127,00;110,94;02/10/2024",
      "Curso Analista SOC 360°;149,90;131,57;01/08/2025 09:23:51",
      ";Total:;1.234,00;",
    ].join("\n");
    const { vendas, erros } = lerCsvVendas(csv);
    expect(erros).toEqual([]);
    expect(vendas).toHaveLength(2);
    expect(vendas[0]).toMatchObject({ produto: "LGPD na Prática", preco: 127, valorLiquido: 110.94, taxa: 16.06, dataHora: "2024-10-02T00:00:00-03:00" });
    expect(vendas[1].dataHora).toBe("2025-08-01T09:23:51-03:00");
  });
  it("aceita vírgula como separador e datas ISO", () => {
    const { vendas } = lerCsvVendas('produto,preco,valor liquido,data\n"Combo01: Governança, Segurança",149.9,129,2024-10-24');
    expect(vendas[0]).toMatchObject({ produto: "Combo01: Governança, Segurança", preco: 149.9, taxa: 20.9 });
  });
  it("reporta erros por linha sem interromper as demais", () => {
    const csv = "Nome do Produto;Preço do Produto;Valor Liquido;Data de Venda\nA;abc;1;01/01/2025\nB;10;20;01/01/2025\nC;10;9;31/02/2025\nD;10;9;01/03/2025";
    const { vendas, erros } = lerCsvVendas(csv);
    expect(vendas.map((v) => v.produto)).toEqual(["D"]);
    expect(erros.map((e) => e.linha)).toEqual([2, 3, 4]);
  });
  it("exige as colunas obrigatórias", () => {
    expect(lerCsvVendas("foo;bar\n1;2").erros[0].mensagem).toContain("Colunas obrigatórias");
  });
  it("lê números e datas", () => {
    expect(lerNumero("R$ 1.234,56")).toBe(1234.56);
    expect(lerNumero("")).toBeNull();
    expect(lerDataHora("29/02/2024")).toBe("2024-02-29T00:00:00-03:00");
    expect(lerDataHora("29/02/2025")).toBeNull();
  });
});
