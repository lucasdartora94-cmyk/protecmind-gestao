import { describe, expect, it } from "vitest";
import { simularParcelas } from "./parcelas";

describe("simularParcelas (espelho de public.gerar_parcelas)", () => {
  it("soma das parcelas é igual ao valor total e a diferença vai para a última", () => {
    const p = simularParcelas(1000, 3, "2026-01-10");
    expect(p.map((x) => x.valor)).toEqual([333.33, 333.33, 333.34]);
    expect(p.reduce((s, x) => s + Math.round(x.valor * 100), 0)).toBe(100000);
  });
  it("vencimentos mensais respeitam o fim do mês", () => {
    const p = simularParcelas(300, 3, "2026-01-31");
    expect(p.map((x) => x.vencimento)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });
  it("12 parcelas de mentoria (12 × 400)", () => {
    const p = simularParcelas(4800, 12, "2026-06-10");
    expect(p).toHaveLength(12);
    expect(p.every((x) => x.valor === 400)).toBe(true);
    expect(p[11].vencimento).toBe("2027-05-10");
  });
  it("valor zero não gera parcelas e quantidade inválida falha", () => {
    expect(simularParcelas(0, 3, "2026-01-01")).toEqual([]);
    expect(() => simularParcelas(100, 0, "2026-01-01")).toThrow();
    expect(() => simularParcelas(100, 61, "2026-01-01")).toThrow();
  });
});
