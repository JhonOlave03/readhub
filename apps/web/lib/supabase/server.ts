import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@readhub/types/database";

/**
 * Cliente de Supabase para uso en Server Components, Route Handlers y Server Actions.
 * Sincroniza la sesión de autenticación mediante las cookies de la petición.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll fue invocado desde un Server Component.
            // Puede ignorarse si existe un middleware que refresca la sesión.
          }
        },
      },
    }
  );
}
