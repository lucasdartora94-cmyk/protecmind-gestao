import { describe, expect, it } from "vitest";
import { consolidarFluxo, totaisPorCategoria, chavePeriodo, type LinhaFluxo } from "./fluxo";

const linhas: LinhaFluxo[] = [
  { situacao: "realizado", tipo: "entrada", data_caixa: "2026-01-10", categoria: "Contratos", valor: "333.33" },
  { situacao: "realizado", tipo: "entrada", data_caixa: "2026-01-15", categoria: "Estornos e chargebacks", valor: "-333.33" },
  { situacao: "realizado", tipo: "saida", data_caixa: "2026-01-05", categoria: "Tráfego pago", valor: "-480" },
  { situacao: "realizado", tipo: "entrada", data_caixa: "2026-01-20", categoria: "Produtos digitais", valor: 131.57 },
  { situacao: "projetado", tipo: "entrada", data_caixa: "2026-02-10", categoria: "Contratos", valor: 333.33 },
  { situacao: "projetado", tipo: "saida", data_caixa: "2026-02-05", categoria: "Tráfego pago", valor: -500 },
];

describe("consolidarFluxo", () => {
  it("agrupa por mês separando realizado e projetado, com saldo acumulado", () => {
    const r = consolidarFluxo(linhas, "mes", 1000);
    expect(r.map((p) => p.chave)).toEqual(["2026-01", "2026-02"]);
    expect(r[0]).toMatchObject({
      rotulo: "jan/26",
      entradasRealizadas: 131.57,
      saidasRealizadas: -480,
      resultadoRealizado: -348.43,
      saldoRealizado: 651.57,
      saldoProjetado: 651.57,
    });
    expect(r[1]).toMatchObject({ entradasProjetadas: 333.33, saidasProjetadas: -500, saldoRealizado: 651.57, saldoProjetado: 484.9 });
  });
  it("período sem movimento não gera linha e lista vazia devolve vazio", () => {
    expect(consolidarFluxo([], "mes", 500)).toEqual([]);
  });
  it("semana começa na segunda-feira", () => {
    expect(chavePeriodo("2026-01-11", "semana").chave).toBe("2026-01-05"); // domingo → segunda anterior
    expect(chavePeriodo("2026-01-12", "semana").chave).toBe("2026-01-12");
  });
  it("totais por categoria", () => {
    const t = totaisPorCategoria(linhas);
    expect(t.find((x) => x.categoria === "Tráfego pago")).toEqual({ categoria: "Tráfego pago", tipo: "saida", realizado: -480, projetado: -500 });
    expect(t[0].tipo).toBe("entrada");
  });
});
