import { describe, expect, it } from "vitest";
import { cac, ctr, dividir, taxaComparecimento, ticketMedio, variacao } from "./indicadores";
import { moeda, percentual, data, documento, hojeISO, NAO_DISPONIVEL } from "./formato";

describe("indicadores com denominador zero ou dado ausente", () => {
  it("dividir retorna null em vez de zero", () => {
    expect(dividir(10, 0)).toBeNull();
    expect(dividir(null, 5)).toBeNull();
    expect(dividir(10, undefined)).toBeNull();
    expect(dividir(10, 4)).toBe(2.5);
  });
  it("ticket médio sem vendas é não disponível", () => {
    expect(ticketMedio(0, 0)).toBeNull();
    expect(moeda(ticketMedio(0, 0))).toBe(NAO_DISPONIVEL);
    expect(ticketMedio(9600, 2)).toBe(4800);
  });
  it("CTR só existe com impressões registradas", () => {
    expect(ctr(10, null)).toBeNull();
    expect(ctr(10, 0)).toBeNull();
    expect(ctr(5, 200)).toBe(2.5);
  });
  it("CAC usa apenas investimento em tráfego pago", () => {
    expect(cac(1023, 1)).toBe(1023);
    expect(cac(1023, 0)).toBeNull();
  });
  it("comparecimento com agendadas elegíveis", () => {
    expect(taxaComparecimento(5, 6)).toBeCloseTo(0.8333, 3);
    expect(taxaComparecimento(0, 0)).toBeNull();
  });
  it("variação com período anterior zero é não disponível", () => {
    expect(variacao(27, 23)).toBeCloseTo(0.1739, 3);
    expect(variacao(5, 0)).toBeNull();
  });
});

describe("formatação pt-BR", () => {
  it("formata moeda e percentual", () => {
    expect(moeda(1234.5).replace(/\s/g, " ")).toBe("R$ 1.234,50");
    expect(moeda("10")).toContain("10,00");
    expect(percentual(0.25)).toBe("25%");
    expect(percentual(null)).toBe(NAO_DISPONIVEL);
  });
  it("datas sem hora não mudam de dia por causa do fuso", () => {
    expect(data("2026-01-31")).toBe("31/01/2026");
  });
  it("hoje no fuso de Brasília", () => {
    expect(hojeISO(new Date("2026-12-10T02:00:00Z"))).toBe("2026-12-09");
  });
  it("formata CPF e CNPJ", () => {
    expect(documento("12345678909")).toBe("123.456.789-09");
    expect(documento("11222333000181")).toBe("11.222.333/0001-81");
  });
});
