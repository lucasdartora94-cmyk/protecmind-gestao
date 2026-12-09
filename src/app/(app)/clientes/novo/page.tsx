import type { Metadata } from "next";
import { Alertas, Cabecalho } from "@/components/ui";
import { exigirPerfil, PAPEIS_COMERCIAL } from "@/lib/auth";
import { FormCliente } from "../form-cliente";
import { criarCliente } from "../actions";

export const metadata: Metadata = { title: "Novo cliente" };

export default async function NovoCliente({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const sp = await searchParams;
  return (
    <>
      <Cabecalho titulo="Novo cliente" />
      <Alertas erro={sp.erro} />
      <FormCliente acao={criarCliente} />
    </>
  );
}
