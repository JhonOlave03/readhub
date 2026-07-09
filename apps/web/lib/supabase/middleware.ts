import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@readhub/types/database";

// Únicas rutas accesibles sin sesión activa (Flujo 1: solo la pantalla de
// autenticación es visible antes de iniciar sesión).
const PUBLIC_PATHS = ["/login", "/register"];

/**
 * Refresca la sesión de Supabase en cada petición (Server Components no pueden
 * escribir cookies) y protege las rutas privadas. Debe invocarse desde el
 * middleware.ts raíz del proyecto.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // No eliminar: refresca el token expirado y sincroniza las cookies de sesión.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublicPath = PUBLIC_PATHS.includes(request.nextUrl.pathname);
  // Las rutas de la API REST (app/api/v1) validan su propia autenticación
  // (ver services/auth.service.ts + cada route handler) y deben responder
  // con JSON + código HTTP (401, etc.), no con un redirect HTML a /login.
  const isApiRoute = request.nextUrl.pathname.startsWith("/api/");

  // Ruta privada sin sesión: no debe ser accesible directamente por URL.
  if (!user && !isPublicPath && !isApiRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Sesión activa intentando volver a la pantalla de autenticación.
  if (user && isPublicPath) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return supabaseResponse;
}
