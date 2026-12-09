import { Selo } from "./ui";

export function SeloContrato({ status }: { status: string }) {
  const m: Record<string, [string, "verde" | "cinza" | "vermelho" | "amarelo"]> = {
    ativo: ["Ativo", "verde"],
    rascunho: ["Rascunho", "amarelo"],
    encerrado: ["Encerrado", "cinza"],
    cancelado: ["Cancelado", "vermelho"],
  };
  const [rotulo, cor] = m[status] ?? [status, "cinza"];
  return <Selo cor={cor}>{rotulo}</Selo>;
}

export function SeloParcela({ status, vencida }: { status: string; vencida?: boolean }) {
  if (vencida) return <Selo cor="vermelho">{status === "parcial" ? "Parcial · vencida" : "Vencida"}</Selo>;
  const m: Record<string, [string, "verde" | "cinza" | "amarelo" | "azul"]> = {
    aberta: ["Em aberto", "azul"],
    parcial: ["Parcial", "amarelo"],
    paga: ["Paga", "verde"],
    cancelada: ["Cancelada", "cinza"],
  };
  const [rotulo, cor] = m[status] ?? [status, "cinza"];
  return <Selo cor={cor}>{rotulo}</Selo>;
}

export function SeloMentoria({ status }: { status: string }) {
  const m: Record<string, [string, "verde" | "cinza" | "amarelo" | "vermelho"]> = {
    ativa: ["Ativa", "verde"],
    pausada: ["Pausada", "amarelo"],
    concluida: ["Concluída", "cinza"],
    cancelada: ["Cancelada", "vermelho"],
  };
  const [rotulo, cor] = m[status] ?? [status, "cinza"];
  return <Selo cor={cor}>{rotulo}</Selo>;
}

export function SeloSessao({ status }: { status: string }) {
  const m: Record<string, [string, "verde" | "cinza" | "azul" | "vermelho"]> = {
    agendada: ["Agendada", "azul"],
    realizada: ["Realizada", "verde"],
    cancelada: ["Cancelada", "cinza"],
    no_show: ["No-show", "vermelho"],
  };
  const [rotulo, cor] = m[status] ?? [status, "cinza"];
  return <Selo cor={cor}>{rotulo}</Selo>;
}
