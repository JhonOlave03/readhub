import type { Database } from "@/types/database";

/**
 * Corresponde a la tabla `articles`.
 */
export type Article = Database["public"]["Tables"]["articles"]["Row"];

/**
 * Corresponde a la tabla `views`. Cada fila es un evento de visualización
 * independiente (no un contador).
 */
export type ArticleView = Database["public"]["Tables"]["views"]["Row"];

/**
 * Corresponde a la tabla `likes`. Único por (article_id, user_id).
 */
export type Like = Database["public"]["Tables"]["likes"]["Row"];

/**
 * Corresponde a la tabla `favorites`.
 */
export type Favorite = Database["public"]["Tables"]["favorites"]["Row"];
