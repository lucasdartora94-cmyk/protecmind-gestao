import Link from "next/link";

export default function SemPermissao() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center">
      <h1 className="text-xl font-semibold">Sem permissão</h1>
      <p className="max-w-md text-sm text-slate-600">Seu papel não dá acesso a esta área. Se precisar, peça ao administrador para ajustar suas permissões.</p>
      <Link href="/" className="text-sm text-marca-700 hover:underline">
        Voltar ao início
      </Link>
    </main>
  );
}
