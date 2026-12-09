import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a service role, usado só para convidar usuários.
 * Fica desligado se SUPABASE_SERVICE_ROLE_KEY não estiver configurada.
 */
export function criarClienteAdmin() {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, chave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
