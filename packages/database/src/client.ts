import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@readhub/types/database";

/**
 * Cliente de Supabase para uso en componentes de cliente (browser).
 * Utiliza la clave anónima (anon key), segura para exponerse al navegador.
 */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
