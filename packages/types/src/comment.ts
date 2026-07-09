import type { Database } from "./database";

/**
 * Corresponde a la tabla `comments`.
 */
export type Comment = Database["public"]["Tables"]["comments"]["Row"];
