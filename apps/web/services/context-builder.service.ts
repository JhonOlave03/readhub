import { RAG_SYSTEM_INSTRUCTIONS, buildRagUserMessage } from "@/lib/ai/prompts"
import {
  CONTEXT_BUILDER_DEFAULT_MAX_CONTEXT_CHARS,
  CONTEXT_BUILDER_DEFAULT_MAX_SOURCES,
  CONTEXT_BUILDER_DEFAULT_MIN_SIMILARITY,
  CONTEXT_BUILDER_MIN_CONTENT_LENGTH,
  CONTEXT_BUILDER_MIN_TRUNCATED_SOURCE_CHARS,
} from "@readhub/config/ai"
import type { VectorSearchResult } from "@readhub/types/vector-search"
import type {
  BuiltContext,
  ContextBuilderOptions,
  ContextBuilderStats,
  ContextSource,
} from "@readhub/types/context"

// Servicio puro: no realiza búsquedas ni llamadas a ningún proveedor (ni
// de embeddings ni de LLM). Recibe la consulta y los documentos ya
// recuperados por vector-search.service.ts y devuelve un prompt
// estructurado + las fuentes usadas. No tiene dependencias de I/O, lo que
// lo hace completamente testeable sin infraestructura (ver informe
// técnico).

// Recorta el contenido de una fuente para que quepa en el presupuesto de
// caracteres restante, cortando en el último espacio antes del límite
// cuando es posible (evita partir una palabra a la mitad).
function truncateToFit(content: string, remainingChars: number): string {
  if (content.length <= remainingChars) return content

  const hardCut = content.slice(0, remainingChars)
  const lastSpace = hardCut.lastIndexOf(" ")
  const cut = lastSpace > remainingChars * 0.5 ? hardCut.slice(0, lastSpace) : hardCut
  return `${cut.trimEnd()}…`
}

function buildContext(
  query: string,
  results: VectorSearchResult[],
  options: ContextBuilderOptions = {}
): BuiltContext {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) {
    throw new Error("La consulta no puede estar vacía.")
  }

  const maxSources = options.maxSources ?? CONTEXT_BUILDER_DEFAULT_MAX_SOURCES
  const minSimilarity = options.minSimilarity ?? CONTEXT_BUILDER_DEFAULT_MIN_SIMILARITY
  const maxContextChars = options.maxContextChars ?? CONTEXT_BUILDER_DEFAULT_MAX_CONTEXT_CHARS

  const stats: ContextBuilderStats = {
    candidateCount: results.length,
    selectedCount: 0,
    droppedForRedundancy: 0,
    droppedForRelevance: 0,
    droppedForQuality: 0,
    droppedForMaxSources: 0,
    droppedForBudget: 0,
    contextTruncated: false,
  }

  // 1) Redundancia: con un solo chunk por artículo (todavía sin chunking
  // real, ver embedding.service.ts) esto rara vez colapsa nada hoy, pero
  // hace que el servicio sea correcto de inmediato en cuanto exista
  // chunking real (varios fragmentos del mismo artículo en `results`): se
  // conserva solo el fragmento de mayor similitud por artículo, para no
  // repetir la misma fuente dos veces en el prompt y dejar sitio a
  // artículos distintos.
  const bestPerArticle = new Map<string, VectorSearchResult>()
  for (const result of results) {
    const current = bestPerArticle.get(result.articleId)
    if (!current) {
      bestPerArticle.set(result.articleId, result)
    } else if (result.similarity > current.similarity) {
      bestPerArticle.set(result.articleId, result)
      stats.droppedForRedundancy += 1
    } else {
      stats.droppedForRedundancy += 1
    }
  }

  // 2) Relevancia + calidad: umbral propio del context builder (ver
  // lib/constants/ai.ts — independiente del de vector-search.service.ts) y
  // descarte de contenido vacío/casi vacío.
  const relevantAndQualified: VectorSearchResult[] = []
  for (const result of bestPerArticle.values()) {
    if (result.similarity < minSimilarity) {
      stats.droppedForRelevance += 1
      continue
    }
    if (result.content.trim().length < CONTEXT_BUILDER_MIN_CONTENT_LENGTH) {
      stats.droppedForQuality += 1
      continue
    }
    relevantAndQualified.push(result)
  }

  // 3) Organización: orden estricto por similitud descendente. No se
  // confía en el orden de `results` (ya viene ordenado desde
  // vector-search.service.ts, pero este servicio no debe depender de esa
  // garantía externa para ser correcto por sí mismo).
  relevantAndQualified.sort((a, b) => b.similarity - a.similarity)

  // 4) Selección final: Top-N. El resto de resultados, aunque relevantes,
  // no justifican su inclusión frente a los ya seleccionados.
  const withinMaxSources = relevantAndQualified.slice(0, maxSources)
  stats.droppedForMaxSources = relevantAndQualified.length - withinMaxSources.length

  // 5) Presupuesto de caracteres: se recorre en el mismo orden de
  // relevancia, incluyendo cada fuente completa mientras haya espacio; la
  // primera que no entra completa se trunca solo si lo que cabe sigue
  // siendo útil, y el resto se descarta.
  const sources: ContextSource[] = []
  let usedChars = 0

  for (let i = 0; i < withinMaxSources.length; i++) {
    const result = withinMaxSources[i]
    const remaining = maxContextChars - usedChars

    if (remaining <= 0) {
      stats.droppedForBudget += withinMaxSources.length - i
      stats.contextTruncated = true
      break
    }

    const fits = result.content.length <= remaining

    // MIN_TRUNCATED_SOURCE_CHARS solo aplica cuando hace falta truncar: si
    // la fuente completa ya cabe en `remaining` (por pequeña que sea esa
    // cota), se incluye entera sin importar el tamaño del presupuesto
    // restante.
    if (!fits && remaining < CONTEXT_BUILDER_MIN_TRUNCATED_SOURCE_CHARS) {
      stats.droppedForBudget += withinMaxSources.length - i
      stats.contextTruncated = true
      break
    }

    const content = fits ? result.content : truncateToFit(result.content, remaining)

    sources.push({
      position: sources.length + 1,
      chunkId: result.id,
      articleId: result.articleId,
      title: result.article.title,
      similarity: result.similarity,
      content,
      truncated: !fits,
    })

    usedChars += content.length
    if (!fits) stats.contextTruncated = true
  }

  stats.selectedCount = sources.length

  // userMessage es lo que chat.service.ts envía como turno `user` a Claude
  // (ver lib/ai/completion.ts); prompt es la concatenación completa
  // (instrucciones + userMessage) solo para inspección/logging — se arma
  // aquí en vez de llamar a buildRagPrompt para no recalcular
  // buildRagUserMessage dos veces.
  const userMessage = buildRagUserMessage(trimmedQuery, sources)
  const prompt = `${RAG_SYSTEM_INSTRUCTIONS}\n\n${userMessage}`

  return { query: trimmedQuery, prompt, userMessage, sources, stats }
}

export const contextBuilderService = {
  buildContext,
}
