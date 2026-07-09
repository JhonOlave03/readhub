import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@readhub/types/database";

/**
 * Cliente de Supabase con la service role key: evade RLS por completo.
 * Uso exclusivo en procesos de servidor de confianza (nunca importar desde
 * código que se ejecute en el navegador). `article_embeddings` no tiene, a
 * propósito, políticas RLS de INSERT/UPDATE/DELETE para `anon`/`authenticated`
 * (ver supabase/policies.sql) — la generación de embeddings es un proceso
 * del sistema, no una acción de usuario final, y necesita este cliente para
 * poder persistir.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
