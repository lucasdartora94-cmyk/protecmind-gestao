import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/ui";
import { SeloSessao } from "@/components/selos";
import { exigirPerfil } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";
import { hojeISO } from "@/lib/formato";

export const metadata: Metadata = { title: "Agenda" };

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

function segundaDaSemana(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
function somarDias(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const diaBrasilia = (ts: string) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const horaBrasilia = (ts: string) => new Date(ts).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

export default async function Agenda({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const perfil = await exigirPerfil();
  const sp = await searchParams;
  const hoje = hojeISO();
  const inicio = segundaDaSemana(sp.semana ?? hoje);
  const fim = somarDias(inicio, 7);
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("sessoes_mentoria")
    .select("id, inicio, duracao_min, status, tema, link_reuniao, mentoria_id, mentor_id, mentorias(mentorado_nome), perfis:mentor_id(nome)")
    .gte("inicio", `${inicio}T00:00:00-03:00`)
    .lt("inicio", `${fim}T00:00:00-03:00`)
    .order("inicio");
  const mentor = sp.mentor ?? (perfil.papel === "mentor" ? perfil.id : "");
  if (mentor) consulta = consulta.eq("mentor_id", mentor);
  const [{ data: sessoes }, { data: mentores }] = await Promise.all([
    consulta,
    supabase.from("perfis").select("id, nome").eq("papel", "mentor").eq("ativo", true).order("nome"),
  ]);

  const porDia = new Map<string, typeof sessoes>();
  for (const s of sessoes ?? []) {
    const d = diaBrasilia(s.inicio);
    porDia.set(d, [...(porDia.get(d) ?? []), s]);
  }
  const [a1, m1, d1] = inicio.split("-");
  const [, m2, d2] = somarDias(inicio, 6).split("-");

  return (
    <>
      <Cabecalho titulo="Agenda" descricao={`Semana de ${d1}/${m1} a ${d2}/${m2}/${a1} · sessões de mentoria`} />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={{ query: { ...sp, semana: somarDias(inicio, -7) } }} className="rounded-md border border-slate-300 bg-white px-3 py-2">
          ← Semana anterior
        </Link>
        <Link href={{ query: { ...sp, semana: hoje } }} className="rounded-md border border-slate-300 bg-white px-3 py-2">
          Hoje
        </Link>
        <Link href={{ query: { ...sp, semana: somarDias(inicio, 7) } }} className="rounded-md border border-slate-300 bg-white px-3 py-2">
          Próxima semana →
        </Link>
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="semana" value={inicio} />
          <select name="mentor" defaultValue={mentor}>
            <option value="">Todos os mentores</option>
            {(mentores ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
          <button className="rounded-md border border-slate-300 bg-white px-3 py-2">Filtrar</button>
        </form>
      </div>
      <div className="grid gap-3 md:grid-cols-7">
        {DIAS.map((nome, i) => {
          const dia = somarDias(inicio, i);
          const lista = porDia.get(dia) ?? [];
          return (
            <section key={dia} className={`min-h-32 rounded-lg border bg-white p-2 ${dia === hoje ? "border-marca-600" : "border-slate-200"}`}>
              <h2 className="mb-2 text-xs font-semibold text-slate-600">
                {nome} {dia.slice(8, 10)}/{dia.slice(5, 7)}
              </h2>
              <ul className="space-y-2">
                {lista.map((s) => (
                  <li key={s.id} className="rounded border border-slate-100 bg-slate-50 p-2 text-xs">
                    <Link href={`/mentorias/${s.mentoria_id}`} className="block hover:underline">
                      <span className="font-semibold">{horaBrasilia(s.inicio)}</span> · {s.duracao_min} min
                      <span className="block font-medium text-slate-800">{(s.mentorias as unknown as { mentorado_nome: string } | null)?.mentorado_nome}</span>
                      {!mentor && <span className="block text-slate-500">{(s.perfis as unknown as { nome: string } | null)?.nome}</span>}
                      {s.tema && <span className="block text-slate-500">{s.tema}</span>}
                    </Link>
                    <div className="mt-1">
                      <SeloSessao status={s.status} />
                    </div>
                  </li>
                ))}
                {!lista.length && <li className="text-xs text-slate-400">Livre</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-slate-500">As Sessões Diagnóstico entram nesta agenda na fase 2.</p>
    </>
  );
}
