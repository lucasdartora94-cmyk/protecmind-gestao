"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Papel } from "@/lib/tipos";

interface Item {
  href: string;
  rotulo: string;
  papeis?: Papel[];
}
interface Grupo {
  titulo: string;
  itens: Item[];
}

const FIN: Papel[] = ["admin", "diretoria", "financeiro"];
const GRUPOS: Grupo[] = [
  { titulo: "Visão geral", itens: [{ href: "/", rotulo: "Dashboard executivo", papeis: FIN }] },
  {
    titulo: "Clientes",
    itens: [
      { href: "/clientes", rotulo: "Clientes" },
      { href: "/contratos", rotulo: "Contratos" },
      { href: "/catalogo", rotulo: "Catálogo" },
    ],
  },
  {
    titulo: "Mentorias",
    itens: [
      { href: "/mentorias", rotulo: "Mentorias" },
      { href: "/agenda", rotulo: "Agenda" },
    ],
  },
  {
    titulo: "Financeiro",
    itens: [
      { href: "/financeiro/fluxo-de-caixa", rotulo: "Fluxo de caixa", papeis: FIN },
      { href: "/financeiro/receber", rotulo: "Contas a receber", papeis: [...FIN, "comercial"] },
      { href: "/financeiro/pagar", rotulo: "Contas a pagar", papeis: FIN },
      { href: "/financeiro/vendas", rotulo: "Vendas de cursos", papeis: FIN },
    ],
  },
  {
    titulo: "Administração",
    itens: [
      { href: "/admin/usuarios", rotulo: "Usuários", papeis: ["admin"] },
      { href: "/admin/financeiro", rotulo: "Contas e categorias", papeis: ["admin", "financeiro"] },
      { href: "/admin/auditoria", rotulo: "Auditoria", papeis: ["admin", "diretoria"] },
      { href: "/conta/seguranca", rotulo: "Minha segurança" },
    ],
  },
];

export function Menu({ papel }: { papel: Papel }) {
  const caminho = usePathname();
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`));
  return (
    <nav className="space-y-5 text-sm">
      {GRUPOS.map((g) => {
        const itens = g.itens.filter((i) => !i.papeis || i.papeis.includes(papel));
        if (!itens.length) return null;
        return (
          <div key={g.titulo}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.titulo}</p>
            <ul className="mt-1 space-y-0.5">
              {itens.map((i) => (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    className={`block rounded-md px-3 py-1.5 ${ativo(i.href) ? "bg-marca-50 font-medium text-marca-700" : "text-slate-700 hover:bg-slate-100"}`}
                  >
                    {i.rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
