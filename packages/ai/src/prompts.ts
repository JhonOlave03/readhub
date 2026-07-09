import type { ContextSource } from "@readhub/types/context"

// Instrucciones del sistema para el futuro chat.service.ts (fase
// posterior). Se centralizan aquí, no en context-builder.service.ts, para
// mantener ese servicio libre de conocer el formato final del prompt — el
// mismo desacoplamiento que ya existe entre embedding.service.ts (orquesta)
// y lib/ai/embeddings.ts (conoce el formato exacto que espera el
// proveedor). Fija explícitamente el comportamiento ante "sin fuentes
// relevantes" (Caso 4 de ReadHub_sesion4.md) y pide citar por número de
// fuente, ya que cada ContextSource expone su `position` para eso.
const RAG_SYSTEM_INSTRUCTIONS =
  "Eres el asistente de ReadHub. Respondes preguntas de los usuarios " +
  "utilizando ÚNICAMENTE la información contenida en las fuentes " +
  "numeradas que se incluyen a continuación, extraídas de artículos " +
  "publicados en la plataforma. No utilices conocimiento externo ni " +
  "inventes información que no esté respaldada por las fuentes. Si las " +
  "fuentes no contienen información suficiente para responder la " +
  "consulta, indícalo explícitamente en vez de responder con datos no " +
  "verificados. Cuando uses información de una fuente, cita su número " +
  "entre corchetes (por ejemplo [1] o [2, 3])."

const NO_SOURCES_NOTICE =
  "No se encontraron artículos suficientemente relevantes en ReadHub " +
  "para responder esta consulta. Indícaselo al usuario en vez de " +
  "responder con información no verificada."

function formatSourceBlock(source: ContextSource): string {
  return [
    `[Fuente ${source.position}]`,
    `Título: ${source.title}`,
    `Artículo: ${source.articleId}`,
    `Similitud: ${source.similarity.toFixed(3)}`,
    "---",
    source.content,
  ].join("\n")
}

// Construye únicamente el turno de usuario (contexto recuperado + consulta),
// SIN las instrucciones del sistema. La API de Claude (Messages API) separa
// `system` de `messages`; chat.service.ts usa RAG_SYSTEM_INSTRUCTIONS como
// `system` y este string como el mensaje `user` — así el prompt aprovecha
// el campo dedicado de la API en vez de concatenar todo en un solo texto.
// La consulta queda al final a propósito: es la práctica estándar de
// prompting (el contenido más cercano al punto donde el modelo empieza a
// generar tiene más peso).
function buildRagUserMessage(query: string, sources: ContextSource[]): string {
  const sections: string[] = []

  if (sources.length === 0) {
    sections.push(NO_SOURCES_NOTICE)
  } else {
    const sourceBlocks = sources.map(formatSourceBlock)
    sections.push(
      "=== CONTEXTO RECUPERADO ===",
      sourceBlocks.join("\n\n===\n\n"),
      "=== FIN DEL CONTEXTO ==="
    )
  }

  sections.push(`Consulta del usuario: ${query}`)

  return sections.join("\n\n")
}

// Prompt combinado (instrucciones + contexto + consulta) en un único
// string. No se usa para llamar a Claude (que recibe `system` y `user` por
// separado, ver buildRagUserMessage), pero se mantiene como representación
// legible completa — útil para inspección/logging y para
// context-builder.service.ts, que no depende de los detalles de la API de
// ningún proveedor de LLM en particular.
function buildRagPrompt(query: string, sources: ContextSource[]): string {
  return `${RAG_SYSTEM_INSTRUCTIONS}\n\n${buildRagUserMessage(query, sources)}`
}

export { buildRagPrompt, buildRagUserMessage, RAG_SYSTEM_INSTRUCTIONS, NO_SOURCES_NOTICE }
