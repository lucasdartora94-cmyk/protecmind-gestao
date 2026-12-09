"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { classeBotao } from "./ui";

/** Botão de envio que fica desabilitado enquanto a Server Action roda (evita envio duplicado). */
export function BotaoEnviar({
  children,
  variante = "primario",
  confirmar,
}: {
  children: ReactNode;
  variante?: "primario" | "secundario" | "perigo" | "fantasma";
  confirmar?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={classeBotao(variante)}
      onClick={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {pending ? "Salvando…" : children}
    </button>
  );
}
