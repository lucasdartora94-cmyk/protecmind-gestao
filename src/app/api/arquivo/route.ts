import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

// Abre um arquivo do bucket privado com URL assinada de 60 s (RNF-11).
// As políticas do Storage decidem se o usuário pode ler.
export async function GET(request: NextRequest) {
  const caminho = request.nextUrl.searchParams.get("caminho");
  if (!caminho) return NextResponse.json({ erro: "caminho obrigatório" }, { status: 400 });
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage.from("documentos").createSignedUrl(caminho, 60);
  if (error || !data) return NextResponse.json({ erro: "Arquivo não encontrado ou sem permissão" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
