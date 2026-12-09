import { describe, expect, it } from "vitest";
import { formatarCep, lerRespostaViaCep, normalizarCep } from "./cep";

describe("cep", () => {
  it("normaliza e formata", () => {
    expect(normalizarCep("95020-000")).toBe("95020000");
    expect(normalizarCep("9502")).toBeNull();
    expect(formatarCep("95020000")).toBe("95020-000");
    expect(formatarCep("950")).toBe("950");
  });
  it("lê a resposta do ViaCEP", () => {
    expect(
      lerRespostaViaCep({ cep: "01001-000", logradouro: "Praça da Sé", complemento: "lado ímpar", bairro: "Sé", localidade: "São Paulo", uf: "SP" }),
    ).toEqual({ cep: "01001000", logradouro: "Praça da Sé", complemento: "lado ímpar", bairro: "Sé", cidade: "São Paulo", uf: "SP" });
    expect(lerRespostaViaCep({ erro: "true" })).toBeNull();
    expect(lerRespostaViaCep(null)).toBeNull();
  });
});
