// Consolidação do fluxo de caixa (seção 3.7) a partir das linhas de v_fluxo_caixa.
export type Granularidade = "dia" | "semana" | "mes";

export interface LinhaFluxo {
  situacao: "realizado" | "projetado";
  tipo: "entrada" | "saida";
  data_caixa: string; // YYYY-MM-DD
  categoria: string;
  valor: number | string; // saídas chegam negativas
}

export interface PeriodoFluxo {
  chave: string;
  rotulo: string;
  entradasRealizadas: number;
  saidasRealizadas: number;
  entradasProjetadas: number;
  saidasProjetadas: number;
  resultadoRealizado: number;
  saldoRealizado: number; // saldo inicial + realizado acumulado
  saldoProjetado: number; // saldo inicial + realizado + projetado acumulados
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const centavos = (v: number | string) => Math.round(Number(v) * 100);

function inicioSemana(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const dia = d.getUTCDay(); // 0 = domingo
  d.setUTCDate(d.getUTCDate() - ((dia + 6) % 7)); // semana começa na segunda
  return d.toISOString().slice(0, 10);
}

export function chavePeriodo(iso: string, g: Granularidade): { chave: string; rotulo: string } {
  if (g === "dia") return { chave: iso, rotulo: `${iso.slice(8, 10)}/${iso.slice(5, 7)}` };
  if (g === "semana") {
    const s = inicioSemana(iso);
    return { chave: s, rotulo: `sem. ${s.slice(8, 10)}/${s.slice(5, 7)}` };
  }
  const chave = iso.slice(0, 7);
  return { chave, rotulo: `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}` };
}

export function consolidarFluxo(linhas: LinhaFluxo[], g: Granularidade, saldoInicial = 0): PeriodoFluxo[] {
  const mapa = new Map<string, { rotulo: string; er: number; sr: number; ep: number; sp: number }>();
  for (const l of linhas) {
    const { chave, rotulo } = chavePeriodo(l.data_caixa, g);
    const p = mapa.get(chave) ?? { rotulo, er: 0, sr: 0, ep: 0, sp: 0 };
    const v = centavos(l.valor);
    // estornos chegam como entrada negativa: continuam do lado das entradas
    if (l.situacao === "realizado") {
      if (l.tipo === "entrada") p.er += v;
      else p.sr += v;
    } else if (l.tipo === "entrada") p.ep += v;
    else p.sp += v;
    mapa.set(chave, p);
  }

  let accReal = centavos(saldoInicial);
  let accProj = centavos(saldoInicial);
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([chave, p]) => {
      accReal += p.er + p.sr;
      accProj += p.er + p.sr + p.ep + p.sp;
      return {
        chave,
        rotulo: p.rotulo,
        entradasRealizadas: p.er / 100,
        saidasRealizadas: p.sr / 100,
        entradasProjetadas: p.ep / 100,
        saidasProjetadas: p.sp / 100,
        resultadoRealizado: (p.er + p.sr) / 100,
        saldoRealizado: accReal / 100,
        saldoProjetado: accProj / 100,
      };
    });
}

export interface TotalCategoria {
  categoria: string;
  tipo: "entrada" | "saida";
  realizado: number;
  projetado: number;
}

export function totaisPorCategoria(linhas: LinhaFluxo[]): TotalCategoria[] {
  const mapa = new Map<string, { tipo: "entrada" | "saida"; r: number; p: number }>();
  for (const l of linhas) {
    const k = `${l.tipo}|${l.categoria}`;
    const t = mapa.get(k) ?? { tipo: l.tipo, r: 0, p: 0 };
    if (l.situacao === "realizado") t.r += centavos(l.valor);
    else t.p += centavos(l.valor);
    mapa.set(k, t);
  }
  return [...mapa.entries()]
    .map(([k, t]) => ({ categoria: k.split("|")[1], tipo: t.tipo, realizado: t.r / 100, projetado: t.p / 100 }))
    .sort((a, b) => (a.tipo === b.tipo ? Math.abs(b.realizado) - Math.abs(a.realizado) : a.tipo === "entrada" ? -1 : 1));
}
