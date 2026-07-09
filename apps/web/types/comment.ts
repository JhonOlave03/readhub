import type { Database } from "@/types/database";

/**
 * Corresponde a la tabla `comments`.
 */
export type Comment = Database["public"]["Tables"]["comments"]["Row"];
