import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alertas, Cabecalho } from "@/components/ui";
import { exigirPerfil, PAPEIS_COMERCIAL } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Cliente } from "@/lib/tipos";
import { FormCliente } from "../../form-cliente";
import { atualizarCliente } from "../../actions";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditarCliente({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await exigirPerfil(...PAPEIS_COMERCIAL);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("clientes").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <>
      <Cabecalho titulo={`Editar ${data.nome}`} />
      <Alertas erro={sp.erro} />
      <FormCliente acao={atualizarCliente.bind(null, id)} cliente={data as Cliente} />
    </>
  );
}
