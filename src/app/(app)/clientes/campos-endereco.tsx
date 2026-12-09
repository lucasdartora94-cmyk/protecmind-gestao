"use client";
import { useRef, useState } from "react";
import { Campo } from "@/components/ui";
import { buscarCep, formatarCep, normalizarCep } from "@/lib/cep";
import type { Cliente } from "@/lib/tipos";

type CamposTexto = "logradouro" | "complemento" | "bairro" | "cidade" | "uf";

export function CamposEndereco({ cliente }: { cliente?: Cliente }) {
  const [cep, setCep] = useState(cliente?.cep ? formatarCep(cliente.cep) : "");
  const [valores, setValores] = useState<Record<CamposTexto, string>>({
    logradouro: cliente?.logradouro ?? "",
    complemento: cliente?.complemento ?? "",
    bairro: cliente?.bairro ?? "",
    cidade: cliente?.cidade ?? "",
    uf: cliente?.uf ?? "",
  });
  const [aviso, setAviso] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const numero = useRef<HTMLInputElement>(null);
  const ultimo = useRef<string | null>(null);

  async function consultar(valor: string) {
    const d = normalizarCep(valor);
    if (!d || d === ultimo.current) return;
    ultimo.current = d;
    setBuscando(true);
    setAviso(null);
    try {
      const e = await buscarCep(d, AbortSignal.timeout(8000));
      if (!e) {
        setAviso("CEP não encontrado. Preencha o endereço à mão.");
        return;
      }
      setValores((v) => ({ ...v, logradouro: e.logradouro, bairro: e.bairro, cidade: e.cidade, uf: e.uf, complemento: v.complemento || e.complemento }));
      numero.current?.focus();
    } catch {
      setAviso("Não foi possível consultar o CEP agora. Preencha o endereço à mão.");
    } finally {
      setBuscando(false);
    }
  }

  const campo = (k: CamposTexto) => ({
    name: k,
    value: valores[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValores((v) => ({ ...v, [k]: e.target.value })),
  });

  return (
    <>
      <Campo rotulo="CEP" dica={buscando ? "Buscando endereço…" : (aviso ?? "Preenche o endereço automaticamente.")}>
        <input
          name="cep"
          inputMode="numeric"
          maxLength={9}
          value={cep}
          onChange={(e) => {
            const f = formatarCep(e.target.value);
            setCep(f);
            if (normalizarCep(f)) void consultar(f);
          }}
          onBlur={() => void consultar(cep)}
        />
      </Campo>
      <Campo rotulo="Rua / avenida" className="sm:col-span-2">
        <input {...campo("logradouro")} />
      </Campo>
      <Campo rotulo="Número">
        <input name="numero" ref={numero} defaultValue={cliente?.numero ?? ""} />
      </Campo>
      <Campo rotulo="Complemento">
        <input {...campo("complemento")} />
      </Campo>
      <Campo rotulo="Bairro">
        <input {...campo("bairro")} />
      </Campo>
      <Campo rotulo="Cidade">
        <input {...campo("cidade")} />
      </Campo>
      <Campo rotulo="UF">
        <input {...campo("uf")} maxLength={2} className="uppercase" />
      </Campo>
    </>
  );
}
