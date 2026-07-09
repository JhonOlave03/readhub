// Parámetros configurables de contextBuilderService.buildContext. Ver
// lib/constants/ai.ts para los valores por defecto y su justificación.
// Deliberadamente independientes de VectorSearchOptions: son un segundo
// filtro sobre los resultados ya recuperados, no una opción de búsqueda.
interface ContextBuilderOptions {
  /** Cantidad máxima de fuentes que entran al prompt final. */
  maxSources?: number
  /** Similitud coseno mínima (0-1) para que un resultado sea "prompt-worthy". */
  minSimilarity?: number
  /** Presupuesto total de caracteres para el contenido de las fuentes incluidas. */
  maxContextChars?: number
}

// Una fuente ya seleccionada para el prompt final, con todo lo necesario
// para que una fase posterior muestre las fuentes al usuario y enlace al
// artículo original (/article/{articleId}).
interface ContextSource {
  /** Posición dentro del ranking final (1-based), en el orden usado en el prompt. */
  position: number
  /** id de la fila en article_embeddings (identificador único del fragmento). */
  chunkId: string
  articleId: string
  title: string
  similarity: number
  /** Contenido efectivamente incluido en el prompt (puede estar truncado). */
  content: string
  /** true si `content` es más corto que el fragmento original por el límite de caracteres. */
  truncated: boolean
}

// Estadísticas de la selección, útiles para depurar/validar por qué un
// resultado recuperado no llegó (o llegó recortado) al prompt final.
interface ContextBuilderStats {
  candidateCount: number
  selectedCount: number
  droppedForRedundancy: number
  droppedForRelevance: number
  droppedForQuality: number
  droppedForMaxSources: number
  droppedForBudget: number
  contextTruncated: boolean
}

interface BuiltContext {
  query: string
  /** Prompt combinado (instrucciones + contexto + consulta) en un único string, para inspección/logging. */
  prompt: string
  /** Turno de usuario (contexto + consulta), sin instrucciones del sistema — lo que chat.service.ts envía como `messages[0].content` a la Messages API de Claude. */
  userMessage: string
  sources: ContextSource[]
  stats: ContextBuilderStats
}

export type { ContextBuilderOptions, ContextSource, ContextBuilderStats, BuiltContext }
