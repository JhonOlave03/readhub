import type { Database } from "@/types/database";

/**
 * En la base de datos `role` es TEXT + CHECK (no un enum de Postgres), así
 * que el generador de tipos de Supabase lo infiere como `string`. Se acota
 * aquí a los valores reales para tipado estricto en el resto de la app.
 */
export type UserRole = "reader" | "writer" | "admin";

/**
 * Corresponde a la tabla `profiles` (relación 1:1 con `auth.users`).
 */
export type Profile = Omit<
  Database["public"]["Tables"]["profiles"]["Row"],
  "role"
> & { role: UserRole };
