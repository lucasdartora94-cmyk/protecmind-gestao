import { describe, expect, it } from "vitest";
import { cnpjValido, cpfValido, somenteDigitos } from "./documento";

describe("CPF e CNPJ", () => {
  it("valida dígitos verificadores", () => {
    expect(cpfValido("123.456.789-09")).toBe(true);
    expect(cpfValido("123.456.789-00")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  });
  it("normaliza para dígitos", () => {
    expect(somenteDigitos("11.222.333/0001-81")).toBe("11222333000181");
  });
});
